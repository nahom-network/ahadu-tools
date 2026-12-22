import type { Snippet, SnippetInput, SuggestionInput } from './api';

export const DB_NAME = 'ahadu-tools';
export const DB_VERSION = 1;
export const OUTBOX_CHANGED_EVENT = 'ahadu:outbox-changed';
export const DATA_CHANGED_EVENT = 'ahadu:data-changed';

export const STORES = {
  snippets: 'snippets',
  outbox: 'outbox',
  drafts: 'drafts',
  meta: 'meta',
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

export interface StoredSnippet extends Snippet {
  source: 'cloud' | 'local';
  cachedAt: number;
  remoteId?: string;
  remotePath?: string;
}

export interface OutboxRecord {
  id?: number;
  kind: 'snippet' | 'suggestion';
  payload: SnippetInput | SuggestionInput;
  createdAt: number;
  localId?: string;
  attempts: number;
  lastError?: string;
}

export interface DraftRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}

export interface MetaRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function emit(name: string, detail?: unknown) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  } catch {
    // CustomEvent is unavailable in very old environments; the data is still stored.
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.snippets)) {
        db.createObjectStore(STORES.snippets, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.outbox)) {
        db.createObjectStore(STORES.outbox, { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(STORES.drafts)) {
        db.createObjectStore(STORES.drafts, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function runMutation<T>(
  storeName: StoreName,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | null> {
  return openDb().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) {
          resolve(null);
          return;
        }
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          let request: IDBRequest<T> | void;
          try {
            request = action(store);
          } catch {
            resolve(null);
            return;
          }
          let result: T | null = null;
          if (request) {
            request.onsuccess = () => {
              result = request.result as T;
            };
            request.onerror = () => {
              result = null;
            };
          }
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => resolve(null);
          tx.onabort = () => resolve(null);
        } catch {
          resolve(null);
        }
      }),
  );
}

async function getRecord<T>(storeName: StoreName, key: IDBValidKey): Promise<T | null> {
  const result = await runMutation<T | undefined>(storeName, 'readonly', (store) => store.get(key) as IDBRequest<T | undefined>);
  return result ?? null;
}

async function putRecord(storeName: StoreName, value: unknown): Promise<boolean> {
  const result = await runMutation<IDBValidKey>(storeName, 'readwrite', (store) => store.put(value));
  return result !== null;
}

async function deleteRecord(storeName: StoreName, key: IDBValidKey): Promise<void> {
  await runMutation<undefined>(storeName, 'readwrite', (store) => {
    store.delete(key);
    return undefined;
  });
}

async function getAllRecords<T>(storeName: StoreName): Promise<T[]> {
  const result = await runMutation<T[]>(storeName, 'readonly', (store) => store.getAll() as IDBRequest<T[]>);
  return result ?? [];
}

// ---------------------------------------------------------------------------
// Generic key/value helpers
// ---------------------------------------------------------------------------

export async function idbGet<T>(storeName: StoreName, key: string): Promise<T | null> {
  const record = await getRecord<T | { value?: T }>(storeName, key);
  if (record && typeof record === 'object' && 'value' in record) return (record as { value: T }).value;
  return (record as T | null) ?? null;
}

export async function idbSet(storeName: StoreName, key: string, value: unknown): Promise<void> {
  const ok = await putRecord(storeName, { key, value, updatedAt: Date.now() });
  if (ok) emit(DATA_CHANGED_EVENT, { store: storeName, key });
}

export async function idbRemove(storeName: StoreName, key: string): Promise<void> {
  await deleteRecord(storeName, key);
  emit(DATA_CHANGED_EVENT, { store: storeName, key });
}

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

export async function getDraft<T>(key: string): Promise<T | null> {
  const record = await getRecord<DraftRecord>(STORES.drafts, key);
  return record ? (record.value as T) : null;
}

export async function saveDraft<T>(key: string, value: T): Promise<void> {
  const ok = await putRecord(STORES.drafts, { key, value, updatedAt: Date.now() } satisfies DraftRecord);
  if (ok) emit(DATA_CHANGED_EVENT, { store: STORES.drafts, key });
}

export async function deleteDraft(key: string): Promise<void> {
  await deleteRecord(STORES.drafts, key);
  emit(DATA_CHANGED_EVENT, { store: STORES.drafts, key });
}

// ---------------------------------------------------------------------------
// Snippets cache (cloud + offline local snippets)
// ---------------------------------------------------------------------------

export async function cacheSnippet(
  snippet: Snippet,
  source: 'cloud' | 'local' = 'cloud',
  extra: Partial<StoredSnippet> = {},
): Promise<void> {
  const existing = await getRecord<StoredSnippet>(STORES.snippets, snippet.id);
  const record: StoredSnippet = {
    ...existing,
    ...snippet,
    source,
    cachedAt: Date.now(),
    ...extra,
  };
  const ok = await putRecord(STORES.snippets, record);
  if (ok) emit(DATA_CHANGED_EVENT, { store: STORES.snippets, key: snippet.id });
}

export async function getCachedSnippet(id: string): Promise<StoredSnippet | null> {
  return getRecord<StoredSnippet>(STORES.snippets, id);
}

export async function listCachedSnippets(): Promise<StoredSnippet[]> {
  const records = await getAllRecords<StoredSnippet>(STORES.snippets);
  return records.sort((a, b) => b.cachedAt - a.cachedAt);
}

export async function deleteCachedSnippet(id: string): Promise<void> {
  await deleteRecord(STORES.snippets, id);
  emit(DATA_CHANGED_EVENT, { store: STORES.snippets, key: id });
}

// ---------------------------------------------------------------------------
// Offline outbox (queued cloud actions)
// ---------------------------------------------------------------------------

export async function addOutbox(record: Omit<OutboxRecord, 'id'>): Promise<number | null> {
  const id = await runMutation<IDBValidKey>(STORES.outbox, 'readwrite', (store) => store.add(record));
  if (id !== null) emit(OUTBOX_CHANGED_EVENT);
  return typeof id === 'number' ? id : null;
}

export async function listOutbox(): Promise<OutboxRecord[]> {
  const items = await getAllRecords<OutboxRecord>(STORES.outbox);
  return items.sort((a, b) => a.createdAt - b.createdAt);
}

export async function updateOutbox(record: OutboxRecord): Promise<void> {
  const ok = await putRecord(STORES.outbox, record);
  if (ok) emit(OUTBOX_CHANGED_EVENT);
}

export async function removeOutbox(id: number): Promise<void> {
  const result = await runMutation<undefined>(STORES.outbox, 'readwrite', (store) => {
    store.delete(id);
    return undefined;
  });
  if (result !== null) emit(OUTBOX_CHANGED_EVENT);
}

export async function countOutbox(): Promise<number> {
  const count = await runMutation<number>(STORES.outbox, 'readonly', (store) => store.count());
  return count ?? 0;
}

// ---------------------------------------------------------------------------
// Metadata (API stats cache etc.)
// ---------------------------------------------------------------------------

export async function getMeta<T>(key: string): Promise<T | null> {
  const record = await getRecord<MetaRecord>(STORES.meta, key);
  return record ? (record.value as T) : null;
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  const ok = await putRecord(STORES.meta, { key, value, updatedAt: Date.now() } satisfies MetaRecord);
  if (ok) emit(DATA_CHANGED_EVENT, { store: STORES.meta, key });
}
