// netlify/functions/_lib/http.mjs
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

// netlify/functions/_lib/llm.mjs
var GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
var GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
var GROQ_MODELS = [...new Set([
  process.env.GROQ_MODEL,
  "openai/gpt-oss-120b",
  "llama-3.3-70b-versatile",
  "moonshotai/kimi-k2-instruct",
  "qwen/qwen3-32b"
].filter(Boolean))];
var GEMINI_MODELS = [...new Set([
  process.env.GEMINI_MODEL,
  "gemini-2.5-flash",
  "gemini-2.0-flash"
].filter(Boolean))];
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
async function fetchJson(url, options, timeoutMs = 26e3) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text };
    }
    return { ok: res.ok, status: res.status, headers: res.headers, body };
  } finally {
    clearTimeout(timer);
  }
}
function extractJson(text) {
  if (!text) return null;
  let t = String(text).trim();
  t = t.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  const slice = t.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}
async function callGroq(model, { system, user, maxTokens, temperature }) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw Object.assign(new Error("GROQ_API_KEY is not set"), { code: "no_key" });
  const { ok, status, headers, body } = await fetchJson(GROQ_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: "json_object" }
    })
  });
  if (!ok) {
    const msg = body?.error?.message || `Groq error ${status}`;
    const err = new Error(msg);
    err.status = status;
    err.code = status === 429 ? "rate_limit" : status === 404 || /model/i.test(msg) ? "model" : "provider";
    err.retryAfter = Number(headers.get("retry-after") || 0);
    throw err;
  }
  const content = body?.choices?.[0]?.message?.content;
  return { content, usage: body?.usage, model };
}
async function callGemini(model, { system, user, maxTokens, temperature }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error("GEMINI_API_KEY is not set"), { code: "no_key" });
  const url = `${GEMINI_BASE}/${model}:generateContent?key=${key}`;
  const { ok, status, body } = await fetchJson(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { temperature, maxOutputTokens: maxTokens, responseMimeType: "application/json" }
    })
  });
  if (!ok) {
    const msg = body?.error?.message || `Gemini error ${status}`;
    const err = new Error(msg);
    err.status = status;
    err.code = status === 429 ? "rate_limit" : status === 404 || /model/i.test(msg) ? "model" : "provider";
    throw err;
  }
  const content = body?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  return { content, usage: body?.usageMetadata, model };
}
function providerStatus() {
  return {
    groq: Boolean(process.env.GROQ_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY),
    groqModels: GROQ_MODELS,
    geminiModels: GEMINI_MODELS
  };
}
async function jsonCompletion({ system, user, maxTokens = 1600, temperature = 0.2 }) {
  const started = Date.now();
  const attempts = [];
  const plan = [];
  if (process.env.GROQ_API_KEY) GROQ_MODELS.forEach((m) => plan.push({ provider: "groq", model: m }));
  if (process.env.GEMINI_API_KEY) GEMINI_MODELS.forEach((m) => plan.push({ provider: "gemini", model: m }));
  if (!plan.length) {
    throw Object.assign(new Error("No language model key is configured on the server"), { code: "no_key" });
  }
  let lastErr = null;
  for (const step of plan) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const out = step.provider === "groq" ? await callGroq(step.model, { system, user, maxTokens, temperature }) : await callGemini(step.model, { system, user, maxTokens, temperature });
        const data = extractJson(out.content);
        if (!data) throw Object.assign(new Error("Model returned text that is not JSON"), { code: "bad_json" });
        return {
          data,
          meta: {
            provider: step.provider,
            model: out.model,
            latencyMs: Date.now() - started,
            attempts: attempts.length + 1,
            usage: out.usage || null
          }
        };
      } catch (err) {
        lastErr = err;
        attempts.push({ provider: step.provider, model: step.model, code: err.code || "error", message: String(err.message || err).slice(0, 200) });
        if (err.code === "no_key") break;
        if (err.code === "rate_limit") {
          const wait = Math.min(8e3, Math.max(1500, (err.retryAfter || 2) * 1e3));
          if (attempt === 0) {
            await sleep(wait);
            continue;
          }
          break;
        }
        if (err.code === "model") break;
        if (attempt === 0) {
          await sleep(600);
          continue;
        }
        break;
      }
    }
  }
  const error = new Error(`The model call failed after ${attempts.length} attempts`);
  error.code = lastErr?.code || "provider";
  error.attempts = attempts;
  throw error;
}

// netlify/functions/health.mjs
var config = { path: "/api/health" };
var health_default = async (req) => {
  const url = new URL(req.url);
  const status = providerStatus();
  const base = {
    ok: status.groq || status.gemini,
    configured: { groq: status.groq, gemini: status.gemini },
    time: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (url.searchParams.get("ping") === "1") {
    try {
      const { data, meta } = await jsonCompletion({
        system: "Reply with JSON only.",
        user: 'Return {"ok": true, "role": "hiring desk"}',
        maxTokens: 40,
        temperature: 0
      });
      return json({ ...base, ping: { ok: true, meta, data } });
    } catch (err) {
      return json({ ...base, ping: { ok: false, error: err.message, code: err.code, attempts: err.attempts } }, 200);
    }
  }
  return json(base);
};
export {
  config,
  health_default as default
};
