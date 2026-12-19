import type { Candidate, Role } from '../lib/types'

export default function LogTab({ role, candidates }: { role: Role; candidates: Candidate[] }) {
  const sorted = [...candidates].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  return (
    <div className="space-y-5">
      <div className="card p-5 max-w-3xl">
        <p className="label mb-2">How a score is made</p>
        <p className="text-[13.5px] leading-relaxed text-[#3C4147]">
          The model reads one resume against the rubric and returns a status for each requirement, with quotes copied from the resume. The score is then calculated in code, not by the model: each status is worth a fixed number of points, points are multiplied by the requirement weight, and the total is divided by the weights.
        </p>
        <div className="grid sm:grid-cols-5 gap-2 mt-4 text-center">
          {[['Strong', '100'], ['Meets', '78'], ['Partial', '45'], ['Not shown', '30'], ['Missing', '0']].map(([k, v]) => (
            <div key={k} className="border hairline rounded-lg py-2">
              <div className="tnum font-serif text-[18px]">{v}</div>
              <div className="text-[10.5px] uppercase tracking-wide text-muted">{k}</div>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-muted mt-3 leading-relaxed">
          Every quote is checked against the resume text. If a claimed quote cannot be found, that requirement is capped and marked. If the resume does not address a requirement, it is marked not shown and never guessed. Two people on the same rubric get comparable numbers.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 border-b hairline flex items-center justify-between">
          <p className="text-[13px] font-medium">Every read, newest first</p>
          <span className="text-[11.5px] text-muted">Rubric v{role.rubricVersion || 1}</span>
        </div>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-[12.5px]">
            <thead className="bg-[#FBFAF7] text-muted">
              <tr>
                {['Candidate', 'Verdict', 'Score', 'Confidence', 'Quotes', 'Model', 'Time', 'Decision'].map(h => (
                  <th key={h} className="text-left font-medium px-3 py-2 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map(c => (
                <tr key={c.id} className="border-t hairline">
                  <td className="px-3 py-2 max-w-[180px] truncate">{c.identity.name || c.fileName}</td>
                  <td className="px-3 py-2 capitalize">{c.verdict}</td>
                  <td className="px-3 py-2 tnum">{c.fitScore}</td>
                  <td className="px-3 py-2 tnum">{c.confidence}</td>
                  <td className="px-3 py-2 tnum">{c.evidence.verified}/{c.evidence.total}</td>
                  <td className="px-3 py-2 text-muted max-w-[160px] truncate">{c.meta?.model || ''}</td>
                  <td className="px-3 py-2 tnum text-muted">{Math.round((c.meta?.latencyMs || 0) / 100) / 10}s</td>
                  <td className="px-3 py-2 text-muted">{c.override ? c.override.decision : 'Agent only'}</td>
                </tr>
              ))}
              {sorted.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-6 text-center text-muted">Nothing read yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
