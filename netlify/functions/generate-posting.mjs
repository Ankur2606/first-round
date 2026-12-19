import { json, fail, readBody } from './_lib/http.mjs'
import { jsonCompletion } from './_lib/llm.mjs'
import { POSTING_SYSTEM, postingUserPrompt, CHANNELS } from './_lib/prompts.mjs'
import { cleanText } from './_lib/scoring.mjs'
import { getRole, putRole } from './_lib/store.mjs'

export const config = { path: '/api/generate-posting' }

const byId = new Map(CHANNELS.map(c => [c.id, c]))

function list(value, max, len = 240) {
  return (Array.isArray(value) ? value : []).map(v => cleanText(String(v)).slice(0, len)).filter(Boolean).slice(0, max)
}

export default async (req) => {
  if (req.method !== 'POST') return fail(405, 'Use POST')
  const body = await readBody(req)
  const role = await getRole(String(body.roleId || ''))
  if (!role) return fail(404, 'Role not found')

  try {
    const { data, meta } = await jsonCompletion({
      system: POSTING_SYSTEM,
      user: postingUserPrompt(role),
      maxTokens: 1700,
      temperature: 0.5,
    })
    const channels = (Array.isArray(data.channels) ? data.channels : [])
      .map(c => {
        const known = byId.get(String(c?.id || '').toLowerCase())
        if (!known) return null
        return {
          id: known.id,
          name: known.name,
          audience: known.audience,
          cost: known.cost,
          speed: known.speed,
          why: cleanText(String(c.why || known.note)).slice(0, 320),
          firstMove: cleanText(String(c.firstMove || '')).slice(0, 220),
        }
      })
      .filter(Boolean)
      .slice(0, 5)

    const posting = {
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
        linkedin: cleanText(String(data.social?.linkedin || '')).slice(0, 900),
        instagram: cleanText(String(data.social?.instagram || '')).slice(0, 900),
      },
      channels,
      generatedAt: new Date().toISOString(),
      meta,
    }
    const saved = await putRole({ ...role, posting })
    return json({ posting, role: saved })
  } catch (err) {
    return fail(502, err.message || 'Posting generation failed', { code: err.code, attempts: err.attempts })
  }
}
