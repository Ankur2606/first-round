import { generatePosting } from '../server/engine.mjs'

export const maxDuration = 60

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' })
  const role = req.body && req.body.role
  if (!role || !Array.isArray(role.mustHaves)) return res.status(400).json({ error: 'A role with requirements is required' })
  try {
    const { posting, meta } = await generatePosting(role)
    return res.status(200).json({ posting, meta })
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Posting generation failed', code: err.code, attempts: err.attempts })
  }
}
