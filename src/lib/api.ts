import type { Candidate, Posting, Role } from './types'

async function request<T>(path: string, init?: RequestInit, attempt = 0): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers || {}) },
  })
  const text = await res.text()
  let body: any = null
  try { body = text ? JSON.parse(text) : null } catch { body = null }
  if (!res.ok) {
    const message = body?.error || `Request failed with status ${res.status}`
    const retryable = res.status === 502 || res.status === 504 || res.status === 429
    if (retryable && attempt < 2) {
      await new Promise(r => setTimeout(r, 1200 * (attempt + 1)))
      return request<T>(path, init, attempt + 1)
    }
    const error = new Error(message) as Error & { status?: number; body?: any }
    error.status = res.status
    error.body = body
    throw error
  }
  return body as T
}

export const api = {
  health: () => request<{ ok: boolean; configured: { groq: boolean; gemini: boolean } }>('/api/health'),
  analyzeRole: (jdText: string) =>
    request<{ role: Role; meta: any }>('/api/analyze-role', { method: 'POST', body: JSON.stringify({ jdText }) }),
  assess: (payload: { role: Role; fileName: string; resumeText: string; blind: boolean }) =>
    request<{ candidate: Candidate }>('/api/assess-candidate', { method: 'POST', body: JSON.stringify(payload) }),
  generatePosting: (role: Role) =>
    request<{ posting: Posting; meta?: any }>('/api/generate-posting', { method: 'POST', body: JSON.stringify({ role }) }),
}
