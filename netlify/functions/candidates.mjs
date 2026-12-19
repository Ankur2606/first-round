import { json, fail, readBody } from './_lib/http.mjs'
import { listCandidates, putCandidate, deleteCandidate } from './_lib/store.mjs'

export const config = { path: '/api/candidates' }

export default async (req) => {
  const url = new URL(req.url)
  const roleId = url.searchParams.get('roleId')

  if (req.method === 'GET') {
    if (!roleId) return fail(400, 'roleId is required')
    const candidates = await listCandidates(roleId)
    return json({ candidates })
  }

  if (req.method === 'POST') {
    const body = await readBody(req)
    const candidate = body.candidate
    if (!candidate?.id || !candidate?.roleId) return fail(400, 'candidate with id and roleId is required')
    const saved = await putCandidate(candidate.roleId, candidate)
    return json({ candidate: saved })
  }

  if (req.method === 'DELETE') {
    const id = url.searchParams.get('id')
    if (!roleId || !id) return fail(400, 'roleId and id are required')
    await deleteCandidate(roleId, id)
    return json({ deleted: true })
  }

  return fail(405, 'Use GET, POST or DELETE')
}
