import type { Candidate, Role } from './types'

const ROLES_KEY = 'fr_roles_v1'
const CANDS_KEY = 'fr_candidates_v1'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : fallback
  } catch { return fallback }
}

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked */ }
}

export const local = {
  listRoles(): Role[] {
    return read<Role[]>(ROLES_KEY, []).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  },
  getRole(id: string): Role | null {
    return this.listRoles().find(r => r.id === id) || null
  },
  saveRole(role: Role): Role {
    const roles = read<Role[]>(ROLES_KEY, [])
    const index = roles.findIndex(r => r.id === role.id)
    const next = { ...role, updatedAt: new Date().toISOString() }
    if (index >= 0) roles[index] = next
    else roles.push(next)
    write(ROLES_KEY, roles)
    return next
  },
  deleteRole(id: string) {
    write(ROLES_KEY, read<Role[]>(ROLES_KEY, []).filter(r => r.id !== id))
    write(CANDS_KEY, read<Record<string, Candidate[]>>(CANDS_KEY, {})[id] ? (() => {
      const all = read<Record<string, Candidate[]>>(CANDS_KEY, {})
      delete all[id]
      return all
    })() : {})
  },
  listCandidates(roleId: string): Candidate[] {
    const all = read<Record<string, Candidate[]>>(CANDS_KEY, {})
    return (all[roleId] || []).sort((a, b) => (b.fitScore - a.fitScore) || a.id.localeCompare(b.id))
  },
  saveCandidate(candidate: Candidate): Candidate {
    const all = read<Record<string, Candidate[]>>(CANDS_KEY, {})
    const list = all[candidate.roleId] || []
    const index = list.findIndex(c => c.id === candidate.id)
    if (index >= 0) list[index] = candidate
    else list.push(candidate)
    all[candidate.roleId] = list
    write(CANDS_KEY, all)
    return candidate
  },
  clearCandidates(roleId: string) {
    const all = read<Record<string, Candidate[]>>(CANDS_KEY, {})
    all[roleId] = []
    write(CANDS_KEY, all)
  },
}
