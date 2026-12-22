/**
 * Ahadu Tools API — a tiny Cloudflare Worker that powers Share Snippet.
 *
 * Routes
 *   GET  /api/health           service check (used by the site footer)
 *   GET  /api/stats            snippet counters (used by Share Snippet)
 *   POST /api/snippets         create a snippet, store it in Workers KV with a TTL
 *   GET  /api/snippets/:id     fetch a stored snippet
 *   GET  /                     tiny API index
 *
 * Storage: one KV namespace (binding SNIPPETS).
 *   snippet:<id>  -> JSON snippet, expires automatically via expirationTtl
 *   stats:created -> approximate counter of created snippets
 *   rl:<ip>:<hr>  -> hourly write counter for basic rate limiting
 */

export interface Env {
  SNIPPETS: KVNamespace;
  ALLOWED_ORIGINS?: string;
  RATE_LIMIT_PER_HOUR?: string;
  SUGGESTION_RATE_LIMIT_PER_HOUR?: string;
}

interface Snippet {
  id: string;
  title: string;
  language: string;
  content: string;
  createdAt: string;
  expiresAt: string;
}

interface Suggestion {
  id: string;
  idea: string;
  name: string;
  createdAt: string;
  expiresAt: string;
}

const VERSION = '1.0.1';
const MAX_CONTENT_CHARS = 100_000;
const MAX_TITLE_CHARS = 100;
const MAX_BODY_BYTES = 400_000;
const MAX_IDEA_CHARS = 600;
const MIN_IDEA_CHARS = 5;
const MAX_NAME_CHARS = 60;
const SUGGESTION_TTL_DAYS = 180;
const ALLOWED_EXPIRY_DAYS = new Set([7, 30, 90]);
const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const ID_LENGTH = 8;

const LANGUAGE_BY_LOWER = new Map(
  [
    'Plain text',
    'JavaScript',
    'TypeScript',
    'JSON',
    'HTML',
    'CSS',
    'Python',
    'Bash',
    'SQL',
    'Markdown',
    'Rust',
    'Go',
    'YAML',
    'C',
    'C++',
    'Java',
    'PHP',
    'Ruby',
    'Swift',
    'Kotlin',
    'Shell',
  ].map((language) => [language.toLowerCase(), language]),
);

class HttpError extends Error {
  status: number;
  headers?: Record<string, string>;

  constructor(status: number, message: string, headers?: Record<string, string>) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

function parseOriginRules(env: Env): string[] {
  return (env.ALLOWED_ORIGINS ?? '*')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

function isOriginAllowed(origin: string | null, env: Env): boolean {
  if (!origin) return true; // Non-browser clients (curl, tests) carry no Origin header.
  const rules = parseOriginRules(env);
  return rules.some((rule) => {
    if (rule === '*') return true;
    if (rule === origin) return true;
    if (rule.startsWith('https://*.') && origin.startsWith('https://') && origin.endsWith(rule.slice('https://*'.length))) {
      return true;
    }
    return false;
  });
}

function baseCorsHeaders(origin: string | null, env: Env): Headers {
  const headers = new Headers();
  headers.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  headers.set('Access-Control-Max-Age', '86400');
  headers.set('Vary', 'Origin');
  const rules = parseOriginRules(env);
  if (rules.includes('*')) headers.set('Access-Control-Allow-Origin', '*');
  else if (origin && isOriginAllowed(origin, env)) headers.set('Access-Control-Allow-Origin', origin);
  return headers;
}

function jsonResponse(data: unknown, status: number, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Ahadu-Api-Version', VERSION);
  return new Response(JSON.stringify(data), { status, headers });
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateId(): string {
  const bytes = new Uint8Array(ID_LENGTH);
  const limit = Math.floor(256 / ID_ALPHABET.length) * ID_ALPHABET.length;
  let out = '';
  while (out.length < ID_LENGTH) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < limit && out.length < ID_LENGTH) out += ID_ALPHABET[byte % ID_ALPHABET.length];
    }
  }
  return out;
}

function cleanTitle(value: unknown): string {
  if (typeof value !== 'string') return 'Untitled snippet';
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Untitled snippet';
  return Array.from(cleaned).slice(0, MAX_TITLE_CHARS).join('').trim();
}

function parseLanguage(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'Plain text';
  const match = LANGUAGE_BY_LOWER.get(value.trim().toLowerCase());
  if (!match) {
    throw new HttpError(400, 'That language isn’t supported. Pick one from the list.');
  }
  return match;
}

function parseExpiry(value: unknown): number {
  if (value === undefined || value === null) return 30;
  if (typeof value !== 'number' || !Number.isInteger(value) || !ALLOWED_EXPIRY_DAYS.has(value)) {
    throw new HttpError(400, 'Expiry must be 7, 30, or 90 days.');
  }
  return value;
}

function validateSnippetInput(payload: unknown): { title: string; language: string; content: string; expiresIn: number } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HttpError(400, 'Send a JSON object with the snippet fields.');
  }
  const body = payload as Record<string, unknown>;
  if (typeof body.content !== 'string') {
    throw new HttpError(400, 'Add some text or code to share.');
  }
  const content = body.content.replace(/\u0000/g, '');
  if (!content.trim()) {
    throw new HttpError(400, 'Add some text or code to share.');
  }
  if (content.length > MAX_CONTENT_CHARS) {
    throw new HttpError(413, `That snippet is too long. Keep it under ${MAX_CONTENT_CHARS.toLocaleString('en-US')} characters.`);
  }
  return {
    title: cleanTitle(body.title),
    language: parseLanguage(body.language),
    content,
    expiresIn: parseExpiry(body.expiresIn),
  };
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentType = (request.headers.get('Content-Type') ?? '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new HttpError(415, 'Send the snippet as JSON with Content-Type: application/json.');
  }
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new HttpError(413, 'That request is too large.');
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    throw new HttpError(413, 'That request is too large.');
  }
  if (!raw.trim()) throw new HttpError(400, 'The request body is empty.');
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpError(400, 'The request body isn’t valid JSON.');
  }
}

function parsePositiveLimit(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function validateSuggestionInput(payload: unknown): { idea: string; name: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new HttpError(400, 'Send a JSON object with your suggestion.');
  }
  const body = payload as Record<string, unknown>;
  if (typeof body.idea !== 'string') {
    throw new HttpError(400, 'Tell us what tool you’d like to see added.');
  }
  const idea = body.idea
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const ideaLength = Array.from(idea).length;
  if (ideaLength < MIN_IDEA_CHARS) {
    throw new HttpError(400, 'Add a little more detail — at least 5 characters.');
  }
  if (ideaLength > MAX_IDEA_CHARS) {
    throw new HttpError(413, `Keep suggestions under ${MAX_IDEA_CHARS} characters.`);
  }
  const name =
    typeof body.name === 'string'
      ? Array.from(
          body.name
            .replace(/[\u0000-\u001f\u007f]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        )
          .slice(0, MAX_NAME_CHARS)
          .join('')
          .trim()
      : '';
  return { idea, name };
}

async function enforceRateLimit(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  bucket: 'snippet' | 'suggest',
  limit: number,
  message: string,
): Promise<void> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const hour = Math.floor(Date.now() / 3_600_000);
  const key = `rl:${bucket}:${ip}:${hour}`;
  const current = Number.parseInt((await env.SNIPPETS.get(key)) ?? '0', 10) || 0;
  if (current >= limit) {
    const nextHour = (hour + 1) * 3_600_000;
    const retryAfter = Math.max(1, Math.ceil((nextHour - Date.now()) / 1000));
    throw new HttpError(429, message, {
      'Retry-After': String(retryAfter),
    });
  }
  ctx.waitUntil(
    env.SNIPPETS.put(key, String(current + 1), { expirationTtl: 7200 }).catch(() => undefined),
  );
}

async function countKeys(env: Env, prefix: string): Promise<number> {
  let count = 0;
  let cursor: string | undefined;
  for (let page = 0; page < 8; page += 1) {
    const list = await env.SNIPPETS.list({ prefix, cursor, limit: 1000 });
    count += list.keys.length;
    if (list.list_complete) break;
    cursor = list.cursor;
    if (!cursor) break;
  }
  return count;
}

async function computeStats(
  env: Env,
): Promise<{ snippetsCreated: number; activeSnippets: number; suggestionsCreated: number; suggestionsInBox: number }> {
  const createdRaw = await env.SNIPPETS.get('stats:created');
  const suggestionsRaw = await env.SNIPPETS.get('stats:suggestions');
  const snippetsCreated = Math.max(0, Number.parseInt(createdRaw ?? '0', 10) || 0);
  const suggestionsCreated = Math.max(0, Number.parseInt(suggestionsRaw ?? '0', 10) || 0);
  const activeSnippets = await countKeys(env, 'snippet:');
  const suggestionsInBox = await countKeys(env, 'suggestion:');
  return { snippetsCreated, activeSnippets, suggestionsCreated, suggestionsInBox };
}

async function allocateId(env: Env, prefix: string): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = generateId();
    const existing = await env.SNIPPETS.get(`${prefix}${candidate}`);
    if (!existing) return candidate;
  }
  throw new HttpError(503, 'Couldn’t allocate a link right now. Please try again.');
}

async function handleCreate(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const limit = parsePositiveLimit(env.RATE_LIMIT_PER_HOUR, 40);
  await enforceRateLimit(
    request,
    env,
    ctx,
    'snippet',
    limit,
    'You’ve created a lot of snippets this hour. Take a short break, then try again.',
  );
  const payload = await readJsonBody(request);
  const input = validateSnippetInput(payload);
  const id = await allocateId(env, 'snippet:');

  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + input.expiresIn * 86_400_000);
  const snippet: Snippet = {
    id,
    title: input.title,
    language: input.language,
    content: input.content,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  await env.SNIPPETS.put(`snippet:${id}`, JSON.stringify(snippet), {
    expirationTtl: input.expiresIn * 86_400,
    metadata: { language: snippet.language, expiresAt: snippet.expiresAt },
  });

  ctx.waitUntil(
    (async () => {
      try {
        const current = Number.parseInt((await env.SNIPPETS.get('stats:created')) ?? '0', 10) || 0;
        await env.SNIPPETS.put('stats:created', String(current + 1));
      } catch {
        // Counters are best-effort; never fail a created snippet over stats.
      }
    })(),
  );

  return jsonResponse(
    { ok: true, id, path: `/s/${id}`, expiresAt: snippet.expiresAt },
    201,
  );
}

async function handleCreateSuggestion(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const limit = parsePositiveLimit(env.SUGGESTION_RATE_LIMIT_PER_HOUR, 10);
  await enforceRateLimit(
    request,
    env,
    ctx,
    'suggest',
    limit,
    'You’ve sent several ideas this hour. Thanks — give it a little time before sending more.',
  );
  const payload = await readJsonBody(request);
  const input = validateSuggestionInput(payload);
  const id = await allocateId(env, 'suggestion:');
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SUGGESTION_TTL_DAYS * 86_400_000);
  const suggestion: Suggestion = {
    id,
    idea: input.idea,
    name: input.name,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };
  await env.SNIPPETS.put(`suggestion:${id}`, JSON.stringify(suggestion), {
    expirationTtl: SUGGESTION_TTL_DAYS * 86_400,
    metadata: { createdAt: suggestion.createdAt, name: input.name },
  });
  ctx.waitUntil(
    (async () => {
      try {
        const current = Number.parseInt((await env.SNIPPETS.get('stats:suggestions')) ?? '0', 10) || 0;
        await env.SNIPPETS.put('stats:suggestions', String(current + 1));
      } catch {
        // Counters are best-effort; never fail a suggestion over stats.
      }
    })(),
  );
  return jsonResponse({ ok: true, id, createdAt: suggestion.createdAt }, 201);
}

async function handleGetSnippet(id: string, env: Env): Promise<Response> {
  if (!/^[a-z0-9]{4,16}$/.test(id)) {
    throw new HttpError(404, 'That snippet could not be found. It may have expired or the link may be mistyped.');
  }
  const snippet = await env.SNIPPETS.get<Snippet>(`snippet:${id}`, 'json');
  if (!snippet || typeof snippet !== 'object' || typeof snippet.content !== 'string') {
    throw new HttpError(404, 'That snippet could not be found. It may have expired or the link may be mistyped.');
  }
  return jsonResponse({ ok: true, snippet }, 200);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (!isOriginAllowed(origin, env)) {
      return jsonResponse({ ok: false, error: 'This origin isn’t allowed to use the Ahadu Tools API.' }, 403);
    }

    const headers = baseCorsHeaders(origin, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    try {
      if (path === '/' && request.method === 'GET') {
        return jsonResponse(
          {
            ok: true,
            service: 'ahadu-tools-api',
            version: VERSION,
            endpoints: [
              'GET /api/health',
              'GET /api/stats',
              'POST /api/snippets',
              'GET /api/snippets/:id',
              'POST /api/suggestions',
            ],
          },
          200,
          headers,
        );
      }

      if (path === '/api/health' && request.method === 'GET') {
        return jsonResponse(
          { ok: true, service: 'ahadu-tools-api', version: VERSION, storage: 'Workers KV', time: nowIso() },
          200,
          headers,
        );
      }

      if (path === '/api/stats' && request.method === 'GET') {
        const stats = await computeStats(env);
        return jsonResponse({ ok: true, ...stats }, 200, headers);
      }

      if (path === '/api/snippets' && request.method === 'POST') {
        const response = await handleCreate(request, env, ctx);
        headers.forEach((value, key) => response.headers.set(key, value));
        return response;
      }

      if (path === '/api/suggestions' && request.method === 'POST') {
        const response = await handleCreateSuggestion(request, env, ctx);
        headers.forEach((value, key) => response.headers.set(key, value));
        return response;
      }

      const snippetMatch = /^\/api\/snippets\/([^/]+)$/.exec(path);
      if (snippetMatch && request.method === 'GET') {
        const response = await handleGetSnippet(snippetMatch[1].toLowerCase(), env);
        headers.forEach((value, key) => response.headers.set(key, value));
        return response;
      }

      if (['/api/health', '/api/stats', '/api/snippets', '/api/suggestions'].includes(path) || snippetMatch) {
        return jsonResponse({ ok: false, error: 'Method not allowed for this endpoint.' }, 405, headers);
      }

      return jsonResponse({ ok: false, error: 'Not found. Try GET /api/health.' }, 404, headers);
    } catch (error) {
      if (error instanceof HttpError) {
        if (error.headers) {
          for (const [key, value] of Object.entries(error.headers)) headers.set(key, value);
        }
        return jsonResponse({ ok: false, error: error.message }, error.status, headers);
      }
      return jsonResponse({ ok: false, error: 'Something went wrong in the sharing service.' }, 500, headers);
    }
  },
} satisfies ExportedHandler<Env>;
