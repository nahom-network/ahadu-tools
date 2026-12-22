import {
  addOutbox,
  cacheSnippet,
  deleteCachedSnippet,
  getCachedSnippet,
  getMeta,
  setMeta,
} from './idb';
import type { StoredSnippet } from './idb';

export const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export interface Snippet {
  id: string;
  title: string;
  language: string;
  content: string;
  createdAt: string;
  expiresAt: string;
  source?: 'cloud' | 'local';
  remoteId?: string;
  remotePath?: string;
}

export interface SnippetInput {
  title: string;
  language: string;
  content: string;
  expiresIn: 7 | 30 | 90;
}

export interface CreateSnippetResult {
  ok: true;
  id: string;
  path: string;
  expiresAt: string;
  queued?: boolean;
}

export interface ApiStats {
  ok: true;
  snippetsCreated: number;
  activeSnippets: number;
  suggestionsCreated?: number;
  suggestionsInBox?: number;
}

export interface SuggestionInput {
  idea: string;
  name?: string;
}

export interface CreateSuggestionResult {
  ok: true;
  id: string;
  createdAt: string;
  queued?: boolean;
}

export interface ApiHealth {
  ok: true;
  service: string;
  version: string;
  storage: string;
  time: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function makeLocalId(): string {
  const bytes = new Uint8Array(5);
  if (typeof crypto !== 'undefined' && 'getRandomValues' in crypto) {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  }
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return `local-${Array.from(bytes, (value) => alphabet[value % alphabet.length]).join('')}`;
}

async function parseJson<T>(response: Response): Promise<T> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError('The sharing service returned an unexpected response.', response.status);
  }
  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload && 'error' in payload && typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'The sharing service could not complete that request.';
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(apiUrl(input), init);
  } catch {
    throw new ApiError('Could not reach the sharing service. Check your connection and try again.', 0);
  }
}

/** Low-level POST helpers used by both the live path and the offline sync outbox. */
export async function sendSnippetToApi(input: SnippetInput): Promise<CreateSnippetResult> {
  const response = await apiFetch('/api/snippets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<CreateSnippetResult>(response);
}

export async function sendSuggestionToApi(input: SuggestionInput): Promise<CreateSuggestionResult> {
  const response = await apiFetch('/api/suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<CreateSuggestionResult>(response);
}

function snippetExpiry(expiresIn: number): string {
  return new Date(Date.now() + expiresIn * 24 * 60 * 60 * 1000).toISOString();
}

async function queueSnippetOffline(input: SnippetInput): Promise<CreateSnippetResult> {
  const id = makeLocalId();
  const now = new Date().toISOString();
  const expiresAt = snippetExpiry(input.expiresIn);
  const snippet: StoredSnippet = {
    id,
    title: input.title.trim() || 'Untitled snippet',
    language: input.language || 'Plain text',
    content: input.content,
    createdAt: now,
    expiresAt,
    source: 'local',
    cachedAt: Date.now(),
  };
  await cacheSnippet(snippet, 'local');
  await addOutbox({
    kind: 'snippet',
    payload: input,
    createdAt: Date.now(),
    localId: id,
    attempts: 0,
  });
  return { ok: true, id, path: `/s/${id}`, expiresAt, queued: true };
}

export async function createSnippet(input: SnippetInput): Promise<CreateSnippetResult> {
  if (isNavigatorOffline()) return queueSnippetOffline(input);
  try {
    const result = await sendSnippetToApi(input);
    await cacheSnippet(
      {
        id: result.id,
        title: input.title.trim() || 'Untitled snippet',
        language: input.language || 'Plain text',
        content: input.content,
        createdAt: new Date().toISOString(),
        expiresAt: result.expiresAt,
        source: 'cloud',
      },
      'cloud',
    );
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.status === 0) return queueSnippetOffline(input);
    throw error;
  }
}

export async function getSnippet(id: string): Promise<Snippet> {
  if (id.startsWith('local-')) {
    const local = await getCachedSnippet(id);
    if (local) return local;
    throw new ApiError('This snippet is stored only on this device and could not be found in local storage.', 404);
  }
  if (!isNavigatorOffline()) {
    try {
      const response = await apiFetch(`/api/snippets/${encodeURIComponent(id)}`);
      const data = await parseJson<{ ok: true; snippet: Snippet }>(response);
      const snippet = data.snippet;
      await cacheSnippet({ ...snippet, source: 'cloud' }, 'cloud');
      return snippet;
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        const cached = await getCachedSnippet(id);
        if (cached && new Date(cached.expiresAt).getTime() > Date.now()) return cached;
        throw new ApiError('You’re offline and this snippet isn’t saved on this device.', 0);
      }
      if (error instanceof ApiError && error.status === 404) {
        // A cached copy the server says is expired/gone should not linger.
        await deleteCachedSnippet(id);
      }
      throw error;
    }
  }
  const cached = await getCachedSnippet(id);
  if (cached && new Date(cached.expiresAt).getTime() > Date.now()) return cached;
  throw new ApiError('You’re offline and this snippet isn’t saved on this device.', 0);
}

export async function createSuggestion(input: SuggestionInput): Promise<CreateSuggestionResult> {
  if (isNavigatorOffline()) return queueSuggestionOffline(input);
  try {
    return await sendSuggestionToApi(input);
  } catch (error) {
    if (error instanceof ApiError && error.status === 0) return queueSuggestionOffline(input);
    throw error;
  }
}

async function queueSuggestionOffline(input: SuggestionInput): Promise<CreateSuggestionResult> {
  const createdAt = new Date().toISOString();
  const localId = makeLocalId().replace('local-', 'queued-');
  await addOutbox({
    kind: 'suggestion',
    payload: input,
    createdAt: Date.now(),
    localId,
    attempts: 0,
  });
  return { ok: true, id: localId, createdAt, queued: true };
}

export async function getApiStats(): Promise<ApiStats> {
  if (!isNavigatorOffline()) {
    try {
      const response = await apiFetch('/api/stats');
      const stats = await parseJson<ApiStats>(response);
      await setMeta('api-stats', stats);
      return stats;
    } catch (error) {
      const cached = await getMeta<ApiStats>('api-stats');
      if (cached) return cached;
      throw error;
    }
  }
  const cached = await getMeta<ApiStats>('api-stats');
  if (cached) return cached;
  throw new ApiError('Stats are unavailable offline until this device has synced once.', 0);
}

export async function getApiHealth(): Promise<ApiHealth> {
  const response = await apiFetch('/api/health');
  return parseJson<ApiHealth>(response);
}
