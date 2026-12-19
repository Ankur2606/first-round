import { json, fail, readBody, textGuard } from './_lib/http.mjs'
import { jsonCompletion } from './_lib/llm.mjs'
import { ASSESS_SYSTEM, assessUserPrompt } from './_lib/prompts.mjs'
import { scoreAssessment } from './_lib/scoring.mjs'
import { getRole, putCandidate } from './_lib/store.mjs'

export const config = { path: '/api/assess-candidate' }

function newId() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

export default async (req) => {
  if (req.method !== 'POST') return fail(405, 'Use POST')
  const body = await readBody(req)
  const roleId = String(body.roleId || '')
  const fileName = String(body.fileName || 'resume.pdf').slice(0, 120)
  const resumeText = textGuard(body.resumeText, 16000)
  const blind = Boolean(body.blind)
  if (!roleId) return fail(400, 'roleId is required')
  if (resumeText.trim().length < 200) return fail(400, `${fileName} has too little text to read.`)

  const role = await getRole(roleId)
  if (!role) return fail(404, 'Role not found')

  try {
    const { data, meta } = await jsonCompletion({
      system: ASSESS_SYSTEM,
      user: assessUserPrompt(role, resumeText, blind),
      maxTokens: 1800,
      temperature: 0.15,
    })
    const scored = scoreAssessment(role, data, resumeText)
    const candidate = {
      id: newId(),
      roleId,
      fileName,
      blind,
      createdAt: new Date().toISOString(),
      resumeChars: resumeText.length,
      resumePreview: resumeText.slice(0, 1500),
      meta,
      ...scored,
    }
    await putCandidate(roleId, candidate)
    return json({ candidate })
  } catch (err) {
    return fail(502, err.message || 'Screening failed', { code: err.code, attempts: err.attempts, fileName })
  }
}
