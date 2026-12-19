import { providerStatus, jsonCompletion } from '../server/llm.mjs'

export const maxDuration = 60

export default async function handler(req, res) {
  const status = providerStatus()
  const base = { ok: status.groq || status.gemini, configured: { groq: status.groq, gemini: status.gemini }, time: new Date().toISOString() }
  if (req.query && req.query.ping === '1') {
    try {
      const { data, meta } = await jsonCompletion({ system: 'Reply with JSON only.', user: 'Return {"ok": true}', maxTokens: 40, temperature: 0 })
      return res.status(200).json({ ...base, ping: { ok: true, meta, data } })
    } catch (err) {
      return res.status(200).json({ ...base, ping: { ok: false, error: err.message, code: err.code, attempts: err.attempts } })
    }
  }
  return res.status(200).json(base)
}
