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
var CHANNELS = [
  { id: "linkedin", name: "LinkedIn Jobs", audience: "Professionals, marketers, senior individual contributors", cost: "Free post, paid boost from about 10 USD a day", speed: "Days", note: "Best single board for marketing and senior hires. The paid boost reaches people who are not job hunting." },
  { id: "indeed", name: "Indeed", audience: "Widest general candidate pool", cost: "Free organic post, sponsored from about 5 USD a day", speed: "Hours to days", note: "Highest application volume. Budget for screening time, not for reach." },
  { id: "ziprecruiter", name: "ZipRecruiter", audience: "United States and Canada, strong for sales and marketing", cost: "Free trial, then paid plans", speed: "Days", note: "Good distribution into small agency and mortgage sales talent." },
  { id: "glassdoor", name: "Glassdoor", audience: "Candidates who check employer reviews before applying", cost: "Free with an employer profile", speed: "Weeks", note: "Worth posting where the employer brand is strong. Reviews do the selling." },
  { id: "wellfound", name: "Wellfound", audience: "Startup operators and product minded generalists", cost: "Free to post", speed: "Days", note: "Use for AI and product roles, not for mortgage marketing specialists." },
  { id: "naukri", name: "Naukri", audience: "India, all levels, very high volume", cost: "Paid plans, free limited post", speed: "Hours", note: "The default for India based roles. Expect several hundred applications in a week." },
  { id: "instahyre", name: "Instahyre", audience: "India, screened tech and product talent", cost: "Paid", speed: "Days", note: "Lower volume, better signal than open boards for engineering roles." },
  { id: "apna", name: "Apna", audience: "India, entry level and operations", cost: "Free and paid tiers", speed: "Hours", note: "Useful for junior and operations roles, noisy for specialist work." },
  { id: "cutshort", name: "Cutshort", audience: "India, product and marketing", cost: "Paid plans", speed: "Days", note: "Reasonable for marketing roles in Indian metros." },
  { id: "jobbank", name: "Job Bank (Government of Canada)", audience: "Canada wide, free", cost: "Free", speed: "Days", note: "Free federal board. Good for compliance minded employers and for roles that need local candidates." },
  { id: "mpc", name: "Mortgage Professionals Canada careers board", audience: "Mortgage brokers, agents and industry marketers", cost: "Free for members, small fee otherwise", speed: "Weeks", note: "The most targeted audience for mortgage industry roles. Small reach, very high relevance." },
  { id: "cmba", name: "Canadian Mortgage Brokers Association and provincial chapters", audience: "Brokers and agency owners", cost: "Membership dependent", speed: "Weeks", note: "Post through the association newsletter or member group when the role needs mortgage domain knowledge." },
  { id: "nmpa", name: "NMPA and US mortgage associations", audience: "United States mortgage originators and industry staff", cost: "Membership dependent", speed: "Weeks", note: "For United States roles that need loan origination or mortgage marketing experience." },
  { id: "facebook-groups", name: "Mortgage broker and loan officer groups on Facebook", audience: "Working brokers and loan officers, mostly Canada and the United States", cost: "Free", speed: "Days", note: "Where mortgage professionals actually talk. Post as a person, not as an ad, and answer questions." },
  { id: "reddit", name: "Reddit communities for mortgage and marketing professionals", audience: "Practitioners who dislike recruiter spam", cost: "Free", speed: "Days", note: "Only works with a genuine post that offers something. Skip if the team cannot answer replies." },
  { id: "superpath", name: "Superpath and marketing communities", audience: "Content and growth marketers", cost: "Free or small fee", speed: "Weeks", note: "Good for content and lifecycle marketing roles. Small but well matched pool." },
  { id: "referral", name: "Team referral and warm network", audience: "People already trusted by the team", cost: "Free", speed: "Days", note: "For a five to twenty person agency this usually beats every paid board. Ask the team first, before posting." }
];
function renderChannels() {
  return CHANNELS.map((c) => `- ${c.id} | ${c.name} | audience: ${c.audience} | cost: ${c.cost} | speed: ${c.speed} | note: ${c.note}`).join("\n");
}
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
var POSTING_SYSTEM = `You are the hiring marketing lead at SuperKreatives, a marketing agency that helps mortgage professionals build an online presence. You write job posts that the right person actually answers.

Rules:
1. Plain English. No corporate filler, no rockstar, no ninja, no family, no fast paced environment.
2. Say what the person will do in the first ninety days, and what good looks like after a year.
3. If the role has a salary range, state it. If it does not, say that pay depends on experience and invite a conversation.
4. Be specific about the mortgage context when the role touches it.
5. No em dashes and no en dashes anywhere. Use commas and full stops instead. Avoid hyphens in compound words where a plain alternative exists.
6. The main description is 250 to 400 words.
7. Recommend five channels only, chosen from the catalogue you are given, and say why each one fits this specific role. Order them by what the team should do first.

Return one JSON object with exactly these keys:
{"title": string, "hook": string, "aboutRole": string, "responsibilities": [string], "mustHaves": [string], "niceToHaves": [string],
 "compensation": string, "location": string, "howToApply": string, "screeningQuestions": [string], "keywords": [string],
 "social": {"linkedin": string, "instagram": string},
 "channels": [{"id": string, "why": string, "firstMove": string}]}`;
function postingUserPrompt(role) {
  return `${renderRubric(role)}

Channel catalogue. Use the ids exactly as written:
${renderChannels()}

Write the job post and pick five channels for this role.`;
}

// netlify/functions/_lib/scoring.mjs
function cleanText(value) {
  if (typeof value !== "string") return value;
  return value.replace(/\s*[\u2014\u2013]\s*/g, ", ").replace(/\s+/g, " ").trim();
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
async function putRole(role) {
  const s = store();
  await s.setJSON(`roles/${role.id}.json`, role);
  const index = await s.get("index/roles.json", { type: "json" }).catch(() => null);
  const ids = new Set(Array.isArray(index) ? index : []);
  ids.add(role.id);
  await s.setJSON("index/roles.json", [...ids]);
  return role;
}
async function getRole(id) {
  if (!id) return null;
  return await store().get(`roles/${id}.json`, { type: "json" }).catch(() => null);
}

// netlify/functions/generate-posting.mjs
var config = { path: "/api/generate-posting" };
var byId = new Map(CHANNELS.map((c) => [c.id, c]));
function list(value, max, len = 240) {
  return (Array.isArray(value) ? value : []).map((v) => cleanText(String(v)).slice(0, len)).filter(Boolean).slice(0, max);
}
var generate_posting_default = async (req) => {
  if (req.method !== "POST") return fail(405, "Use POST");
  const body = await readBody(req);
  const role = await getRole(String(body.roleId || ""));
  if (!role) return fail(404, "Role not found");
  try {
    const { data, meta } = await jsonCompletion({
      system: POSTING_SYSTEM,
      user: postingUserPrompt(role),
      maxTokens: 1700,
      temperature: 0.5
    });
    const channels = (Array.isArray(data.channels) ? data.channels : []).map((c) => {
      const known = byId.get(String(c?.id || "").toLowerCase());
      if (!known) return null;
      return {
        id: known.id,
        name: known.name,
        audience: known.audience,
        cost: known.cost,
        speed: known.speed,
        why: cleanText(String(c.why || known.note)).slice(0, 320),
        firstMove: cleanText(String(c.firstMove || "")).slice(0, 220)
      };
    }).filter(Boolean).slice(0, 5);
    const posting = {
      title: cleanText(String(data.title || role.title)).slice(0, 100),
      hook: cleanText(String(data.hook || "")).slice(0, 240),
      aboutRole: cleanText(String(data.aboutRole || "")).slice(0, 900),
      responsibilities: list(data.responsibilities, 7),
      mustHaves: list(data.mustHaves, 7),
      niceToHaves: list(data.niceToHaves, 5),
      compensation: cleanText(String(data.compensation || role.compRange || "")).slice(0, 160),
      location: cleanText(String(data.location || role.location || "")).slice(0, 120),
      howToApply: cleanText(String(data.howToApply || "")).slice(0, 300),
      screeningQuestions: list(data.screeningQuestions, 5),
      keywords: list(data.keywords, 10, 40),
      social: {
        linkedin: cleanText(String(data.social?.linkedin || "")).slice(0, 900),
        instagram: cleanText(String(data.social?.instagram || "")).slice(0, 900)
      },
      channels,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      meta
    };
    const saved = await putRole({ ...role, posting });
    return json({ posting, role: saved });
  } catch (err) {
    return fail(502, err.message || "Posting generation failed", { code: err.code, attempts: err.attempts });
  }
};
export {
  config,
  generate_posting_default as default
};
