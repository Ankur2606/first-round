import { useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { local } from '../lib/local'
import type { Candidate, Role } from '../lib/types'
import { extractResumeText } from '../lib/parse'
import { ScoreRing, Spinner, VerdictPill } from './ui'

type QueueItem = { key: string; fileName: string; state: 'queued' | 'reading' | 'scoring' | 'done' | 'error'; message?: string }

function sortCandidates(list: Candidate[]) {
  return [...list].sort((a, b) => (b.fitScore - a.fitScore) || a.id.localeCompare(b.id))
}

export default function ScreeningTab({
  role, candidates, setCandidates, onOpen,
}: {
  role: Role
  candidates: Candidate[]
  setCandidates: (fn: (prev: Candidate[]) => Candidate[]) => void
  onOpen: (id: string) => void
}) {
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [filter, setFilter] = useState<'all' | 'shortlist' | 'maybe' | 'no'>('all')
  const [blind, setBlind] = useState(() => localStorage.getItem('fr_blind') === '1')
  const [dragging, setDragging] = useState(false)
  const [loadingSamples, setLoadingSamples] = useState(false)
  const [notice, setNotice] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const running = queue.some(q => q.state === 'reading' || q.state === 'scoring' || q.state === 'queued')
  const doneCount = queue.filter(q => q.state === 'done').length
  const totalCount = queue.length

  const filtered = useMemo(() => {
    const list = candidates.filter(c => {
      if (filter === 'shortlist') return c.verdict === 'strong' || c.verdict === 'yes'
      if (filter === 'maybe') return c.verdict === 'maybe'
      if (filter === 'no') return c.verdict === 'no'
      return true
    })
    return sortCandidates(list)
  }, [candidates, filter])

  function update(key: string, patch: Partial<QueueItem>) {
    setQueue(prev => prev.map(q => q.key === key ? { ...q, ...patch } : q))
  }

  async function processFiles(files: File[]) {
    const items = files.map(file => ({ key: `${file.name}-${Math.random().toString(36).slice(2, 7)}`, file, fileName: file.name }))
    setQueue(prev => [...prev, ...items.map(i => ({ key: i.key, fileName: i.fileName, state: 'queued' as const }))])
    let cursor = 0
    const workers = Array.from({ length: Math.min(2, items.length) }, async () => {
      while (cursor < items.length) {
        const item = items[cursor++]
        update(item.key, { state: 'reading' })
        try {
          const text = await extractResumeText(item.file)
          update(item.key, { state: 'scoring' })
          const { candidate } = await api.assess({ role, fileName: item.fileName, resumeText: text, blind })
          local.saveCandidate(candidate)
          setCandidates(prev => sortCandidates([...prev.filter(c => c.id !== candidate.id), candidate]))
          update(item.key, { state: 'done' })
        } catch (err: any) {
          update(item.key, { state: 'error', message: err?.message || 'Could not read this file' })
        }
      }
    })
    await Promise.all(workers)
  }

  function onPick(files: FileList | null) {
    if (!files || !files.length) return
    setNotice('')
    processFiles(Array.from(files))
    if (inputRef.current) inputRef.current.value = ''
  }

  async function loadSamples() {
    setLoadingSamples(true)
    setNotice('')
    try {
      const res = await fetch('/samples/index.json')
      const entries: { file: string }[] = await res.json()
      const existing = new Set(candidates.map(c => c.fileName))
      const files: File[] = []
      for (const entry of entries) {
        if (existing.has(entry.file)) continue
        const blob = await (await fetch(`/samples/${entry.file}`)).blob()
        files.push(new File([blob], entry.file, { type: 'application/pdf' }))
      }
      if (!files.length) {
        setNotice('Every sample resume is already in this batch.')
      } else {
        await processFiles(files)
      }
    } catch {
      setNotice('Could not load the sample batch. Try uploading files instead.')
    } finally {
      setLoadingSamples(false)
    }
  }

  async function clearAll() {
    if (!confirm('Remove every candidate from this role? The resumes themselves are not stored.')) return
    local.clearCandidates(role.id)
    setCandidates(() => [])
    setQueue([])
  }

  function exportCsv() {
    const rows = [
      ['rank', 'name', 'verdict', 'score', 'confidence', 'headline', 'file'],
      ...sortCandidates(candidates).map((c, i) => [
        String(i + 1), c.identity.name || 'Candidate', c.verdict, String(c.fitScore), String(c.confidence),
        (c.headline || '').replace(/"/g, '""'), c.fileName,
      ]),
    ]
    const csv = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `shortlist-${role.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const counts = {
    shortlist: candidates.filter(c => c.verdict === 'strong' || c.verdict === 'yes').length,
    maybe: candidates.filter(c => c.verdict === 'maybe').length,
    no: candidates.filter(c => c.verdict === 'no').length,
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.txt"
          className="hidden"
          onChange={e => onPick(e.target.files)}
        />
        <button className="btn btn-primary" onClick={() => inputRef.current?.click()} disabled={running} type="button">
          Add resumes
        </button>
        <button className="btn btn-ghost" onClick={loadSamples} disabled={running || loadingSamples} type="button">
          {loadingSamples ? <><Spinner /> Loading</> : 'Load sample batch'}
        </button>
        <div className="flex-1" />
        <label className="flex items-center gap-2 text-[12.5px] text-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={blind}
            onChange={e => {
              const next = e.target.checked
              setBlind(next)
              localStorage.setItem('fr_blind', next ? '1' : '0')
            }}
            className="accent-[#1D4B3C]"
          />
          Blind review
        </label>
        {candidates.length > 0 && (
          <>
            <button className="btn btn-ghost !text-[12.5px]" onClick={exportCsv} type="button">Export CSV</button>
            <button className="btn btn-quiet !text-[12.5px]" onClick={clearAll} type="button">Clear</button>
          </>
        )}
      </div>

      {notice && <div className="text-[12.5px] text-muted bg-white border hairline rounded-lg px-3 py-2">{notice}</div>}

      <div
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); onPick(e.dataTransfer.files) }}
        className={`card p-6 text-center transition-colors ${dragging ? 'border-brand bg-brandsoft/40' : ''} ${candidates.length || queue.length ? 'hidden' : ''}`}
      >
        <p className="font-serif text-[20px] mb-1">Drop a batch of resumes</p>
        <p className="text-[13px] text-muted max-w-md mx-auto leading-relaxed">
          PDF, DOCX or plain text. Ten to fifty at a time is normal. Each resume is read against the rubric and scored on its own.
        </p>
        <div className="flex items-center justify-center gap-2 mt-4">
          <button className="btn btn-primary" onClick={() => inputRef.current?.click()} type="button">Choose files</button>
          <button className="btn btn-ghost" onClick={loadSamples} disabled={loadingSamples} type="button">Try the sample batch</button>
        </div>
      </div>

      {(running || queue.length > 0) && (
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[13px] font-medium">
              {running ? `Reading ${Math.min(doneCount + 1, totalCount)} of ${totalCount}` : `Batch finished, ${doneCount} of ${totalCount} read`}
            </p>
            {running && <Spinner />}
            {!running && <button className="btn btn-quiet !text-[12px] !py-1" onClick={() => setQueue([])} type="button">Dismiss</button>}
          </div>
          <div className="grid sm:grid-cols-2 gap-1.5">
            {queue.map(q => (
              <div key={q.key} className="flex items-center gap-2 text-[12.5px] min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  q.state === 'done' ? 'bg-strong' : q.state === 'error' ? 'bg-no' : q.state === 'queued' ? 'bg-[#CFCABE]' : 'bg-maybe'
                }`} />
                <span className="truncate text-[#3C4147]">{q.fileName}</span>
                {q.state === 'error' && <span className="text-no truncate">· {q.message}</span>}
                {(q.state === 'reading' || q.state === 'scoring') && <span className="text-muted shrink-0">{q.state === 'reading' ? 'reading' : 'scoring'}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {candidates.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All ${candidates.length}` },
              { id: 'shortlist', label: `First call ${counts.shortlist}` },
              { id: 'maybe', label: `Maybe ${counts.maybe}` },
              { id: 'no', label: `Not now ${counts.no}` },
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id as any)}
                className={`text-[12.5px] px-3 py-1.5 rounded-full border transition-colors ${
                  filter === f.id ? 'bg-ink text-paper border-ink' : 'bg-white border-line text-muted hover:text-ink'
                }`}
                type="button"
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="card divide-y hairline overflow-hidden">
            {filtered.map((c, i) => (
              <button
                key={c.id}
                onClick={() => onOpen(c.id)}
                className="w-full text-left px-4 py-3.5 hover:bg-[#FBFAF7] transition-colors flex items-center gap-4"
              >
                <span className="tnum text-[12px] text-muted w-5 shrink-0">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-[14px] truncate">
                      {blind ? `Candidate ${i + 1}` : (c.identity.name || 'Candidate')}
                    </span>
                    <VerdictPill verdict={c.verdict} small />
                    {c.override && <span className="text-[10.5px] text-brand bg-brandsoft px-1.5 py-0.5 rounded">Your call: {c.override.decision}</span>}
                  </div>
                  <p className="text-[12.5px] text-muted truncate mt-0.5">
                    {blind ? (c.profile.currentTitle || 'Profile') : [c.profile.currentTitle, c.profile.currentCompany].filter(Boolean).join(' at ') || c.fileName}
                  </p>
                  <p className="text-[12.5px] text-[#3C4147] mt-1 line-clamp-2">{c.headline}</p>
                </div>
                <div className="hidden sm:flex flex-col items-end gap-1 shrink-0 w-[132px]">
                  <span className="text-[11px] text-muted tnum">{c.evidence.verified} quotes checked</span>
                  <span className="text-[11px] text-muted tnum">confidence {c.confidence}</span>
                </div>
                <ScoreRing value={c.fitScore} size={44} />
              </button>
            ))}
          </div>
          <p className="text-[11.5px] text-muted">
            Scores come from the rubric weights, not from the model's opinion of itself. Open anyone to see the quotes behind each score.
          </p>
        </>
      )}
    </div>
  )
}
