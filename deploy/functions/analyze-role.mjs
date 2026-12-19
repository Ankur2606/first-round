// netlify/functions/_lib/http.mjs
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
function fail(status, message, extra = {}) {
  return json({ error: message, ...extra }, status);
}
async function readBody(req) {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
function textGuard(text, max = 2e4) {
  if (typeof text !== "string") return "";
  return text.replace(/\u0000/g, " ").slice(0, max);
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

// netlify/functions/_lib/prompts.mjs
var ROLE_SYSTEM = `You are the hiring lead at SuperKreatives, a marketing agency that helps mortgage professionals build an online presence. You turn a job description into a screening rubric that a busy recruiter can use in sixty seconds.

How to write the rubric:
1. Requirements must be observable in a resume. Write each one as something a person either has done or has not done. Never write vague traits such as passionate, hard working, culture fit, or rockstar.
2. Produce five to eight must have requirements and two to four nice to have requirements. Weights are whole numbers and the must have weights add up to 100.
3. Each requirement needs an evidenceHint: the specific things a strong resume would show for it, in one short sentence.
4. Disqualifiers are the few things that end a conversation immediately, for example no right to work in the stated country when the role is on site. Do not invent legal requirements that the job description does not state.
5. Never use age, gender, nationality, race, religion, marital status, disability, photo, or school prestige as a criterion. Location, language and work authorization are allowed only when the job description asks for them.
6. Write in plain English for a recruiter, not in corporate language. No em dashes and no en dashes anywhere. Use commas and full stops instead.

Return one JSON object with exactly these keys:
{"title": string, "seniority": string, "location": string, "workMode": string, "compRange": string,
 "summary": string, "idealProfile": string,
 "mustHaves": [{"label": string, "description": string, "weight": number, "evidenceHint": string}],
 "niceToHaves": [{"label": string, "description": string, "weight": number}],
 "disqualifiers": [string], "keywords": [string], "responsibilities": [string]}`;
function roleUserPrompt(jdText) {
  return `Here is the job description. Build the rubric.

<job_description>
${jdText}
</job_description>`;
}

// netlify/functions/_lib/scoring.mjs
function cleanText(value) {
  if (typeof value !== "string") return value;
  return value.replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+/g, " ").trim();
}

// netlify/functions/analyze-role.mjs
var config = { path: "/api/analyze-role" };
function scaleWeights(list) {
  const items = list.map((x) => ({ ...x, weight: Math.max(1, Math.round(Number(x.weight) || 1)) }));
  const total = items.reduce((a, x) => a + x.weight, 0) || 1;
  let running = 0;
  return items.map((x, i) => {
    const w = i === items.length - 1 ? 100 - running : Math.round(x.weight / total * 100);
    running += w;
    return { ...x, weight: Math.max(1, w) };
  });
}
function normalizeRole(data, jdText) {
  const must = (Array.isArray(data.mustHaves) ? data.mustHaves : []).filter((m) => m && (m.label || m.description)).slice(0, 8).map((m, i) => ({
    id: `r${i + 1}`,
    label: cleanText(String(m.label || `Requirement ${i + 1}`)).slice(0, 90),
    description: cleanText(String(m.description || "")).slice(0, 240),
    weight: Number(m.weight) || 10,
    evidenceHint: cleanText(String(m.evidenceHint || "")).slice(0, 200)
  }));
  const nice = (Array.isArray(data.niceToHaves) ? data.niceToHaves : []).filter((n) => n && n.label).slice(0, 4).map((n, i) => ({
    id: `n${i + 1}`,
    label: cleanText(String(n.label)).slice(0, 90),
    description: cleanText(String(n.description || "")).slice(0, 200),
    weight: Math.max(1, Number(n.weight) || 5)
  }));
  return {
    title: cleanText(String(data.title || "Untitled role")).slice(0, 90),
    seniority: cleanText(String(data.seniority || "")).slice(0, 60),
    location: cleanText(String(data.location || "")).slice(0, 80),
    workMode: cleanText(String(data.workMode || "")).slice(0, 40),
    compRange: cleanText(String(data.compRange || "")).slice(0, 60),
    summary: cleanText(String(data.summary || "")).slice(0, 600),
    idealProfile: cleanText(String(data.idealProfile || "")).slice(0, 600),
    mustHaves: scaleWeights(must),
    niceToHaves: nice,
    disqualifiers: (Array.isArray(data.disqualifiers) ? data.disqualifiers : []).map((d) => cleanText(String(d))).slice(0, 5),
    keywords: (Array.isArray(data.keywords) ? data.keywords : []).map((k) => cleanText(String(k))).slice(0, 12),
    responsibilities: (Array.isArray(data.responsibilities) ? data.responsibilities : []).map((r) => cleanText(String(r))).slice(0, 8),
    jdText
  };
}
var analyze_role_default = async (req) => {
  if (req.method !== "POST") return fail(405, "Use POST");
  const body = await readBody(req);
  const jdText = textGuard(body.jdText, 12e3);
  if (jdText.trim().length < 80) return fail(400, "Paste a fuller job description, at least a few lines.");
  try {
    const { data, meta } = await jsonCompletion({
      system: ROLE_SYSTEM,
      user: roleUserPrompt(jdText),
      maxTokens: 1600,
      temperature: 0.25
    });
    const role = normalizeRole(data, jdText);
    if (!role.mustHaves.length) return fail(502, "The model did not return requirements. Try again.");
    return json({ role, meta });
  } catch (err) {
    return fail(502, err.message || "Role analysis failed", { code: err.code, attempts: err.attempts });
  }
};
export {
  config,
  analyze_role_default as default
};
