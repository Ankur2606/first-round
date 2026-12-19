import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { local } from '../lib/local'
import type { Candidate, Role } from '../lib/types'
import RubricTab from '../components/RubricTab'
import ScreeningTab from '../components/ScreeningTab'
import PostingTab from '../components/PostingTab'
import LogTab from '../components/LogTab'
import CandidateSheet from '../components/CandidateSheet'
import { Spinner } from '../components/ui'

const TABS = [
  { id: 'screening', label: 'Screening' },
  { id: 'rubric', label: 'Rubric' },
  { id: 'posting', label: 'Job post' },
  { id: 'log', label: 'Log' },
]

export default function RolePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'screening'
  const [role, setRole] = useState<Role | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const found = local.getRole(id)
      if (!found) { setError('Role not found on this device.'); return }
      setRole(found)
      setCandidates(local.listCandidates(id))
    } catch (err: any) {
      setError(err?.message || 'Could not load this role')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const openCandidate = candidates.find(c => c.id === openId) || null

  if (loading) {
    return <div className="p-10 flex items-center gap-3 text-muted text-sm"><Spinner /> Loading the role</div>
  }
  if (error || !role) {
    return (
      <div className="p-10 max-w-lg">
        <h1 className="font-serif text-2xl mb-2">This role is not here</h1>
        <p className="text-sm text-muted mb-4">{error || 'It may have been removed.'}</p>
        <Link className="btn btn-ghost" to="/">Back to the desk</Link>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
      <Link to="/" className="text-[12.5px] text-muted hover:text-ink">Back to the desk</Link>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-serif text-[26px] sm:text-[32px] leading-tight tracking-tight">{role.title}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {role.location && <span className="chip">{role.location}</span>}
            {role.workMode && <span className="chip">{role.workMode}</span>}
            {role.seniority && <span className="chip">{role.seniority}</span>}
            {role.compRange && <span className="chip">{role.compRange}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[12px] text-muted">{candidates.length} resumes read</span>
        </div>
      </div>

      <div className="mt-6 border-b hairline flex gap-1 overflow-x-auto scroll-thin">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setParams({ tab: t.id })}
            className={`px-3.5 py-2.5 text-[13.5px] border-b-2 -mb-px whitespace-nowrap transition-colors ${
              tab === t.id ? 'border-brand text-ink font-medium' : 'border-transparent text-muted hover:text-ink'
            }`}
            type="button"
          >
            {t.label}
            {t.id === 'screening' && candidates.length > 0 && <span className="ml-1.5 text-[11px] text-muted">{candidates.length}</span>}
          </button>
        ))}
      </div>

      <div className="py-6">
        {tab === 'screening' && (
          <ScreeningTab role={role} candidates={candidates} setCandidates={setCandidates} onOpen={setOpenId} />
        )}
        {tab === 'rubric' && <RubricTab role={role} onSaved={setRole} />}
        {tab === 'posting' && <PostingTab role={role} onSaved={setRole} />}
        {tab === 'log' && <LogTab role={role} candidates={candidates} />}
      </div>

      <CandidateSheet
        candidate={openCandidate}
        role={role}
        onClose={() => setOpenId(null)}
        onUpdated={updated => setCandidates(prev => prev.map(c => c.id === updated.id ? updated : c))}
      />
    </div>
  )
}
