import { useState } from 'react'
import { api } from '../lib/api'
import type { Role } from '../lib/types'
import { Bar, Spinner } from './ui'

export default function RubricTab({ role, onSaved }: { role: Role; onSaved: (r: Role) => void }) {
  const [weights, setWeights] = useState<Record<string, number>>(
    Object.fromEntries(role.mustHaves.map(m => [m.id, m.weight]))
  )
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showJd, setShowJd] = useState(false)

  const total = Object.values(weights).reduce((a, b) => a + b, 0)
  const dirty = role.mustHaves.some(m => weights[m.id] !== m.weight)

  async function save() {
    setSaving(true)
    try {
      const next: Role = {
        ...role,
        mustHaves: role.mustHaves.map(m => ({ ...m, weight: weights[m.id] })),
        rubricVersion: (role.rubricVersion || 1) + 1,
      }
      const { role: savedRole } = await api.saveRole(next)
      onSaved(savedRole)
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
      <div className="space-y-5">
        <section className="card p-5">
          <p className="label mb-2">What this role really is</p>
          <p className="text-[14px] leading-relaxed">{role.summary || 'No summary yet.'}</p>
          {role.idealProfile && (
            <>
              <p className="label mt-5 mb-2">Who will do well</p>
              <p className="text-[14px] leading-relaxed text-[#3C4147]">{role.idealProfile}</p>
            </>
          )}
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="label">Must have requirements</p>
              <p className="text-[12px] text-muted mt-1">Weights decide the score. Adjust them and the next screening follows.</p>
            </div>
            {dirty && (
              <button className="btn btn-primary !py-1.5 !text-[12.5px]" onClick={save} disabled={saving} type="button">
                {saving ? <Spinner /> : null} Save weights
              </button>
            )}
            {saved && <span className="text-[12px] text-strong">Saved</span>}
          </div>
          <div className="space-y-4">
            {role.mustHaves.map(m => (
              <div key={m.id} className="grid grid-cols-[1fr_92px] gap-4 items-start">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[14px] font-medium">{m.label}</span>
                    <span className="text-[11px] text-muted tnum">{weights[m.id]}%</span>
                  </div>
                  {m.description && <p className="text-[12.5px] text-muted mt-0.5 leading-relaxed">{m.description}</p>}
                  {m.evidenceHint && <p className="text-[11.5px] text-[#8A8F96] mt-1">Look for: {m.evidenceHint}</p>}
                  <div className="mt-2"><Bar value={weights[m.id]} height={4} /></div>
                </div>
                <input
                  type="range" min={1} max={50} value={weights[m.id]}
                  onChange={e => setWeights(w => ({ ...w, [m.id]: Number(e.target.value) }))}
                  className="w-full accent-[#1D4B3C] mt-1"
                  aria-label={`Weight for ${m.label}`}
                />
              </div>
            ))}
          </div>
          {total !== 100 && <p className="text-[11.5px] text-maybe mt-4">Weights add up to {total}. They are rescaled to 100 when scoring.</p>}
        </section>

        {role.niceToHaves.length > 0 && (
          <section className="card p-5">
            <p className="label mb-3">Nice to have</p>
            <div className="flex flex-wrap gap-2">
              {role.niceToHaves.map(n => <span key={n.id} className="chip !text-[12px] !py-1">{n.label}</span>)}
            </div>
          </section>
        )}

        {role.disqualifiers.length > 0 && (
          <section className="card p-5">
            <p className="label mb-3">Ends the conversation</p>
            <ul className="space-y-1.5">
              {role.disqualifiers.map((d, i) => (
                <li key={i} className="text-[13.5px] text-[#3C4147] flex gap-2">
                  <span className="text-[#9C3B2E]">×</span><span>{d}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="space-y-4">
        <div className="card p-4">
          <p className="label mb-2">Rubric version</p>
          <p className="tnum font-serif text-[24px]">v{role.rubricVersion || 1}</p>
          <p className="text-[12px] text-muted mt-1 leading-relaxed">Every screening records the version it used, so you can always explain a score later.</p>
        </div>
        <div className="card p-4">
          <button className="btn btn-ghost w-full !text-[12.5px]" onClick={() => setShowJd(v => !v)} type="button">
            {showJd ? 'Hide the original job description' : 'Show the original job description'}
          </button>
          {showJd && (
            <pre className="mt-3 text-[11.5px] whitespace-pre-wrap text-muted max-h-[360px] overflow-auto scroll-thin leading-relaxed">{role.jdText}</pre>
          )}
        </div>
      </div>
    </div>
  )
}
