import { describe, expect, it } from 'vitest';
import worker from '../backend/src/index';
import type { Env } from '../backend/src/index';

class MemoryKV {
  private readonly store = new Map<string, { value: string; expiresAt: number | null }>();

  async get(key: string, type?: string): Promise<unknown> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt != null && entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return type === 'json' ? JSON.parse(entry.value) : entry.value;
  }

  async put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void> {
    this.store.set(key, {
      value,
      expiresAt: options?.expirationTtl ? Date.now() + options.expirationTtl * 1000 : null,
    });
  }

  async list(options: { prefix?: string; cursor?: string; limit?: number } = {}): Promise<{
    keys: Array<{ name: string }>;
    list_complete: boolean;
    cursor?: string;
  }> {
    const prefix = options.prefix ?? '';
    const names = Array.from(this.store.keys())
      .filter((name) => name.startsWith(prefix))
      .sort();
    const limit = options.limit ?? 1000;
    const offset = Number(options.cursor ?? '0');
    const page = names.slice(offset, offset + limit);
    const next = offset + limit;
    return next < names.length
      ? { keys: page.map((name) => ({ name })), list_complete: false, cursor: String(next) }
      : { keys: page.map((name) => ({ name })), list_complete: true };
  }
}

const ctx = {
  waitUntil(promise: Promise<unknown>) {
    void promise;
  },
  passThroughOnException() {
    void 0;
  },
} as unknown as ExecutionContext;

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    SNIPPETS: new MemoryKV() as unknown as KVNamespace,
    ALLOWED_ORIGINS: 'https://ahadutools.pages.dev,https://*.ahadutools.pages.dev,http://localhost:5173',
    RATE_LIMIT_PER_HOUR: '40',
    ...overrides,
  };
}

function postSnippet(env: Env, body: unknown, origin = 'https://ahadutools.pages.dev'): Promise<Response> {
  return worker.fetch(
    new Request('https://api.example.workers.dev/api/snippets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin, 'CF-Connecting-IP': '203.0.113.7' },
      body: JSON.stringify(body),
    }),
    env,
    ctx,
  );
}

async function flushWaits(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Ahadu Tools API worker', () => {
  it('reports health', async () => {
    const env = makeEnv();
    const response = await worker.fetch(new Request('https://api.example.workers.dev/api/health'), env, ctx);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; service: string; storage: string };
    expect(body.ok).toBe(true);
    expect(body.service).toBe('ahadu-tools-api');
    expect(body.storage).toBe('Workers KV');
  });

  it('creates, fetches, and counts a snippet', async () => {
    const env = makeEnv();
    const created = await postSnippet(env, {
      title: 'Deploy notes',
      language: 'Markdown',
      content: 'hello from the worker test',
      expiresIn: 30,
    });
    expect(created.status).toBe(201);
    expect(created.headers.get('Access-Control-Allow-Origin')).toBe('https://ahadutools.pages.dev');
    const createdBody = (await created.json()) as { ok: boolean; id: string; path: string; expiresAt: string };
    expect(createdBody.ok).toBe(true);
    expect(createdBody.id).toMatch(/^[a-z0-9]{8}$/);
    expect(createdBody.path).toBe(`/s/${createdBody.id}`);
    expect(new Date(createdBody.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);

    const fetched = await worker.fetch(
      new Request(`https://api.example.workers.dev/api/snippets/${createdBody.id}`),
      env,
      ctx,
    );
    expect(fetched.status).toBe(200);
    const fetchedBody = (await fetched.json()) as {
      ok: boolean;
      snippet: { id: string; title: string; language: string; content: string };
    };
    expect(fetchedBody.ok).toBe(true);
    expect(fetchedBody.snippet).toMatchObject({
      id: createdBody.id,
      title: 'Deploy notes',
      language: 'Markdown',
      content: 'hello from the worker test',
    });

    await flushWaits();
    const stats = await worker.fetch(new Request('https://api.example.workers.dev/api/stats'), env, ctx);
    const statsBody = (await stats.json()) as { snippetsCreated: number; activeSnippets: number };
    expect(statsBody.snippetsCreated).toBe(1);
    expect(statsBody.activeSnippets).toBe(1);
  });

  it('returns 404 for missing or malformed snippet ids', async () => {
    const env = makeEnv();
    for (const path of ['/api/snippets/abcdefgh', '/api/snippets/NOT-VALID!']) {
      const response = await worker.fetch(new Request(`https://api.example.workers.dev${path}`), env, ctx);
      expect(response.status).toBe(404);
      const body = (await response.json()) as { ok: boolean; error: string };
      expect(body.ok).toBe(false);
      expect(body.error).toMatch(/could not be found/i);
    }
  });

  it('validates inputs strictly', async () => {
    const env = makeEnv();
    expect((await postSnippet(env, { content: '   ' })).status).toBe(400);
    expect((await postSnippet(env, { content: 'ok', expiresIn: 365 })).status).toBe(400);
    expect((await postSnippet(env, { content: 'ok', language: 'Brainfuck' })).status).toBe(400);
    expect((await postSnippet(env, { content: 'x'.repeat(100_001) })).status).toBe(413);
    expect((await postSnippet(env, { content: 42 })).status).toBe(400);

    const wrongType = await worker.fetch(
      new Request('https://api.example.workers.dev/api/snippets', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ content: 'nope' }),
      }),
      env,
      ctx,
    );
    expect(wrongType.status).toBe(415);
  });

  it('defaults the title, language, and expiry', async () => {
    const env = makeEnv();
    const response = await postSnippet(env, { content: 'minimal' });
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const fetched = await worker.fetch(new Request(`https://api.example.workers.dev/api/snippets/${id}`), env, ctx);
    const body = (await fetched.json()) as { snippet: { title: string; language: string; expiresAt: string } };
    expect(body.snippet.title).toBe('Untitled snippet');
    expect(body.snippet.language).toBe('Plain text');
    expect(new Date(body.snippet.expiresAt).getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  });

  it('handles CORS preflight and rejects unknown origins', async () => {
    const env = makeEnv();
    const preflight = await worker.fetch(
      new Request('https://api.example.workers.dev/api/snippets', {
        method: 'OPTIONS',
        headers: { Origin: 'https://preview.ahadutools.pages.dev' },
      }),
      env,
      ctx,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('https://preview.ahadutools.pages.dev');
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('POST');

    const blocked = await postSnippet(env, { content: 'nope' }, 'https://evil.example');
    expect(blocked.status).toBe(403);
  });

  it('rate-limits writes per IP per hour', async () => {
    const env = makeEnv({ RATE_LIMIT_PER_HOUR: '1' });
    const first = await postSnippet(env, { content: 'one' });
    expect(first.status).toBe(201);
    await flushWaits();
    const second = await postSnippet(env, { content: 'two' });
    expect(second.status).toBe(429);
    expect(Number(second.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('returns 405 for unsupported methods', async () => {
    const env = makeEnv();
    const response = await worker.fetch(
      new Request('https://api.example.workers.dev/api/snippets', { method: 'GET' }),
      env,
      ctx,
    );
    expect(response.status).toBe(405);
  });
});
