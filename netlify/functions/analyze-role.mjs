import { json, fail, readBody, textGuard } from './_lib/http.mjs'
import { jsonCompletion } from './_lib/llm.mjs'
import { ROLE_SYSTEM, roleUserPrompt } from './_lib/prompts.mjs'
import { cleanText } from './_lib/scoring.mjs'

export const config = { path: '/api/analyze-role' }

function scaleWeights(list) {
  const items = list.map(x => ({ ...x, weight: Math.max(1, Math.round(Number(x.weight) || 1)) }))
  const total = items.reduce((a, x) => a + x.weight, 0) || 1
  let running = 0
  return items.map((x, i) => {
    const w = i === items.length - 1 ? 100 - running : Math.round((x.weight / total) * 100)
    running += w
    return { ...x, weight: Math.max(1, w) }
  })
}

function normalizeRole(data, jdText) {
  const must = (Array.isArray(data.mustHaves) ? data.mustHaves : [])
    .filter(m => m && (m.label || m.description))
    .slice(0, 8)
    .map((m, i) => ({
      id: `r${i + 1}`,
      label: cleanText(String(m.label || `Requirement ${i + 1}`)).slice(0, 90),
      description: cleanText(String(m.description || '')).slice(0, 240),
      weight: Number(m.weight) || 10,
      evidenceHint: cleanText(String(m.evidenceHint || '')).slice(0, 200),
    }))
  const nice = (Array.isArray(data.niceToHaves) ? data.niceToHaves : [])
    .filter(n => n && n.label)
    .slice(0, 4)
    .map((n, i) => ({
      id: `n${i + 1}`,
      label: cleanText(String(n.label)).slice(0, 90),
      description: cleanText(String(n.description || '')).slice(0, 200),
      weight: Math.max(1, Number(n.weight) || 5),
    }))
  return {
    title: cleanText(String(data.title || 'Untitled role')).slice(0, 90),
    seniority: cleanText(String(data.seniority || '')).slice(0, 60),
    location: cleanText(String(data.location || '')).slice(0, 80),
    workMode: cleanText(String(data.workMode || '')).slice(0, 40),
    compRange: cleanText(String(data.compRange || '')).slice(0, 60),
    summary: cleanText(String(data.summary || '')).slice(0, 600),
    idealProfile: cleanText(String(data.idealProfile || '')).slice(0, 600),
    mustHaves: scaleWeights(must),
    niceToHaves: nice,
    disqualifiers: (Array.isArray(data.disqualifiers) ? data.disqualifiers : []).map(d => cleanText(String(d))).slice(0, 5),
    keywords: (Array.isArray(data.keywords) ? data.keywords : []).map(k => cleanText(String(k))).slice(0, 12),
    responsibilities: (Array.isArray(data.responsibilities) ? data.responsibilities : []).map(r => cleanText(String(r))).slice(0, 8),
    jdText,
  }
}

export default async (req) => {
  if (req.method !== 'POST') return fail(405, 'Use POST')
  const body = await readBody(req)
  const jdText = textGuard(body.jdText, 12000)
  if (jdText.trim().length < 80) return fail(400, 'Paste a fuller job description, at least a few lines.')
  try {
    const { data, meta } = await jsonCompletion({
      system: ROLE_SYSTEM,
      user: roleUserPrompt(jdText),
      maxTokens: 1600,
      temperature: 0.25,
    })
    const role = normalizeRole(data, jdText)
    if (!role.mustHaves.length) return fail(502, 'The model did not return requirements. Try again.')
    return json({ role, meta })
  } catch (err) {
    return fail(502, err.message || 'Role analysis failed', { code: err.code, attempts: err.attempts })
  }
}
