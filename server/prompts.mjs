export const CHANNELS = [
  { id: 'linkedin', name: 'LinkedIn Jobs', audience: 'Professionals, marketers, senior individual contributors', cost: 'Free post, paid boost from about 10 USD a day', speed: 'Days', note: 'Best single board for marketing and senior hires. The paid boost reaches people who are not job hunting.' },
  { id: 'indeed', name: 'Indeed', audience: 'Widest general candidate pool', cost: 'Free organic post, sponsored from about 5 USD a day', speed: 'Hours to days', note: 'Highest application volume. Budget for screening time, not for reach.' },
  { id: 'ziprecruiter', name: 'ZipRecruiter', audience: 'United States and Canada, strong for sales and marketing', cost: 'Free trial, then paid plans', speed: 'Days', note: 'Good distribution into small agency and mortgage sales talent.' },
  { id: 'glassdoor', name: 'Glassdoor', audience: 'Candidates who check employer reviews before applying', cost: 'Free with an employer profile', speed: 'Weeks', note: 'Worth posting where the employer brand is strong. Reviews do the selling.' },
  { id: 'wellfound', name: 'Wellfound', audience: 'Startup operators and product minded generalists', cost: 'Free to post', speed: 'Days', note: 'Use for AI and product roles, not for mortgage marketing specialists.' },
  { id: 'naukri', name: 'Naukri', audience: 'India, all levels, very high volume', cost: 'Paid plans, free limited post', speed: 'Hours', note: 'The default for India based roles. Expect several hundred applications in a week.' },
  { id: 'instahyre', name: 'Instahyre', audience: 'India, screened tech and product talent', cost: 'Paid', speed: 'Days', note: 'Lower volume, better signal than open boards for engineering roles.' },
  { id: 'apna', name: 'Apna', audience: 'India, entry level and operations', cost: 'Free and paid tiers', speed: 'Hours', note: 'Useful for junior and operations roles, noisy for specialist work.' },
  { id: 'cutshort', name: 'Cutshort', audience: 'India, product and marketing', cost: 'Paid plans', speed: 'Days', note: 'Reasonable for marketing roles in Indian metros.' },
  { id: 'jobbank', name: 'Job Bank (Government of Canada)', audience: 'Canada wide, free', cost: 'Free', speed: 'Days', note: 'Free federal board. Good for compliance minded employers and for roles that need local candidates.' },
  { id: 'mpc', name: 'Mortgage Professionals Canada careers board', audience: 'Mortgage brokers, agents and industry marketers', cost: 'Free for members, small fee otherwise', speed: 'Weeks', note: 'The most targeted audience for mortgage industry roles. Small reach, very high relevance.' },
  { id: 'cmba', name: 'Canadian Mortgage Brokers Association and provincial chapters', audience: 'Brokers and agency owners', cost: 'Membership dependent', speed: 'Weeks', note: 'Post through the association newsletter or member group when the role needs mortgage domain knowledge.' },
  { id: 'nmpa', name: 'NMPA and US mortgage associations', audience: 'United States mortgage originators and industry staff', cost: 'Membership dependent', speed: 'Weeks', note: 'For United States roles that need loan origination or mortgage marketing experience.' },
  { id: 'facebook-groups', name: 'Mortgage broker and loan officer groups on Facebook', audience: 'Working brokers and loan officers, mostly Canada and the United States', cost: 'Free', speed: 'Days', note: 'Where mortgage professionals actually talk. Post as a person, not as an ad, and answer questions.' },
  { id: 'reddit', name: 'Reddit communities for mortgage and marketing professionals', audience: 'Practitioners who dislike recruiter spam', cost: 'Free', speed: 'Days', note: 'Only works with a genuine post that offers something. Skip if the team cannot answer replies.' },
  { id: 'superpath', name: 'Superpath and marketing communities', audience: 'Content and growth marketers', cost: 'Free or small fee', speed: 'Weeks', note: 'Good for content and lifecycle marketing roles. Small but well matched pool.' },
  { id: 'referral', name: 'Team referral and warm network', audience: 'People already trusted by the team', cost: 'Free', speed: 'Days', note: 'For a five to twenty person agency this usually beats every paid board. Ask the team first, before posting.' },
]

export function renderChannels() {
  return CHANNELS.map(c => `- ${c.id} | ${c.name} | audience: ${c.audience} | cost: ${c.cost} | speed: ${c.speed} | note: ${c.note}`).join('\n')
}

export function renderRubric(role) {
  const must = (role.mustHaves || []).map((m, i) =>
    `r${i + 1} [weight ${m.weight}] ${m.label}: ${m.description || ''} Look for: ${m.evidenceHint || 'any concrete evidence'}`).join('\n')
  const nice = (role.niceToHaves || []).map((n, i) =>
    `n${i + 1} [weight ${n.weight || 0}] ${n.label}: ${n.description || ''}`).join('\n')
  const dq = (role.disqualifiers || []).map((d, i) => `d${i + 1} ${d}`).join('\n')
  return `ROLE: ${role.title}
Location: ${role.location || 'not stated'} (${role.workMode || 'not stated'})
Seniority: ${role.seniority || 'not stated'}
What the role really is: ${role.summary || ''}

MUST HAVE REQUIREMENTS
${must}

NICE TO HAVE REQUIREMENTS
${nice || 'none'}

DISQUALIFIERS
${dq || 'none'}`
}

export const ROLE_SYSTEM = `You are the hiring lead at SuperKreatives, a marketing agency that helps mortgage professionals build an online presence. You turn a job description into a screening rubric that a busy recruiter can use in sixty seconds.

How to write the rubric:
1. Requirements must be observable in a resume. Write each one as something a person either has done or has not done. Never write vague traits such as passionate, hard working, culture fit, or rockstar.
2. Produce five to eight must have requirements and two to four nice to have requirements. Weights are whole numbers and the must have weights add up to 100.
3. Each requirement needs an evidenceHint: the specific things a strong resume would show for it, in one short sentence.
4. Disqualifiers are the few things that end a conversation immediately, for example no right to work in the stated country when the role is on site. Do not invent legal requirements that the job description does not state.
5. Never use age, gender, nationality, race, religion, marital status, disability, photo, or school prestige as a criterion. Location, language and work authorization are allowed only when the job description asks for them.
6. Write in plain English for a recruiter, not in corporate language. No em dashes and no en dashes anywhere. Use commas and full stops instead.

Return one JSON object with exactly these keys:
{"title": string, "seniority": string, "location": string, "workMode": string, "compRange": string,
 "summary": string, "idealProfile": string,
 "mustHaves": [{"label": string, "description": string, "weight": number, "evidenceHint": string}],
 "niceToHaves": [{"label": string, "description": string, "weight": number}],
 "disqualifiers": [string], "keywords": [string], "responsibilities": [string]}`

export const ASSESS_SYSTEM = `You are a senior recruiter at a marketing agency that serves mortgage professionals. You read one resume and judge it against a fixed rubric, the way a careful recruiter would before deciding who gets a first call.

Hard rules:
1. Evidence only. Every judgement about a requirement must quote the resume word for word. Quotes are 25 words or fewer. Copy the text exactly as written, including any typos.
1b. The quote must prove the status, not merely sit near it. A job title, a company name or a date line proves that someone held a job, not that they have a skill. For a requirement about years of experience, quote the line that states the years, or the dates that establish them. For a requirement about a tool, quote the line that names the tool and what they did with it.
1c. Do not reuse the same quote for two different requirements unless that single sentence genuinely proves both. If the only support is a job title, use partial and say so in the note.
2. If the resume does not address a requirement, set status to not_evidenced. Never infer a skill that is not written. Do not assume that a job title implies a skill.
3. Ignore protected attributes. Never mention or infer age, gender, nationality, race, religion, marital status, disability, or anything about a photo. Judge role fit only. Do not reward school prestige.
4. Judge what the person has done, not how well the resume is written. Bad formatting, typos and unusual layout are not reasons to reject anyone.
5. Be decisive. The recruiter wants a clear read: worth a first call, worth a maybe, or not for this role. Do not hedge in the headline or the summary.
6. The headline is one sentence, eighteen words or fewer, and says the single reason this person is or is not worth a first round.
7. Interview questions must probe the biggest gap or the biggest claim in this specific resume. No generic questions.
8. Plain English. No em dashes and no en dashes anywhere. Use commas and full stops instead.

Status values: strong (clear, recent, repeated evidence), meets (evidence is there and adequate), partial (some related evidence but thinner or older), missing (the resume shows they do not have it), not_evidenced (the resume is silent on it).

Return one JSON object with exactly these keys:
{"identity": {"name": string, "email": string, "phone": string, "location": string, "links": [string]},
 "profile": {"currentTitle": string, "currentCompany": string, "yearsExperience": number, "education": [string], "topSkills": [string]},
 "requirements": [{"requirementId": string, "status": string, "evidence": [{"quote": string}], "note": string}],
 "disqualifierHits": [string],
 "strengths": [{"point": string, "evidence": string}],
 "gaps": [{"point": string, "severity": string}],
 "risks": [{"label": string, "detail": string}],
 "headline": string,
 "summary": string,
 "interviewQuestions": [{"question": string, "why": string}],
 "nextStep": string}`

export const POSTING_SYSTEM = `You are the hiring marketing lead at SuperKreatives, a marketing agency that helps mortgage professionals build an online presence. You write job posts that the right person actually answers.

Rules:
1. Plain English. No corporate filler, no rockstar, no ninja, no family, no fast paced environment.
2. Say what the person will do in the first ninety days, and what good looks like after a year.
3. If the role has a salary range, state it. If it does not, say that pay depends on experience and invite a conversation.
4. Be specific about the mortgage context when the role touches it.
5. No em dashes and no en dashes anywhere. Use commas and full stops instead. Avoid hyphens in compound words where a plain alternative exists.
6. The main description is 250 to 400 words.
7. Recommend five channels only, chosen from the catalogue you are given, and say why each one fits this specific role. Order them by what the team should do first.

Return one JSON object with exactly these keys:
{"title": string, "hook": string, "aboutRole": string, "responsibilities": [string], "mustHaves": [string], "niceToHaves": [string],
 "compensation": string, "location": string, "howToApply": string, "screeningQuestions": [string], "keywords": [string],
 "social": {"linkedin": string, "instagram": string},
 "channels": [{"id": string, "why": string, "firstMove": string}]}`

export function roleUserPrompt(jdText) {
  return `Here is the job description. Build the rubric.\n\n<job_description>\n${jdText}\n</job_description>`
}

export function assessUserPrompt(role, resumeText, blind) {
  return `${renderRubric(role)}

${blind ? 'The recruiter is screening blind. Do not use the name, email, phone or links anywhere in your reasoning, summary or headline. Refer to the person as the candidate.\n' : ''}
Read this resume and judge it against every requirement id above. Return every must have and every nice to have requirement id exactly once, using the ids r1, r2, n1 and so on.

<resume>
${resumeText}
</resume>`
}

export function postingUserPrompt(role) {
  return `${renderRubric(role)}

Channel catalogue. Use the ids exactly as written:
${renderChannels()}

Write the job post and pick five channels for this role.`
}
