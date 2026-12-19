import { useState } from 'react'
import { api } from '../lib/api'
import { local } from '../lib/local'
import type { Posting, Role } from '../lib/types'
import { CopyButton, Spinner } from './ui'

function fullPost(p: Posting) {
  return [
    p.title,
    '',
    p.hook,
    '',
    p.aboutRole,
    '',
    'What you will do',
    ...p.responsibilities.map(r => `• ${r}`),
    '',
    'What we need',
    ...p.mustHaves.map(r => `• ${r}`),
    ...(p.niceToHaves.length ? ['', 'Nice to have', ...p.niceToHaves.map(r => `• ${r}`)] : []),
    '',
    p.compensation ? `Pay: ${p.compensation}` : '',
    p.location ? `Location: ${p.location}` : '',
    '',
    p.howToApply,
  ].filter(Boolean).join('\n')
}

export default function PostingTab({ role, onSaved }: { role: Role; onSaved: (r: Role) => void }) {
  const [posting, setPosting] = useState<Posting | null>(role.posting || null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function generate() {
    setBusy(true)
    setError('')
    try {
      const { posting } = await api.generatePosting(role)
      setPosting(posting)
      onSaved(local.saveRole({ ...role, posting }))
    } catch (err: any) {
      setError(err?.message || 'Could not write the job post')
    } finally {
      setBusy(false)
    }
  }

  if (!posting) {
    return (
      <div className="card p-8 max-w-2xl">
        <p className="label mb-2">Second job of the desk</p>
        <h2 className="font-serif text-[24px] mb-2">Write the post, then choose where it goes</h2>
        <p className="text-[13.5px] text-muted leading-relaxed">
          The same rubric that scores the batch becomes a job post a candidate would actually read, plus a ranked list of where to put it for this role, this location and this budget. Nothing is published without you.
        </p>
        <button className="btn btn-primary mt-5" onClick={generate} disabled={busy} type="button">
          {busy ? <><Spinner /> Writing the post</> : 'Write the job post'}
        </button>
        {error && <p className="text-[12.5px] text-no mt-3">{error}</p>}
      </div>
    )
  }

  return (
    <div className="grid lg:grid-cols-[1fr_380px] gap-6 items-start">
      <div className="card p-5 sm:p-7">
        <div className="flex items-center justify-between gap-2 mb-4">
          <span className="chip">Draft, not published</span>
          <div className="flex gap-2">
            <CopyButton text={fullPost(posting)} label="Copy the whole post" />
            <button className="btn btn-quiet !text-[12px]" onClick={generate} disabled={busy} type="button">
              {busy ? <Spinner /> : 'Rewrite'}
            </button>
          </div>
        </div>

        <div className="prose-post">
          <h1 className="font-serif text-[26px] leading-tight !m-0">{posting.title}</h1>
          <p className="text-[15px] text-[#3C4147] mt-2">{posting.hook}</p>
          <p>{posting.aboutRole}</p>

          <h3>What you will do</h3>
          <ul>{posting.responsibilities.map((r, i) => <li key={i}>{r}</li>)}</ul>

          <h3>What we need</h3>
          <ul>{posting.mustHaves.map((r, i) => <li key={i}>{r}</li>)}</ul>

          {posting.niceToHaves.length > 0 && (<><h3>Nice to have</h3><ul>{posting.niceToHaves.map((r, i) => <li key={i}>{r}</li>)}</ul></>)}

          {posting.compensation && (<><h3>Pay</h3><p>{posting.compensation}</p></>)}
          {posting.location && (<><h3>Where</h3><p>{posting.location}</p></>)}
          <h3>How to apply</h3>
          <p>{posting.howToApply}</p>
        </div>

        {posting.screeningQuestions.length > 0 && (
          <div className="mt-6 pt-4 border-t hairline">
            <p className="label mb-2">Ask these in the application form</p>
            <ol className="space-y-1.5">
              {posting.screeningQuestions.map((q, i) => (
                <li key={i} className="text-[13px]"><span className="text-muted tnum mr-1.5">{i + 1}.</span>{q}</li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="card p-4">
          <p className="label mb-1">Where to post it</p>
          <p className="text-[12px] text-muted mb-3 leading-relaxed">Ranked for this role, this location and a small team's budget.</p>
          <div className="space-y-3">
            {posting.channels.map((c, i) => (
              <div key={c.id} className="border hairline rounded-xl p-3">
                <div className="flex items-start gap-2">
                  <span className="tnum text-[11px] text-muted mt-0.5 w-4 shrink-0">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium leading-tight">{c.name}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <span className="chip !text-[10.5px] !py-0.5">{c.cost}</span>
                      <span className="chip !text-[10.5px] !py-0.5">{c.speed}</span>
                    </div>
                    <p className="text-[12.5px] text-[#3C4147] mt-2 leading-relaxed">{c.why}</p>
                    {c.firstMove && <p className="text-[12px] text-muted mt-1.5 leading-relaxed">First move: {c.firstMove}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-4">
          <p className="label mb-2">Social copy</p>
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium">LinkedIn</span>
                <CopyButton text={posting.social.linkedin} />
              </div>
              <p className="text-[12px] text-[#3C4147] mt-1 whitespace-pre-wrap leading-relaxed">{posting.social.linkedin}</p>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium">Instagram</span>
                <CopyButton text={posting.social.instagram} />
              </div>
              <p className="text-[12px] text-[#3C4147] mt-1 whitespace-pre-wrap leading-relaxed">{posting.social.instagram}</p>
            </div>
          </div>
        </div>

        {posting.keywords.length > 0 && (
          <div className="card p-4">
            <p className="label mb-2">Keywords candidates search for</p>
            <div className="flex flex-wrap gap-1.5">
              {posting.keywords.map((k, i) => <span key={i} className="chip !text-[11px]">{k}</span>)}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
