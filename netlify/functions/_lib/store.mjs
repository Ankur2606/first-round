import { getStore } from '@netlify/blobs'

function store() {
  return getStore({ name: 'first-round', consistency: 'strong' })
}

export async function putRole(role) {
  const s = store()
  await s.setJSON(`roles/${role.id}.json`, role)
  const index = await s.get('index/roles.json', { type: 'json' }).catch(() => null)
  const ids = new Set(Array.isArray(index) ? index : [])
  ids.add(role.id)
  await s.setJSON('index/roles.json', [...ids])
  return role
}

export async function getRole(id) {
  if (!id) return null
  return await store().get(`roles/${id}.json`, { type: 'json' }).catch(() => null)
}

export async function deleteRole(id) {
  const s = store()
  await s.delete(`roles/${id}.json`)
  const index = await s.get('index/roles.json', { type: 'json' }).catch(() => null)
  await s.setJSON('index/roles.json', (Array.isArray(index) ? index : []).filter(x => x !== id))
  const list = await s.list({ prefix: `candidates/${id}/` })
  await Promise.all(list.blobs.map(b => s.delete(b.key)))
}

export async function listRoles() {
  const s = store()
  const index = await s.get('index/roles.json', { type: 'json' }).catch(() => null)
  const ids = Array.isArray(index) ? index : []
  const roles = await Promise.all(ids.map(id => getRole(id)))
  return roles.filter(Boolean).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

export async function putCandidate(roleId, candidate) {
  await store().setJSON(`candidates/${roleId}/${candidate.id}.json`, candidate)
  return candidate
}

export async function listCandidates(roleId) {
  const s = store()
  const list = await s.list({ prefix: `candidates/${roleId}/` })
  const items = await Promise.all(list.blobs.map(b => s.get(b.key, { type: 'json' }).catch(() => null)))
  return items.filter(Boolean).sort((a, b) => (b.fitScore || 0) - (a.fitScore || 0))
}

export async function deleteCandidate(roleId, candidateId) {
  await store().delete(`candidates/${roleId}/${candidateId}.json`)
}

export async function clearCandidates(roleId) {
  const s = store()
  const list = await s.list({ prefix: `candidates/${roleId}/` })
  await Promise.all(list.blobs.map(b => s.delete(b.key)))
}
