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
function renderRubric(role) {
  const must = (role.mustHaves || []).map((m, i) => `r${i + 1} [weight ${m.weight}] ${m.label}: ${m.description || ""} Look for: ${m.evidenceHint || "any concrete evidence"}`).join("\n");
  const nice = (role.niceToHaves || []).map((n, i) => `n${i + 1} [weight ${n.weight || 0}] ${n.label}: ${n.description || ""}`).join("\n");
  const dq = (role.disqualifiers || []).map((d, i) => `d${i + 1} ${d}`).join("\n");
  return `ROLE: ${role.title}
Location: ${role.location || "not stated"} (${role.workMode || "not stated"})
Seniority: ${role.seniority || "not stated"}
What the role really is: ${role.summary || ""}

MUST HAVE REQUIREMENTS
${must}

NICE TO HAVE REQUIREMENTS
${nice || "none"}

DISQUALIFIERS
${dq || "none"}`;
}
var ASSESS_SYSTEM = `You are a senior recruiter at a marketing agency that serves mortgage professionals. You read one resume and judge it against a fixed rubric, the way a careful recruiter would before deciding who gets a first call.

Hard rules:
1. Evidence only. Every judgement about a requirement must quote the resume word for word. Quotes are 25 words or fewer. Copy the text exactly as written, including any typos.
2. If the resume does not address a requirement, set status to not_evidenced. Never infer a skill that is not written. Do not assume that a job title implies a skill.
3. Ignore protected attributes. Never mention or infer age, gender, nationality, race, religion, marital status, disability, or anything about a photo. Judge role fit only. Do not reward school prestige.
4. Judge what the person has done, not how well the resume is written. Bad formatting, typos and unusual layout are not reasons to reject anyone.
5. Be decisive. The recruiter wants a clear read: worth a first call, worth a maybe, or not for this role. Do not hedge in the headline or the summary.
6. The headline is one sentence, eighteen words or fewer, and says the single reason this person is or is not worth a first round.
7. Interview questions must probe the biggest gap or the biggest claim in this specific resume. No generic questions.
8. Plain English. No em dashes and no en dashes anywhere. Use commas and full stops instead.

Status values: strong (clear, recent, repeated evidence), meets (evidence is there and adequate), partial (some related evidence but thinner or older), missing (the resume shows they do not have it), not_evidenced (the resume is silent on it).

Return one JSON object with exactly these keys:
{"identity": {"name": string, "email": string, "phone": string, "location": string, "links": [string]},
 "profile": {"currentTitle": string, "currentCompany": string, "yearsExperience": number, "education": [string], "topSkills": [string]},
 "requirements": [{"requirementId": string, "status": string, "evidence": [{"quote": string}], "note": string}],
 "disqualifierHits": [string],
 "strengths": [{"point": string, "evidence": string}],
 "gaps": [{"point": string, "severity": string}],
 "risks": [{"label": string, "detail": string}],
 "headline": string,
 "summary": string,
 "interviewQuestions": [{"question": string, "why": string}],
 "nextStep": string}`;
function assessUserPrompt(role, resumeText, blind) {
  return `${renderRubric(role)}

${blind ? "The recruiter is screening blind. Do not use the name, email, phone or links anywhere in your reasoning, summary or headline. Refer to the person as the candidate.\n" : ""}
Read this resume and judge it against every requirement id above. Return every must have and every nice to have requirement id exactly once, using the ids r1, r2, n1 and so on.

<resume>
${resumeText}
</resume>`;
}

// netlify/functions/_lib/scoring.mjs
var STATUS_POINTS = { strong: 100, meets: 78, partial: 45, missing: 0, not_evidenced: 30 };
function norm(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}
function verifyQuote(quote, resumeNorm) {
  const q = norm(quote);
  if (!q || q.length < 8) return false;
  if (resumeNorm.includes(q)) return true;
  const words = q.split(" ");
  if (words.length < 4) return false;
  const shingles = [];
  for (let i = 0; i + 3 <= words.length; i++) shingles.push(words.slice(i, i + 3).join(" "));
  const hits = shingles.filter((s) => resumeNorm.includes(s)).length;
  return hits / shingles.length >= 0.6;
}
function cleanText(value) {
  if (typeof value !== "string") return value;
  return value.replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+/g, " ").trim();
}
function cleanDeep(value) {
  if (Array.isArray(value)) return value.map(cleanDeep);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = cleanDeep(v);
    return out;
  }
  if (typeof value === "string") return cleanText(value);
  return value;
}
function asStatus(value) {
  const s = String(value || "").toLowerCase().replace(/\s+/g, "_");
  if (s === "strong" || s === "meets" || s === "partial" || s === "missing" || s === "not_evidenced") return s;
  if (s === "no_evidence" || s === "unknown") return "not_evidenced";
  return "not_evidenced";
}
function scoreAssessment(role, raw, resumeText) {
  const data = cleanDeep(raw || {});
  const resumeNorm = norm(resumeText);
  const byId = /* @__PURE__ */ new Map();
  for (const r of Array.isArray(data.requirements) ? data.requirements : []) {
    if (r && r.requirementId) byId.set(String(r.requirementId).toLowerCase().trim(), r);
  }
  const mustHaves = (role.mustHaves || []).map((m, i) => {
    const id = `r${i + 1}`;
    const given = byId.get(id) || {};
    let status = asStatus(given.status);
    const evidence = (Array.isArray(given.evidence) ? given.evidence : []).map((e) => typeof e === "string" ? e : e?.quote).filter(Boolean).slice(0, 3).map((quote) => ({ quote: cleanText(quote), verified: verifyQuote(quote, resumeNorm) }));
    const verified = evidence.filter((e) => e.verified);
    let points = STATUS_POINTS[status];
    let unverified = false;
    if (status !== "not_evidenced" && status !== "missing" && evidence.length > 0 && verified.length === 0) {
      points = Math.min(points, 45);
      unverified = true;
    }
    return {
      requirementId: id,
      label: m.label,
      weight: Number(m.weight) || 0,
      status,
      points,
      note: cleanText(given.note || ""),
      evidence,
      unverified,
      evidenced: status !== "not_evidenced" && verified.length > 0
    };
  });
  const niceHaves = (role.niceToHaves || []).map((n, i) => {
    const id = `n${i + 1}`;
    const given = byId.get(id) || {};
    const status = asStatus(given.status);
    const evidence = (Array.isArray(given.evidence) ? given.evidence : []).map((e) => typeof e === "string" ? e : e?.quote).filter(Boolean).slice(0, 2).map((quote) => ({ quote: cleanText(quote), verified: verifyQuote(quote, resumeNorm) }));
    return { requirementId: id, label: n.label, weight: Number(n.weight) || 0, status, points: STATUS_POINTS[status], note: cleanText(given.note || ""), evidence };
  });
  const mustWeight = mustHaves.reduce((a, m) => a + (m.weight || 0), 0) || 1;
  const mustScore = mustHaves.reduce((a, m) => a + (m.weight || 0) * m.points, 0) / mustWeight;
  const niceWeight = niceHaves.reduce((a, n) => a + (n.weight || 0), 0);
  const niceScore = niceWeight ? niceHaves.reduce((a, n) => a + (n.weight || 0) * n.points, 0) / niceWeight : 50;
  let fitScore = Math.round(niceHaves.length ? mustScore * 0.85 + niceScore * 0.15 : mustScore);
  const coverage = mustHaves.reduce((a, m) => a + (m.evidenced ? m.weight || 0 : 0), 0) / mustWeight;
  const confidence = Math.max(5, Math.min(95, Math.round(coverage * 100)));
  const disqualifierHits = (Array.isArray(data.disqualifierHits) ? data.disqualifierHits : []).map((d) => cleanText(String(d))).filter(Boolean);
  if (disqualifierHits.length) fitScore = Math.min(fitScore, 42);
  let verdict = fitScore >= 80 ? "strong" : fitScore >= 64 ? "yes" : fitScore >= 46 ? "maybe" : "no";
  if (disqualifierHits.length && verdict === "yes") verdict = "maybe";
  if (confidence < 45 && (verdict === "strong" || verdict === "yes")) verdict = "maybe";
  const unverifiedCount = mustHaves.filter((m) => m.unverified).length;
  const strengths = (Array.isArray(data.strengths) ? data.strengths : []).slice(0, 5).map((s) => ({
    point: cleanText(typeof s === "string" ? s : s?.point || ""),
    evidence: cleanText(typeof s === "string" ? "" : s?.evidence || "")
  })).filter((s) => s.point);
  const gaps = (Array.isArray(data.gaps) ? data.gaps : []).slice(0, 5).map((g) => ({
    point: cleanText(typeof g === "string" ? g : g?.point || ""),
    severity: String(typeof g === "string" ? "medium" : g?.severity || "medium").toLowerCase()
  })).filter((g) => g.point);
  const risks = (Array.isArray(data.risks) ? data.risks : []).slice(0, 4).map((r) => ({
    label: cleanText(typeof r === "string" ? r : r?.label || ""),
    detail: cleanText(typeof r === "string" ? "" : r?.detail || "")
  })).filter((r) => r.label);
  const questions = (Array.isArray(data.interviewQuestions) ? data.interviewQuestions : []).slice(0, 5).map((q) => ({
    question: cleanText(typeof q === "string" ? q : q?.question || ""),
    why: cleanText(typeof q === "string" ? "" : q?.why || "")
  })).filter((q) => q.question);
  const identity = data.identity || {};
  const profile = data.profile || {};
  return {
    identity: {
      name: cleanText(identity.name || ""),
      email: cleanText(identity.email || ""),
      phone: cleanText(identity.phone || ""),
      location: cleanText(identity.location || ""),
      links: (Array.isArray(identity.links) ? identity.links : []).map((l) => cleanText(String(l))).filter(Boolean).slice(0, 3)
    },
    profile: {
      currentTitle: cleanText(profile.currentTitle || ""),
      currentCompany: cleanText(profile.currentCompany || ""),
      yearsExperience: Number(profile.yearsExperience) || 0,
      education: (Array.isArray(profile.education) ? profile.education : []).map((e) => cleanText(String(e))).slice(0, 3),
      topSkills: (Array.isArray(profile.topSkills) ? profile.topSkills : []).map((s) => cleanText(String(s))).slice(0, 8)
    },
    requirements: mustHaves,
    niceHaves,
    fitScore,
    confidence,
    verdict,
    headline: cleanText(data.headline || ""),
    summary: cleanText(data.summary || ""),
    strengths,
    gaps,
    risks,
    disqualifierHits,
    interviewQuestions: questions,
    nextStep: cleanText(data.nextStep || ""),
    evidence: {
      verified: mustHaves.reduce((a, m) => a + m.evidence.filter((e) => e.verified).length, 0),
      total: mustHaves.reduce((a, m) => a + m.evidence.length, 0),
      unverifiedRequirements: unverifiedCount
    }
  };
}

// node_modules/@netlify/blobs/dist/chunk-XR3MUBBK.js
var NF_ERROR = "x-nf-error";
var NF_REQUEST_ID = "x-nf-request-id";
var BlobsInternalError = class extends Error {
  constructor(res) {
    let details = res.headers.get(NF_ERROR) || `${res.status} status code`;
    if (res.headers.has(NF_REQUEST_ID)) {
      details += `, ID: ${res.headers.get(NF_REQUEST_ID)}`;
    }
    super(`Netlify Blobs has generated an internal error (${details})`);
    this.name = "BlobsInternalError";
  }
};
var collectIterator = async (iterator) => {
  const result = [];
  for await (const item of iterator) {
    result.push(item);
  }
  return result;
};
var base64Decode = (input) => {
  const { Buffer } = globalThis;
  if (Buffer) {
    return Buffer.from(input, "base64").toString();
  }
  return atob(input);
};
var base64Encode = (input) => {
  const { Buffer } = globalThis;
  if (Buffer) {
    return Buffer.from(input).toString("base64");
  }
  return btoa(input);
};
var getEnvironment = () => {
  const { Deno, Netlify, process: process2 } = globalThis;
  return Netlify?.env ?? Deno?.env ?? {
    delete: (key) => delete process2?.env[key],
    get: (key) => process2?.env[key],
    has: (key) => Boolean(process2?.env[key]),
    set: (key, value) => {
      if (process2?.env) {
        process2.env[key] = value;
      }
    },
    toObject: () => process2?.env ?? {}
  };
};
var getEnvironmentContext = () => {
  const context = globalThis.netlifyBlobsContext || getEnvironment().get("NETLIFY_BLOBS_CONTEXT");
  if (typeof context !== "string" || !context) {
    return {};
  }
  const data = base64Decode(context);
  try {
    return JSON.parse(data);
  } catch {
  }
  return {};
};
var MissingBlobsEnvironmentError = class extends Error {
  constructor(requiredProperties) {
    super(
      `The environment has not been configured to use Netlify Blobs. To use it manually, supply the following properties when creating a store: ${requiredProperties.join(
        ", "
      )}`
    );
    this.name = "MissingBlobsEnvironmentError";
  }
};
var BASE64_PREFIX = "b64;";
var METADATA_HEADER_INTERNAL = "x-amz-meta-user";
var METADATA_HEADER_EXTERNAL = "netlify-blobs-metadata";
var METADATA_MAX_SIZE = 2 * 1024;
var encodeMetadata = (metadata) => {
  if (!metadata) {
    return null;
  }
  const encodedObject = base64Encode(JSON.stringify(metadata));
  const payload = `b64;${encodedObject}`;
  if (METADATA_HEADER_EXTERNAL.length + payload.length > METADATA_MAX_SIZE) {
    throw new Error("Metadata object exceeds the maximum size");
  }
  return payload;
};
var decodeMetadata = (header) => {
  if (!header || !header.startsWith(BASE64_PREFIX)) {
    return {};
  }
  const encodedData = header.slice(BASE64_PREFIX.length);
  const decodedData = base64Decode(encodedData);
  const metadata = JSON.parse(decodedData);
  return metadata;
};
var getMetadataFromResponse = (response) => {
  if (!response.headers) {
    return {};
  }
  const value = response.headers.get(METADATA_HEADER_EXTERNAL) || response.headers.get(METADATA_HEADER_INTERNAL);
  try {
    return decodeMetadata(value);
  } catch {
    throw new Error(
      "An internal error occurred while trying to retrieve the metadata for an entry. Please try updating to the latest version of the Netlify Blobs client."
    );
  }
};
var BlobsConsistencyError = class extends Error {
  constructor() {
    super(
      `Netlify Blobs has failed to perform a read using strong consistency because the environment has not been configured with a 'uncachedEdgeURL' property`
    );
    this.name = "BlobsConsistencyError";
  }
};
var regions = {
  "us-east-1": true,
  "us-east-2": true,
  "eu-central-1": true,
  "ap-southeast-1": true,
  "ap-southeast-2": true
};
var isValidRegion = (input) => Object.keys(regions).includes(input);
var InvalidBlobsRegionError = class extends Error {
  constructor(region) {
    super(
      `${region} is not a supported Netlify Blobs region. Supported values are: ${Object.keys(regions).join(", ")}.`
    );
    this.name = "InvalidBlobsRegionError";
  }
};
var DEFAULT_RETRY_DELAY = getEnvironment().get("NODE_ENV") === "test" ? 1 : 5e3;
var MIN_RETRY_DELAY = 1e3;
var MAX_RETRY = 5;
var RATE_LIMIT_HEADER = "X-RateLimit-Reset";
var fetchAndRetry = async (fetch2, url, options, attemptsLeft = MAX_RETRY) => {
  try {
    const res = await fetch2(url, options);
    if (attemptsLeft > 0 && (res.status === 429 || res.status >= 500)) {
      const delay = getDelay(res.headers.get(RATE_LIMIT_HEADER));
      await sleep2(delay);
      return fetchAndRetry(fetch2, url, options, attemptsLeft - 1);
    }
    return res;
  } catch (error) {
    if (attemptsLeft === 0) {
      throw error;
    }
    const delay = getDelay();
    await sleep2(delay);
    return fetchAndRetry(fetch2, url, options, attemptsLeft - 1);
  }
};
var getDelay = (rateLimitReset) => {
  if (!rateLimitReset) {
    return DEFAULT_RETRY_DELAY;
  }
  return Math.max(Number(rateLimitReset) * 1e3 - Date.now(), MIN_RETRY_DELAY);
};
var sleep2 = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});
var SIGNED_URL_ACCEPT_HEADER = "application/json;type=signed-url";
var Client = class {
  constructor({ apiURL, consistency, edgeURL, fetch: fetch2, region, siteID, token, uncachedEdgeURL }) {
    this.apiURL = apiURL;
    this.consistency = consistency ?? "eventual";
    this.edgeURL = edgeURL;
    this.fetch = fetch2 ?? globalThis.fetch;
    this.region = region;
    this.siteID = siteID;
    this.token = token;
    this.uncachedEdgeURL = uncachedEdgeURL;
    if (!this.fetch) {
      throw new Error(
        "Netlify Blobs could not find a `fetch` client in the global scope. You can either update your runtime to a version that includes `fetch` (like Node.js 18.0.0 or above), or you can supply your own implementation using the `fetch` property."
      );
    }
  }
  async getFinalRequest({
    consistency: opConsistency,
    key,
    metadata,
    method,
    parameters = {},
    storeName
  }) {
    const encodedMetadata = encodeMetadata(metadata);
    const consistency = opConsistency ?? this.consistency;
    let urlPath = `/${this.siteID}`;
    if (storeName) {
      urlPath += `/${storeName}`;
    }
    if (key) {
      urlPath += `/${key}`;
    }
    if (this.edgeURL) {
      if (consistency === "strong" && !this.uncachedEdgeURL) {
        throw new BlobsConsistencyError();
      }
      const headers = {
        authorization: `Bearer ${this.token}`
      };
      if (encodedMetadata) {
        headers[METADATA_HEADER_INTERNAL] = encodedMetadata;
      }
      if (this.region) {
        urlPath = `/region:${this.region}${urlPath}`;
      }
      const url2 = new URL(urlPath, consistency === "strong" ? this.uncachedEdgeURL : this.edgeURL);
      for (const key2 in parameters) {
        url2.searchParams.set(key2, parameters[key2]);
      }
      return {
        headers,
        url: url2.toString()
      };
    }
    const apiHeaders = { authorization: `Bearer ${this.token}` };
    const url = new URL(`/api/v1/blobs${urlPath}`, this.apiURL ?? "https://api.netlify.com");
    for (const key2 in parameters) {
      url.searchParams.set(key2, parameters[key2]);
    }
    if (this.region) {
      url.searchParams.set("region", this.region);
    }
    if (storeName === void 0 || key === void 0) {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    if (encodedMetadata) {
      apiHeaders[METADATA_HEADER_EXTERNAL] = encodedMetadata;
    }
    if (method === "head" || method === "delete") {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    const res = await this.fetch(url.toString(), {
      headers: { ...apiHeaders, accept: SIGNED_URL_ACCEPT_HEADER },
      method
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
    const { url: signedURL } = await res.json();
    const userHeaders = encodedMetadata ? { [METADATA_HEADER_INTERNAL]: encodedMetadata } : void 0;
    return {
      headers: userHeaders,
      url: signedURL
    };
  }
  async makeRequest({
    body,
    consistency,
    headers: extraHeaders,
    key,
    metadata,
    method,
    parameters,
    storeName
  }) {
    const { headers: baseHeaders = {}, url } = await this.getFinalRequest({
      consistency,
      key,
      metadata,
      method,
      parameters,
      storeName
    });
    const headers = {
      ...baseHeaders,
      ...extraHeaders
    };
    if (method === "put") {
      headers["cache-control"] = "max-age=0, stale-while-revalidate=60";
    }
    const options = {
      body,
      headers,
      method
    };
    if (body instanceof ReadableStream) {
      options.duplex = "half";
    }
    return fetchAndRetry(this.fetch, url, options);
  }
};
var getClientOptions = (options, contextOverride) => {
  const context = contextOverride ?? getEnvironmentContext();
  const siteID = context.siteID ?? options.siteID;
  const token = context.token ?? options.token;
  if (!siteID || !token) {
    throw new MissingBlobsEnvironmentError(["siteID", "token"]);
  }
  if (options.region !== void 0 && !isValidRegion(options.region)) {
    throw new InvalidBlobsRegionError(options.region);
  }
  const clientOptions = {
    apiURL: context.apiURL ?? options.apiURL,
    consistency: options.consistency,
    edgeURL: context.edgeURL ?? options.edgeURL,
    fetch: options.fetch,
    region: options.region,
    siteID,
    token,
    uncachedEdgeURL: context.uncachedEdgeURL ?? options.uncachedEdgeURL
  };
  return clientOptions;
};

// node_modules/@netlify/blobs/dist/main.js
var DEPLOY_STORE_PREFIX = "deploy:";
var LEGACY_STORE_INTERNAL_PREFIX = "netlify-internal/legacy-namespace/";
var SITE_STORE_PREFIX = "site:";
var Store = class _Store {
  constructor(options) {
    this.client = options.client;
    if ("deployID" in options) {
      _Store.validateDeployID(options.deployID);
      let name = DEPLOY_STORE_PREFIX + options.deployID;
      if (options.name) {
        name += `:${options.name}`;
      }
      this.name = name;
    } else if (options.name.startsWith(LEGACY_STORE_INTERNAL_PREFIX)) {
      const storeName = options.name.slice(LEGACY_STORE_INTERNAL_PREFIX.length);
      _Store.validateStoreName(storeName);
      this.name = storeName;
    } else {
      _Store.validateStoreName(options.name);
      this.name = SITE_STORE_PREFIX + options.name;
    }
  }
  async delete(key) {
    const res = await this.client.makeRequest({ key, method: "delete", storeName: this.name });
    if (![200, 204, 404].includes(res.status)) {
      throw new BlobsInternalError(res);
    }
  }
  async get(key, options) {
    const { consistency, type } = options ?? {};
    const res = await this.client.makeRequest({ consistency, key, method: "get", storeName: this.name });
    if (res.status === 404) {
      return null;
    }
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
    if (type === void 0 || type === "text") {
      return res.text();
    }
    if (type === "arrayBuffer") {
      return res.arrayBuffer();
    }
    if (type === "blob") {
      return res.blob();
    }
    if (type === "json") {
      return res.json();
    }
    if (type === "stream") {
      return res.body;
    }
    throw new BlobsInternalError(res);
  }
  async getMetadata(key, { consistency } = {}) {
    const res = await this.client.makeRequest({ consistency, key, method: "head", storeName: this.name });
    if (res.status === 404) {
      return null;
    }
    if (res.status !== 200 && res.status !== 304) {
      throw new BlobsInternalError(res);
    }
    const etag = res?.headers.get("etag") ?? void 0;
    const metadata = getMetadataFromResponse(res);
    const result = {
      etag,
      metadata
    };
    return result;
  }
  async getWithMetadata(key, options) {
    const { consistency, etag: requestETag, type } = options ?? {};
    const headers = requestETag ? { "if-none-match": requestETag } : void 0;
    const res = await this.client.makeRequest({
      consistency,
      headers,
      key,
      method: "get",
      storeName: this.name
    });
    if (res.status === 404) {
      return null;
    }
    if (res.status !== 200 && res.status !== 304) {
      throw new BlobsInternalError(res);
    }
    const responseETag = res?.headers.get("etag") ?? void 0;
    const metadata = getMetadataFromResponse(res);
    const result = {
      etag: responseETag,
      metadata
    };
    if (res.status === 304 && requestETag) {
      return { data: null, ...result };
    }
    if (type === void 0 || type === "text") {
      return { data: await res.text(), ...result };
    }
    if (type === "arrayBuffer") {
      return { data: await res.arrayBuffer(), ...result };
    }
    if (type === "blob") {
      return { data: await res.blob(), ...result };
    }
    if (type === "json") {
      return { data: await res.json(), ...result };
    }
    if (type === "stream") {
      return { data: res.body, ...result };
    }
    throw new Error(`Invalid 'type' property: ${type}. Expected: arrayBuffer, blob, json, stream, or text.`);
  }
  list(options = {}) {
    const iterator = this.getListIterator(options);
    if (options.paginate) {
      return iterator;
    }
    return collectIterator(iterator).then(
      (items) => items.reduce(
        (acc, item) => ({
          blobs: [...acc.blobs, ...item.blobs],
          directories: [...acc.directories, ...item.directories]
        }),
        { blobs: [], directories: [] }
      )
    );
  }
  async set(key, data, { metadata } = {}) {
    _Store.validateKey(key);
    const res = await this.client.makeRequest({
      body: data,
      key,
      metadata,
      method: "put",
      storeName: this.name
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
  }
  async setJSON(key, data, { metadata } = {}) {
    _Store.validateKey(key);
    const payload = JSON.stringify(data);
    const headers = {
      "content-type": "application/json"
    };
    const res = await this.client.makeRequest({
      body: payload,
      headers,
      key,
      metadata,
      method: "put",
      storeName: this.name
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
  }
  static formatListResultBlob(result) {
    if (!result.key) {
      return null;
    }
    return {
      etag: result.etag,
      key: result.key
    };
  }
  static validateKey(key) {
    if (key === "") {
      throw new Error("Blob key must not be empty.");
    }
    if (key.startsWith("/") || key.startsWith("%2F")) {
      throw new Error("Blob key must not start with forward slash (/).");
    }
    if (new TextEncoder().encode(key).length > 600) {
      throw new Error(
        "Blob key must be a sequence of Unicode characters whose UTF-8 encoding is at most 600 bytes long."
      );
    }
  }
  static validateDeployID(deployID) {
    if (!/^\w{1,24}$/.test(deployID)) {
      throw new Error(`'${deployID}' is not a valid Netlify deploy ID.`);
    }
  }
  static validateStoreName(name) {
    if (name.includes("/") || name.includes("%2F")) {
      throw new Error("Store name must not contain forward slashes (/).");
    }
    if (new TextEncoder().encode(name).length > 64) {
      throw new Error(
        "Store name must be a sequence of Unicode characters whose UTF-8 encoding is at most 64 bytes long."
      );
    }
  }
  getListIterator(options) {
    const { client, name: storeName } = this;
    const parameters = {};
    if (options?.prefix) {
      parameters.prefix = options.prefix;
    }
    if (options?.directories) {
      parameters.directories = "true";
    }
    return {
      [Symbol.asyncIterator]() {
        let currentCursor = null;
        let done = false;
        return {
          async next() {
            if (done) {
              return { done: true, value: void 0 };
            }
            const nextParameters = { ...parameters };
            if (currentCursor !== null) {
              nextParameters.cursor = currentCursor;
            }
            const res = await client.makeRequest({
              method: "get",
              parameters: nextParameters,
              storeName
            });
            let blobs = [];
            let directories = [];
            if (![200, 204, 404].includes(res.status)) {
              throw new BlobsInternalError(res);
            }
            if (res.status === 404) {
              done = true;
            } else {
              const page = await res.json();
              if (page.next_cursor) {
                currentCursor = page.next_cursor;
              } else {
                done = true;
              }
              blobs = (page.blobs ?? []).map(_Store.formatListResultBlob).filter(Boolean);
              directories = page.directories ?? [];
            }
            return {
              done: false,
              value: {
                blobs,
                directories
              }
            };
          }
        };
      }
    };
  }
};
var getStore = (input) => {
  if (typeof input === "string") {
    const clientOptions = getClientOptions({});
    const client = new Client(clientOptions);
    return new Store({ client, name: input });
  }
  if (typeof input?.name === "string" && typeof input?.siteID === "string" && typeof input?.token === "string") {
    const { name, siteID, token } = input;
    const clientOptions = getClientOptions(input, { siteID, token });
    if (!name || !siteID || !token) {
      throw new MissingBlobsEnvironmentError(["name", "siteID", "token"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, name });
  }
  if (typeof input?.name === "string") {
    const { name } = input;
    const clientOptions = getClientOptions(input);
    if (!name) {
      throw new MissingBlobsEnvironmentError(["name"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, name });
  }
  if (typeof input?.deployID === "string") {
    const clientOptions = getClientOptions(input);
    const { deployID } = input;
    if (!deployID) {
      throw new MissingBlobsEnvironmentError(["deployID"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, deployID });
  }
  throw new Error(
    "The `getStore` method requires the name of the store as a string or as the `name` property of an options object"
  );
};

// netlify/functions/_lib/store.mjs
function store() {
  return getStore({ name: "first-round", consistency: "strong" });
}
async function getRole(id) {
  if (!id) return null;
  return await store().get(`roles/${id}.json`, { type: "json" }).catch(() => null);
}
async function putCandidate(roleId, candidate) {
  await store().setJSON(`candidates/${roleId}/${candidate.id}.json`, candidate);
  return candidate;
}

// netlify/functions/assess-candidate.mjs
var config = { path: "/api/assess-candidate" };
function newId() {
  return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
var assess_candidate_default = async (req) => {
  if (req.method !== "POST") return fail(405, "Use POST");
  const body = await readBody(req);
  const roleId = String(body.roleId || "");
  const fileName = String(body.fileName || "resume.pdf").slice(0, 120);
  const resumeText = textGuard(body.resumeText, 16e3);
  const blind = Boolean(body.blind);
  if (!roleId) return fail(400, "roleId is required");
  if (resumeText.trim().length < 200) return fail(400, `${fileName} has too little text to read.`);
  const role = await getRole(roleId);
  if (!role) return fail(404, "Role not found");
  try {
    const { data, meta } = await jsonCompletion({
      system: ASSESS_SYSTEM,
      user: assessUserPrompt(role, resumeText, blind),
      maxTokens: 1800,
      temperature: 0.15
    });
    const scored = scoreAssessment(role, data, resumeText);
    const candidate = {
      id: newId(),
      roleId,
      fileName,
      blind,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      resumeChars: resumeText.length,
      resumePreview: resumeText.slice(0, 1500),
      meta,
      ...scored
    };
    await putCandidate(roleId, candidate);
    return json({ candidate });
  } catch (err) {
    return fail(502, err.message || "Screening failed", { code: err.code, attempts: err.attempts, fileName });
  }
};
export {
  config,
  assess_candidate_default as default
};
