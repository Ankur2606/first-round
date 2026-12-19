import { useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import type { Candidate, Role } from '../lib/types'
import { CopyButton, Modal, ScoreRing, Spinner, StatusChip, VerdictPill } from './ui'

const STATUS_TONE: Record<string, string> = {
  strong: '#1C7A4D', meets: '#2F6F4E', partial: '#A86A15', missing: '#9C3B2E', not_evidenced: '#B6B2A8',
}

export default function CandidateSheet({
  candidate, role, onClose, onUpdated,
}: {
  candidate: Candidate | null
  role: Role
  onClose: () => void
  onUpdated: (c: Candidate) => void
}) {
  const blind = typeof window !== 'undefined' && localStorage.getItem('fr_blind') === '1'
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [showResume, setShowResume] = useState(false)

  useEffect(() => { setReason('') }, [candidate?.id])

  const name = useMemo(() => {
    if (!candidate) return ''
    return blind ? 'This candidate' : (candidate.identity.name || 'This candidate')
  }, [candidate, blind])

  if (!candidate) return null

  async function decide(decision: 'advance' | 'hold' | 'pass') {
    if (!candidate) return
    setSaving(true)
    try {
      const next: Candidate = { ...candidate, override: { decision, reason: reason.trim(), at: new Date().toISOString() } }
      const { candidate: saved } = await api.saveCandidate(next)
      onUpdated(saved)
    } finally {
      setSaving(false)
    }
  }

  const message = `Hi ${blind ? 'there' : (candidate.identity.name?.split(' ')[0] || 'there')},\n\nI read your resume for the ${role.title} role at SuperKreatives. ${candidate.strengths[0]?.point || candidate.headline}\n\nWould you be open to a short call this week?\n\nBhavya`

  return (
    <>
      <div className="fixed inset-0 z-40 bg-[#15171C]/35" onClick={onClose} />
      <aside className="fixed right-0 top-0 bottom-0 z-50 w-full sm:w-[560px] bg-paper border-l hairline overflow-y-auto scroll-thin sheet-in">
        <div className="sticky top-0 z-10 bg-paper/95 backdrop-blur border-b hairline px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-serif text-[22px] leading-tight truncate">
                  {blind ? 'Candidate' : (candidate.identity.name || 'Candidate')}
                </h2>
                <VerdictPill verdict={candidate.verdict} small />
              </div>
              <p className="text-[12.5px] text-muted mt-1 truncate">
                {[candidate.profile.currentTitle, candidate.profile.currentCompany].filter(Boolean).join(' at ') || candidate.fileName}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <ScoreRing value={candidate.fitScore} size={50} />
              <button className="btn btn-quiet !px-2 !py-1" onClick={onClose} type="button">Close</button>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-6">
          <section>
            <p className="font-serif text-[18px] leading-snug">{candidate.headline}</p>
            <p className="text-[13.5px] leading-relaxed text-[#3C4147] mt-2">{candidate.summary}</p>
            {candidate.disqualifierHits.length > 0 && (
              <div className="mt-3 text-[12.5px] bg-[#F8E9E6] border border-[#EED2CC] text-[#8F3529] rounded-lg px-3 py-2">
                Ends the conversation: {candidate.disqualifierHits.join('. ')}
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center justify-between mb-2">
              <p className="label">Against the rubric</p>
              <span className="text-[11px] text-muted tnum">{candidate.evidence.verified} of {candidate.evidence.total} quotes found in the resume</span>
            </div>
            <div className="space-y-3">
              {candidate.requirements.map(r => (
                <div key={r.requirementId} className="bg-white border hairline rounded-xl p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-medium">{r.label}</span>
                        <StatusChip status={r.status} />
                        <span className="text-[10.5px] text-muted tnum">weight {r.weight}</span>
                      </div>
                      {r.note && <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{r.note}</p>}
                    </div>
                    <span className="tnum text-[12px] text-muted shrink-0">{r.points}</span>
                  </div>
                  <div className="mt-2 h-1 rounded-full bg-[#EDEAE3] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(2, r.points)}%`, background: STATUS_TONE[r.status] }} />
                  </div>
                  {r.evidence.length > 0 && (
                    <div className="mt-2.5 space-y-1.5">
                      {r.evidence.map((e, i) => (
                        <div key={i} className="quote flex items-start gap-2">
                          <span className="flex-1">“{e.quote}”</span>
                          <span
                            className={`text-[10px] shrink-0 mt-0.5 px-1.5 py-0.5 rounded ${e.verified ? 'bg-[#E7F2EA] text-strong' : 'bg-[#FBF1DE] text-maybe'}`}
                            title={e.verified ? 'Found word for word in the resume' : 'Not found word for word in the resume'}
                          >
                            {e.verified ? 'verified' : 'check'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {r.unverified && <p className="text-[11px] text-maybe mt-1.5">The model claimed evidence but no quote could be matched to the resume, so this score was capped.</p>}
                </div>
              ))}
            </div>
          </section>

          {candidate.strengths.length > 0 && (
            <section>
              <p className="label mb-2">Strongest signals</p>
              <ul className="space-y-2">
                {candidate.strengths.map((s, i) => (
                  <li key={i} className="text-[13px] leading-relaxed">
                    <span className="font-medium">{s.point}</span>
                    {s.evidence && <span className="block text-[12px] text-muted mt-0.5">“{s.evidence}”</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(candidate.gaps.length > 0 || candidate.risks.length > 0) && (
            <section className="grid sm:grid-cols-2 gap-4">
              {candidate.gaps.length > 0 && (
                <div>
                  <p className="label mb-2">Gaps</p>
                  <ul className="space-y-1.5">
                    {candidate.gaps.map((g, i) => (
                      <li key={i} className="text-[12.5px] leading-relaxed flex gap-2">
                        <span className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${g.severity === 'high' ? 'bg-no' : g.severity === 'low' ? 'bg-[#CFCABE]' : 'bg-maybe'}`} />
                        <span>{g.point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {candidate.risks.length > 0 && (
                <div>
                  <p className="label mb-2">Worth checking</p>
                  <ul className="space-y-1.5">
                    {candidate.risks.map((r, i) => (
                      <li key={i} className="text-[12.5px] leading-relaxed">
                        <span className="font-medium">{r.label}</span>
                        {r.detail && <span className="text-muted"> · {r.detail}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {candidate.interviewQuestions.length > 0 && (
            <section>
              <p className="label mb-2">Questions for the first call</p>
              <ol className="space-y-2">
                {candidate.interviewQuestions.map((q, i) => (
                  <li key={i} className="text-[13px] leading-relaxed">
                    <span className="text-muted tnum mr-1.5">{i + 1}.</span>{q.question}
                    {q.why && <span className="block text-[11.5px] text-muted mt-0.5">{q.why}</span>}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {candidate.nextStep && (
            <section className="bg-brandsoft border border-[#D6E4DA] rounded-xl p-3.5">
              <p className="label mb-1 !text-brand">Suggested next step</p>
              <p className="text-[13px] leading-relaxed text-[#1D3B31]">{candidate.nextStep}</p>
            </section>
          )}

          <section>
            <p className="label mb-2">Your call</p>
            <div className="flex flex-wrap gap-2">
              {(['advance', 'hold', 'pass'] as const).map(d => (
                <button
                  key={d}
                  onClick={() => decide(d)}
                  disabled={saving}
                  type="button"
                  className={`btn ${candidate.override?.decision === d ? 'btn-primary' : 'btn-ghost'} !text-[12.5px]`}
                >
                  {saving && candidate.override?.decision !== d ? null : null}
                  {d === 'advance' ? 'Move to first round' : d === 'hold' ? 'Hold' : 'Pass'}
                </button>
              ))}
            </div>
            <input
              className="input mt-2 !text-[12.5px]"
              placeholder="Why (optional, kept in the log)"
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
            {candidate.override && (
              <p className="text-[11.5px] text-muted mt-2">
                Recorded {new Date(candidate.override.at).toLocaleString()} · {candidate.override.decision}
                {candidate.override.reason ? ` · ${candidate.override.reason}` : ''}
              </p>
            )}
          </section>

          <section className="flex flex-wrap items-center gap-2">
            <CopyButton text={message} label="Copy the first message" />
            <button className="btn btn-ghost !text-[12.5px]" onClick={() => setShowResume(true)} type="button">See the resume text</button>
          </section>

          <section className="text-[11px] text-muted leading-relaxed border-t hairline pt-3">
            Read by {candidate.meta?.model || 'the model'} in {Math.round((candidate.meta?.latencyMs || 0) / 100) / 10} seconds
            {candidate.meta?.attempts && candidate.meta.attempts > 1 ? ` after ${candidate.meta.attempts} attempts` : ''}.
            Rubric v{role.rubricVersion || 1}. No protected attributes were used.
          </section>
        </div>
      </aside>

      <Modal open={showResume} onClose={() => setShowResume(false)} title="Resume text, as the agent read it" wide>
        <pre className="text-[12px] whitespace-pre-wrap leading-relaxed text-[#3C4147] max-h-[60vh] overflow-auto scroll-thin">{candidate.resumePreview}</pre>
        <p className="text-[11px] text-muted mt-3">The first {candidate.resumePreview.length} characters. The agent reads the whole document.</p>
      </Modal>
    </>
  )
}
