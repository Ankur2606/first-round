import { analyzeRole } from '../server/engine.mjs'

export const maxDuration = 60

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
  const jdText = String((req.body && req.body.jdText) || '').slice(0, 12000)
  if (jdText.trim().length < 80) return res.status(400).json({ error: 'Paste a fuller job description, at least a few lines.' })
  try {
    const { role, meta } = await analyzeRole(jdText)
    return res.status(200).json({ role, meta })
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Role analysis failed', code: err.code, attempts: err.attempts })
  }
}
