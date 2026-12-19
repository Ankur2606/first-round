import { json, fail, readBody } from './_lib/http.mjs'
import { listRoles, putRole, getRole, deleteRole, listCandidates, clearCandidates } from './_lib/store.mjs'

export const config = { path: '/api/roles' }

function newId() {
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

export default async (req) => {
  const url = new URL(req.url)
  if (req.method === 'GET') {
    const id = url.searchParams.get('id')
    if (id) {
      const role = await getRole(id)
      if (!role) return fail(404, 'Role not found')
      return json({ role })
    }
    const roles = await listRoles()
    const withCounts = await Promise.all(roles.map(async role => {
      const candidates = await listCandidates(role.id).catch(() => [])
      const shortlisted = candidates.filter(c => c.verdict === 'strong' || c.verdict === 'yes').length
      return { ...role, candidateCount: candidates.length, shortlistCount: shortlisted, topScore: candidates[0]?.fitScore || 0 }
    }))
    return json({ roles: withCounts })
  }

  if (req.method === 'POST') {
    const body = await readBody(req)
    const incoming = body.role
    if (!incoming || !Array.isArray(incoming.mustHaves)) return fail(400, 'A role with requirements is required')
    const existing = incoming.id ? await getRole(incoming.id) : null
    const role = {
      ...existing,
      ...incoming,
      id: incoming.id || newId(),
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await putRole(role)
    return json({ role })
  }

  if (req.method === 'DELETE') {
    const id = url.searchParams.get('id')
    if (!id) return fail(400, 'id is required')
    if (url.searchParams.get('candidates') === '1') {
      await clearCandidates(id)
      return json({ cleared: true })
    }
    await deleteRole(id)
    return json({ deleted: true })
  }

  return fail(405, 'Use GET, POST or DELETE')
}
