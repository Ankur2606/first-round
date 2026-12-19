export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

export function fail(status, message, extra = {}) {
  return json({ error: message, ...extra }, status)
}

export async function readBody(req) {
  try {
    return await req.json()
  } catch {
    return {}
  }
}

export function textGuard(text, max = 20000) {
  if (typeof text !== 'string') return ''
  return text.replace(/\u0000/g, ' ').slice(0, max)
}
