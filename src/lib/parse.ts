import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

let pdfjsPromise: Promise<any> | null = null
let mammothPromise: Promise<any> | null = null

async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then(mod => {
      mod.GlobalWorkerOptions.workerSrc = workerUrl
      return mod
    })
  }
  return pdfjsPromise
}

async function getMammoth() {
  if (!mammothPromise) mammothPromise = import('mammoth').then(m => m.default || m)
  return mammothPromise
}

type Item = { str: string; transform: number[] }

function rebuildLines(items: Item[]): string {
  const rows: { y: number; parts: { x: number; str: string }[] }[] = []
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue
    const y = Math.round(item.transform[5] / 3) * 3
    const x = item.transform[4]
    let row = rows.find(r => Math.abs(r.y - y) <= 2)
    if (!row) { row = { y, parts: [] }; rows.push(row) }
    row.parts.push({ x, str: item.str })
  }
  rows.sort((a, b) => b.y - a.y)
  const lines: string[] = []
  let lastY: number | null = null
  for (const row of rows) {
    const text = row.parts.sort((a, b) => a.x - b.x).map(p => p.str).join(' ').replace(/\s+/g, ' ').trim()
    if (!text) continue
    if (lastY !== null && Math.abs(lastY - row.y) > 16) lines.push('')
    lines.push(text)
    lastY = row.y
  }
  return lines.join('\n')
}

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await getPdfjs()
  const buffer = await file.arrayBuffer()
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise
  const pages: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    pages.push(rebuildLines(content.items as unknown as Item[]))
  }
  return pages.join('\n\n')
}

async function extractDocx(file: File): Promise<string> {
  const mammoth = await getMammoth()
  const buffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer: buffer })
  return result.value || ''
}

export function cleanResumeText(raw: string): string {
  let text = String(raw || '')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
  const seen = new Set<string>()
  const lines = text.split('\n').filter(line => {
    const key = line.trim().toLowerCase()
    if (key.length < 3) return true
    if (seen.has(key) && key.length < 80) return false
    seen.add(key)
    return true
  })
  return lines.join('\n').trim()
}

export async function extractResumeText(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  let raw = ''
  if (name.endsWith('.pdf')) raw = await extractPdf(file)
  else if (name.endsWith('.docx')) raw = await extractDocx(file)
  else if (name.endsWith('.doc') || name.endsWith('.pages')) throw new Error('Save this file as PDF or DOCX first.')
  else raw = await file.text()
  const text = cleanResumeText(raw)
  if (text.length < 200) throw new Error('This file has almost no readable text. If it is a scan, export a text based PDF.')
  return text
}
