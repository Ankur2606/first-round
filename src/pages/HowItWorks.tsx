import { Link } from 'react-router-dom'

const STEPS = [
  {
    title: 'The role becomes a rubric',
    body: 'Paste the job description. The agent writes the requirements a recruiter would actually screen on, each one observable in a resume, each one weighted. You can move the weights before you start.',
  },
  {
    title: 'The batch is read one by one',
    body: 'Drop in the resumes. Each one is read against the same rubric, in the same way. A resume that never mentions a requirement is marked not shown, never guessed.',
  },
  {
    title: 'Every score points at a line',
    body: 'Each requirement carries a quote copied from the resume. The desk checks every quote against the text, so you can see the evidence and spot the one that does not hold.',
  },
  {
    title: 'You make the call',
    body: 'The desk ranks and explains. You advance, hold or pass, with a reason, and that decision stays in the log next to the agent read.',
  },
]

export default function HowItWorks() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <p className="label mb-2">How it works</p>
      <h1 className="font-serif text-[30px] sm:text-[38px] leading-[1.1] tracking-tight">Built around the way hiring actually goes</h1>
      <p className="text-[14px] text-muted mt-3 leading-relaxed max-w-2xl">
        A recruiter at a small agency does not need another score out of ten. They need to know who to call first, why, and what to ask. First Round is built for that hour of the week.
      </p>

      <div className="mt-8 space-y-3">
        {STEPS.map((s, i) => (
          <div key={s.title} className="card p-5 flex gap-4">
            <span className="tnum font-serif text-[22px] text-[#CFCABE] w-7 shrink-0">{i + 1}</span>
            <div>
              <h3 className="font-medium text-[15px]">{s.title}</h3>
              <p className="text-[13.5px] text-[#3C4147] leading-relaxed mt-1">{s.body}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 card p-5">
        <h3 className="font-serif text-[19px] mb-2">What it refuses to do</h3>
        <ul className="space-y-2 text-[13.5px] text-[#3C4147] leading-relaxed">
          <li>It does not guess a skill that the resume never mentions.</li>
          <li>It does not score on age, gender, nationality, photo, school name or any protected attribute. Blind review hides names while you read.</li>
          <li>It does not reject anyone on its own. The model writes the reasoning, the code does the arithmetic, and a person makes the decision.</li>
          <li>It does not send anything to a candidate. The first message is yours to read before it goes anywhere.</li>
        </ul>
      </div>

      <div className="mt-8 flex gap-2">
        <Link to="/" className="btn btn-primary">Open the desk</Link>
      </div>
    </div>
  )
}
