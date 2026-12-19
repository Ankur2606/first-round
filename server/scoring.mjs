const STATUS_POINTS = { strong: 100, meets: 78, partial: 45, missing: 0, not_evidenced: 30 }
const STATUS_ORDER = ['missing', 'not_evidenced', 'partial', 'meets', 'strong']

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function verifyQuote(quote, resumeNorm) {
  const q = norm(quote)
  if (!q || q.length < 8) return false
  if (resumeNorm.includes(q)) return true
  const words = q.split(' ')
  if (words.length < 4) return false
  const shingles = []
  for (let i = 0; i + 3 <= words.length; i++) shingles.push(words.slice(i, i + 3).join(' '))
  const hits = shingles.filter(s => resumeNorm.includes(s)).length
  return hits / shingles.length >= 0.6
}

export function cleanText(value) {
  if (typeof value !== 'string') return value
  return value
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanDeep(value) {
  if (Array.isArray(value)) return value.map(cleanDeep)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = cleanDeep(v)
    return out
  }
  if (typeof value === 'string') return cleanText(value)
  return value
}

function asStatus(value) {
  const s = String(value || '').toLowerCase().replace(/\s+/g, '_')
  if (s === 'strong' || s === 'meets' || s === 'partial' || s === 'missing' || s === 'not_evidenced') return s
  if (s === 'no_evidence' || s === 'unknown') return 'not_evidenced'
  return 'not_evidenced'
}

export function scoreAssessment(role, raw, resumeText) {
  const data = cleanDeep(raw || {})
  const resumeNorm = norm(resumeText)
  const byId = new Map()
  for (const r of Array.isArray(data.requirements) ? data.requirements : []) {
    if (r && r.requirementId) byId.set(String(r.requirementId).toLowerCase().trim(), r)
  }

  const mustHaves = (role.mustHaves || []).map((m, i) => {
    const id = `r${i + 1}`
    const given = byId.get(id) || {}
    let status = asStatus(given.status)
    const evidence = (Array.isArray(given.evidence) ? given.evidence : [])
      .map(e => (typeof e === 'string' ? e : e?.quote))
      .filter(Boolean)
      .slice(0, 3)
      .map(quote => ({ quote: cleanText(quote), verified: verifyQuote(quote, resumeNorm) }))
    const verified = evidence.filter(e => e.verified)
    let points = STATUS_POINTS[status]
    let unverified = false
    if (status !== 'not_evidenced' && status !== 'missing' && evidence.length > 0 && verified.length === 0) {
      points = Math.min(points, 45)
      unverified = true
    }
    return {
      requirementId: id,
      label: m.label,
      weight: Number(m.weight) || 0,
      status,
      points,
      note: cleanText(given.note || ''),
      evidence,
      unverified,
      evidenced: status !== 'not_evidenced' && verified.length > 0,
    }
  })

  const niceHaves = (role.niceToHaves || []).map((n, i) => {
    const id = `n${i + 1}`
    const given = byId.get(id) || {}
    const status = asStatus(given.status)
    const evidence = (Array.isArray(given.evidence) ? given.evidence : [])
      .map(e => (typeof e === 'string' ? e : e?.quote))
      .filter(Boolean)
      .slice(0, 2)
      .map(quote => ({ quote: cleanText(quote), verified: verifyQuote(quote, resumeNorm) }))
    return { requirementId: id, label: n.label, weight: Number(n.weight) || 0, status, points: STATUS_POINTS[status], note: cleanText(given.note || ''), evidence }
  })

  const mustWeight = mustHaves.reduce((a, m) => a + (m.weight || 0), 0) || 1
  const mustScore = mustHaves.reduce((a, m) => a + (m.weight || 0) * m.points, 0) / mustWeight
  const niceWeight = niceHaves.reduce((a, n) => a + (n.weight || 0), 0)
  const niceScore = niceWeight
    ? niceHaves.reduce((a, n) => a + (n.weight || 0) * n.points, 0) / niceWeight
    : 50
  let fitScore = Math.round(niceHaves.length ? mustScore * 0.85 + niceScore * 0.15 : mustScore)

  const coverage = mustHaves.reduce((a, m) => a + (m.evidenced ? (m.weight || 0) : 0), 0) / mustWeight
  const confidence = Math.max(5, Math.min(95, Math.round(coverage * 100)))

  const disqualifierHits = (Array.isArray(data.disqualifierHits) ? data.disqualifierHits : [])
    .map(d => cleanText(String(d)))
    .filter(Boolean)
  if (disqualifierHits.length) fitScore = Math.min(fitScore, 42)

  let verdict = fitScore >= 80 ? 'strong' : fitScore >= 64 ? 'yes' : fitScore >= 46 ? 'maybe' : 'no'
  if (disqualifierHits.length && verdict === 'yes') verdict = 'maybe'
  if (confidence < 45 && (verdict === 'strong' || verdict === 'yes')) verdict = 'maybe'

  const unverifiedCount = mustHaves.filter(m => m.unverified).length

  const strengths = (Array.isArray(data.strengths) ? data.strengths : []).slice(0, 5).map(s => ({
    point: cleanText(typeof s === 'string' ? s : s?.point || ''),
    evidence: cleanText(typeof s === 'string' ? '' : s?.evidence || ''),
  })).filter(s => s.point)

  const gaps = (Array.isArray(data.gaps) ? data.gaps : []).slice(0, 5).map(g => ({
    point: cleanText(typeof g === 'string' ? g : g?.point || ''),
    severity: String(typeof g === 'string' ? 'medium' : g?.severity || 'medium').toLowerCase(),
  })).filter(g => g.point)

  const risks = (Array.isArray(data.risks) ? data.risks : []).slice(0, 4).map(r => ({
    label: cleanText(typeof r === 'string' ? r : r?.label || ''),
    detail: cleanText(typeof r === 'string' ? '' : r?.detail || ''),
  })).filter(r => r.label)

  const questions = (Array.isArray(data.interviewQuestions) ? data.interviewQuestions : []).slice(0, 5).map(q => ({
    question: cleanText(typeof q === 'string' ? q : q?.question || ''),
    why: cleanText(typeof q === 'string' ? '' : q?.why || ''),
  })).filter(q => q.question)

  const identity = data.identity || {}
  const profile = data.profile || {}

  return {
    identity: {
      name: cleanText(identity.name || ''),
      email: cleanText(identity.email || ''),
      phone: cleanText(identity.phone || ''),
      location: cleanText(identity.location || ''),
      links: (Array.isArray(identity.links) ? identity.links : []).map(l => cleanText(String(l))).filter(Boolean).slice(0, 3),
    },
    profile: {
      currentTitle: cleanText(profile.currentTitle || ''),
      currentCompany: cleanText(profile.currentCompany || ''),
      yearsExperience: Number(profile.yearsExperience) || 0,
      education: (Array.isArray(profile.education) ? profile.education : []).map(e => cleanText(String(e))).slice(0, 3),
      topSkills: (Array.isArray(profile.topSkills) ? profile.topSkills : []).map(s => cleanText(String(s))).slice(0, 8),
    },
    requirements: mustHaves,
    niceHaves,
    fitScore,
    confidence,
    verdict,
    headline: cleanText(data.headline || ''),
    summary: cleanText(data.summary || ''),
    strengths,
    gaps,
    risks,
    disqualifierHits,
    interviewQuestions: questions,
    nextStep: cleanText(data.nextStep || ''),
    evidence: {
      verified: mustHaves.reduce((a, m) => a + m.evidence.filter(e => e.verified).length, 0),
      total: mustHaves.reduce((a, m) => a + m.evidence.length, 0),
      unverifiedRequirements: unverifiedCount,
    },
  }
}

export { STATUS_ORDER }
