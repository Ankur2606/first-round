import { assessCandidate } from '../server/engine.mjs'

export const maxDuration = 60

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
  const body = req.body || {}
  const role = body.role
  const fileName = String(body.fileName || 'resume.pdf').slice(0, 120)
  const resumeText = String(body.resumeText || '').slice(0, 16000)
  const blind = Boolean(body.blind)
  if (!role || !Array.isArray(role.mustHaves)) return res.status(400).json({ error: 'A role with requirements is required' })
  if (resumeText.trim().length < 200) return res.status(400).json({ error: fileName + ' has too little text to read.' })
  try {
    const candidate = await assessCandidate({ role, fileName, resumeText, blind })
    return res.status(200).json({ candidate })
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Screening failed', code: err.code, attempts: err.attempts, fileName })
  }
}
