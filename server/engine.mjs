import { jsonCompletion } from './llm.mjs'
import { ROLE_SYSTEM, roleUserPrompt, ASSESS_SYSTEM, assessUserPrompt, POSTING_SYSTEM, postingUserPrompt, CHANNELS } from './prompts.mjs'
import { cleanText, scoreAssessment } from './scoring.mjs'

const byChannel = new Map(CHANNELS.map(c => [c.id, c]))

function scaleWeights(list) {
  const items = list.map(x => ({ ...x, weight: Math.max(1, Math.round(Number(x.weight) || 1)) }))
  const total = items.reduce((a, x) => a + x.weight, 0) || 1
  let running = 0
  return items.map((x, i) => {
    const w = i === items.length - 1 ? 100 - running : Math.round((x.weight / total) * 100)
    running += w
    return { ...x, weight: Math.max(1, w) }
  })
}

export function normalizeRole(data, jdText) {
  const must = (Array.isArray(data.mustHaves) ? data.mustHaves : [])
    .filter(m => m && (m.label || m.description))
    .slice(0, 8)
    .map((m, i) => ({
      id: `r${i + 1}`,
      label: cleanText(String(m.label || `Requirement ${i + 1}`)).slice(0, 90),
      description: cleanText(String(m.description || '')).slice(0, 240),
      weight: Number(m.weight) || 10,
      evidenceHint: cleanText(String(m.evidenceHint || '')).slice(0, 200),
    }))
  const nice = (Array.isArray(data.niceToHaves) ? data.niceToHaves : [])
    .filter(n => n && n.label)
    .slice(0, 4)
    .map((n, i) => ({
      id: `n${i + 1}`,
      label: cleanText(String(n.label)).slice(0, 90),
      description: cleanText(String(n.description || '')).slice(0, 200),
      weight: Math.max(1, Number(n.weight) || 5),
    }))
  return {
    title: cleanText(String(data.title || 'Untitled role')).slice(0, 90),
    seniority: cleanText(String(data.seniority || '')).slice(0, 60),
    location: cleanText(String(data.location || '')).slice(0, 80),
    workMode: cleanText(String(data.workMode || '')).slice(0, 40),
    compRange: cleanText(String(data.compRange || '')).slice(0, 60),
    summary: cleanText(String(data.summary || '')).slice(0, 600),
    idealProfile: cleanText(String(data.idealProfile || '')).slice(0, 600),
    mustHaves: scaleWeights(must),
    niceToHaves: nice,
    disqualifiers: (Array.isArray(data.disqualifiers) ? data.disqualifiers : []).map(d => cleanText(String(d))).slice(0, 5),
    keywords: (Array.isArray(data.keywords) ? data.keywords : []).map(k => cleanText(String(k))).slice(0, 12),
    responsibilities: (Array.isArray(data.responsibilities) ? data.responsibilities : []).map(r => cleanText(String(r))).slice(0, 8),
    jdText,
  }
}

export async function analyzeRole(jdText) {
  const { data, meta } = await jsonCompletion({ system: ROLE_SYSTEM, user: roleUserPrompt(jdText), maxTokens: 2600, temperature: 0.25 })
  const role = normalizeRole(data, jdText)
  if (!role.mustHaves.length) throw new Error('The model did not return requirements. Try again.')
  return { role, meta }
}

export async function assessCandidate({ role, fileName, resumeText, blind }) {
  const { data, meta } = await jsonCompletion({ system: ASSESS_SYSTEM, user: assessUserPrompt(role, resumeText.slice(0, 9000), blind), maxTokens: 3000, temperature: 0.15 })
  const scored = scoreAssessment(role, data, resumeText)
  return {
    id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    fileName: String(fileName || 'resume.pdf').slice(0, 120),
    blind: Boolean(blind),
    createdAt: new Date().toISOString(),
    resumeChars: resumeText.length,
    resumePreview: resumeText.slice(0, 1200),
    meta,
    ...scored,
  }
}

function list(value, max, len = 240) {
  return (Array.isArray(value) ? value : []).map(v => cleanText(String(v)).slice(0, len)).filter(Boolean).slice(0, max)
}

export async function generatePosting(role) {
  const { data, meta } = await jsonCompletion({ system: POSTING_SYSTEM, user: postingUserPrompt(role), maxTokens: 2600, temperature: 0.5 })
  const channels = (Array.isArray(data.channels) ? data.channels : [])
    .map(c => {
      const known = byChannel.get(String(c && c.id || '').toLowerCase())
      if (!known) return null
      return {
        id: known.id, name: known.name, audience: known.audience, cost: known.cost, speed: known.speed,
        why: cleanText(String(c.why || known.note)).slice(0, 320),
        firstMove: cleanText(String(c.firstMove || '')).slice(0, 220),
      }
    })
    .filter(Boolean)
    .slice(0, 5)
  return {
    posting: {
      title: cleanText(String(data.title || role.title)).slice(0, 100),
      hook: cleanText(String(data.hook || '')).slice(0, 240),
      aboutRole: cleanText(String(data.aboutRole || '')).slice(0, 900),
      responsibilities: list(data.responsibilities, 7),
      mustHaves: list(data.mustHaves, 7),
      niceToHaves: list(data.niceToHaves, 5),
      compensation: cleanText(String(data.compensation || role.compRange || '')).slice(0, 160),
      location: cleanText(String(data.location || role.location || '')).slice(0, 120),
      howToApply: cleanText(String(data.howToApply || '')).slice(0, 300),
      screeningQuestions: list(data.screeningQuestions, 5),
      keywords: list(data.keywords, 10, 40),
      social: {
        linkedin: cleanText(String(data.social && data.social.linkedin || '')).slice(0, 900),
        instagram: cleanText(String(data.social && data.social.instagram || '')).slice(0, 900),
      },
      channels,
      generatedAt: new Date().toISOString(),
      meta,
    },
    meta,
  }
}
