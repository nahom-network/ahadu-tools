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

export async function createSnippet(input: SnippetInput): Promise<CreateSnippetResult> {
  const response = await apiFetch('/api/snippets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<CreateSnippetResult>(response);
}

export async function getSnippet(id: string): Promise<Snippet> {
  const response = await apiFetch(`/api/snippets/${encodeURIComponent(id)}`);
  const data = await parseJson<{ ok: true; snippet: Snippet }>(response);
  return data.snippet;
}

export async function createSuggestion(input: SuggestionInput): Promise<CreateSuggestionResult> {
  const response = await apiFetch('/api/suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJson<CreateSuggestionResult>(response);
}

export async function getApiStats(): Promise<ApiStats> {
  const response = await apiFetch('/api/stats');
  return parseJson<ApiStats>(response);
}

export async function getApiHealth(): Promise<ApiHealth> {
  const response = await apiFetch('/api/health');
  return parseJson<ApiHealth>(response);
}
