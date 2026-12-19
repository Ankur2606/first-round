import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { local } from '../lib/local'
import type { Role } from '../lib/types'
import { Spinner } from '../components/ui'

const SAMPLE_JD = `Mortgage Marketing Specialist
SuperKreatives, remote in Canada

We are a marketing agency that works only with mortgage brokers and loan officers. We need someone who can run the content and paid social for ten to fifteen broker accounts at once, without breaking advertising compliance.

What you will do
Plan and publish monthly content calendars for broker clients
Write short form copy for Instagram, Facebook and LinkedIn
Set up and optimise Meta and Google ads for lead generation
Build landing pages and track conversions with GA4
Keep every ad and post inside mortgage advertising rules
Report results to clients on a monthly call

What we need
3 to 6 years in digital marketing, at least one year in a regulated industry such as mortgage, finance, insurance or real estate
Hands on experience running Meta ads with a real budget
Strong short form writing in English
Comfortable with a CRM and email tools
Ability to manage several client accounts at once
Understanding of mortgage advertising compliance in Canada

Nice to have
Experience with mortgage broker CRMs
Video editing for Reels
HubSpot or Klaviyo certification`

export default function Desk() {
  const navigate = useNavigate()
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [jd, setJd] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [phase, setPhase] = useState('')

  useEffect(() => {
    setRoles(local.listRoles())
    setLoading(false)
  }, [])

  async function openDemo() {
    setBusy(true); setError(''); setPhase('Opening the demo role')
    try {
      const roles = local.listRoles()
      const demo = roles.find(r => r.demo)
      if (demo) { navigate(`/role/${demo.id}`); return }
      const res = await fetch('/demo/batch.json')
      if (res.ok) {
        const batch = await res.json()
        local.saveRole(batch.role)
        batch.candidates.forEach((c: any) => local.saveCandidate({ ...c, roleId: batch.role.id }))
        navigate(`/role/${batch.role.id}`)
        return
      }
      const jdText = await (await fetch('/demo/jd.txt')).text()
      setPhase('Reading the demo role')
      const { role } = await api.analyzeRole(jdText)
      const saved = local.saveRole({ ...role, demo: true })
      navigate(`/role/${saved.id}`)
    } catch (err: any) {
      setError(err?.message || 'Could not open the demo role.')
    } finally {
      setBusy(false); setPhase('')
    }
  }

  async function createRole(text: string) {
    if (text.trim().length < 80) { setError('Paste a fuller job description, at least a few lines.'); return }
    setBusy(true); setError(''); setPhase('Reading the role and building a rubric')
    try {
      const { role } = await api.analyzeRole(text)
      const saved = local.saveRole(role)
      navigate(`/role/${saved.id}`)
    } catch (err: any) {
      setError(err?.message || 'Could not build the rubric. Try again.')
    } finally {
      setBusy(false); setPhase('')
    }
  }

  const totals = roles.reduce((acc, r) => {
    acc.candidates += r.candidateCount || 0
    acc.shortlisted += r.shortlistCount || 0
    return acc
  }, { candidates: 0, shortlisted: 0 })

  return (
    <div className="px-4 sm:px-8 py-6 sm:py-10 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <p className="label mb-2">Hiring desk</p>
          <h1 className="font-serif text-[30px] sm:text-[38px] leading-[1.1] tracking-tight">
            Read the batch.<br className="hidden sm:block" /> Keep the evidence.
          </h1>
          <p className="text-[14px] text-muted mt-3 max-w-xl leading-relaxed">
            Paste a job description, drop in the resumes, and get a ranked shortlist where every score points at a line in the resume.
          </p>
          {roles.length === 0 && (
            <div className="flex flex-wrap items-center gap-3 mt-5">
              <button className="btn btn-primary" onClick={openDemo} disabled={busy} type="button">
                {busy ? <><Spinner /> Opening</> : 'Open the demo role'}
              </button>
              <span className="text-[12.5px] text-muted">Ten real resumes for a mortgage marketing role, already read.</span>
            </div>
          )}
        </div>
        {roles.length > 0 && (
          <div className="flex gap-6 sm:gap-8">
            <Stat value={roles.length} label="Open roles" />
            <Stat value={totals.candidates} label="Resumes read" />
            <Stat value={totals.shortlisted} label="First calls" />
          </div>
        )}
      </div>

      {error && (
        <div className="mb-5 text-[13px] text-[#8F3529] bg-[#F8E9E6] border border-[#EED2CC] rounded-lg px-3 py-2">{error}</div>
      )}

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        <div className="order-2 lg:order-1 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold tracking-wide uppercase text-muted">Your roles</h2>
            {loading && <Spinner />}
          </div>

          {!loading && roles.length === 0 && (
            <div className="card p-8 text-center">
              <h3 className="font-serif text-xl mb-2">No roles yet</h3>
              <p className="text-sm text-muted max-w-md mx-auto leading-relaxed">
                Paste a job description on the right. First Round turns it into a scoring rubric, then you drop in the resumes.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {roles.map(role => (
              <button
                key={role.id}
                onClick={() => navigate(`/role/${role.id}`)}
                className="card w-full text-left p-4 sm:p-5 hover:border-[#CFCABE] transition-colors group"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-medium text-[15px] truncate">{role.title}</h3>
                      {role.demo ? <span className="chip !text-[10px] !py-0.5">Demo role</span> : null}
                    </div>
                    <p className="text-[12.5px] text-muted mt-1 truncate">
                      {[role.location, role.workMode, role.seniority].filter(Boolean).join(' · ') || 'Details in the rubric'}
                    </p>
                    <div className="flex items-center gap-3 mt-3 text-[12px] text-muted">
                      <span>{role.candidateCount || 0} read</span>
                      <span className="w-1 h-1 rounded-full bg-[#CFCABE]" />
                      <span>{role.shortlistCount || 0} ready for a first call</span>
                      {role.topScore ? <><span className="w-1 h-1 rounded-full bg-[#CFCABE]" /><span>top score {role.topScore}</span></> : null}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-muted group-hover:text-ink transition-colors text-sm">Open</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="order-1 lg:order-2 card p-4 sm:p-5">
          <h2 className="font-serif text-[19px] mb-1">Start a role</h2>
          <p className="text-[12.5px] text-muted mb-3 leading-relaxed">Paste the job description. The agent reads it and proposes the rubric you will screen against.</p>
          <textarea
            className="input min-h-[180px] text-[13px]"
            placeholder="Paste the job description here"
            value={jd}
            onChange={e => setJd(e.target.value)}
            disabled={busy}
          />
          <div className="flex items-center gap-2 mt-3">
            <button className="btn btn-primary flex-1" onClick={() => createRole(jd)} disabled={busy} type="button">
              {busy ? <><Spinner /> Building rubric</> : 'Build the rubric'}
            </button>
          </div>
          <button
            className="btn btn-quiet w-full mt-1 !text-[12.5px]"
            onClick={() => { setJd(SAMPLE_JD); }}
            disabled={busy}
            type="button"
          >
            Use a sample job description
          </button>
          <div className="mt-3 pt-3 border-t hairline">
            <button className="btn btn-ghost w-full !text-[12.5px]" onClick={openDemo} disabled={busy} type="button">
              Open the demo role with 10 resumes
            </button>
          </div>
          {phase && <p className="text-[11.5px] text-muted mt-2 text-center">{phase}</p>}
        </div>
      </div>
    </div>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <div className="tnum font-serif text-[26px] leading-none">{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-muted mt-1">{label}</div>
    </div>
  )
}
