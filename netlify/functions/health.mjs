import { json } from './_lib/http.mjs'
import { providerStatus, jsonCompletion } from './_lib/llm.mjs'

export const config = { path: '/api/health' }

export default async (req) => {
  const url = new URL(req.url)
  const status = providerStatus()
  const base = {
    ok: status.groq || status.gemini,
    configured: { groq: status.groq, gemini: status.gemini },
    time: new Date().toISOString(),
  }
  if (url.searchParams.get('ping') === '1') {
    try {
      const { data, meta } = await jsonCompletion({
        system: 'Reply with JSON only.',
        user: 'Return {"ok": true, "role": "hiring desk"}',
        maxTokens: 40,
        temperature: 0,
      })
      return json({ ...base, ping: { ok: true, meta, data } })
    } catch (err) {
      return json({ ...base, ping: { ok: false, error: err.message, code: err.code, attempts: err.attempts } }, 200)
    }
  }
  return json(base)
}
