import { providerStatus, jsonCompletion } from '../server/llm.mjs'

export const maxDuration = 60

export default async function handler(req, res) {
  const status = providerStatus()
  const base = { ok: status.groq || status.gemini, configured: { groq: status.groq, gemini: status.gemini }, time: new Date().toISOString() }
  if (req.query && req.query.ping === '1') {
    try {
      const failFirst = Boolean(req.query && req.query.fail === '1')
      const { data, meta } = await jsonCompletion({
        system: 'You are a health check for a JSON API. Reply with one JSON object and nothing else.',
        user: 'Reply with exactly this object: {"ok": true}',
        maxTokens: 400,
        temperature: 0,
        failFirst,
      })
      return res.status(200).json({ ...base, ping: { ok: true, meta, data } })
    } catch (err) {
      return res.status(200).json({ ...base, ping: { ok: false, error: err.message, code: err.code, attempts: err.attempts } })
    }
  }
  return res.status(200).json(base)
}
