import { ApiError, sendSnippetToApi, sendSuggestionToApi } from './api';
import type { SnippetInput, SuggestionInput } from './api';
import { cacheSnippet, countOutbox, getCachedSnippet, listOutbox, removeOutbox, updateOutbox } from './idb';
import type { OutboxRecord } from './idb';

export interface SyncResult {
  synced: number;
  failed: number;
  snippets: number;
  suggestions: number;
}

let activeFlush: Promise<SyncResult> | null = null;

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

async function syncItem(item: OutboxRecord): Promise<void> {
  if (item.kind === 'snippet') {
    const payload = item.payload as SnippetInput;
    const result = await sendSnippetToApi(payload);
    await cacheSnippet(
      {
        id: result.id,
        title: payload.title?.trim() || 'Untitled snippet',
        language: payload.language || 'Plain text',
        content: payload.content,
        createdAt: new Date().toISOString(),
        expiresAt: result.expiresAt,
        source: 'cloud',
      },
      'cloud',
    );
    if (item.localId) {
      const local = await getCachedSnippet(item.localId);
      if (local) {
        await cacheSnippet({ ...local, remoteId: result.id, remotePath: result.path }, 'local');
      }
    }
    return;
  }

  const payload = item.payload as SuggestionInput;
  await sendSuggestionToApi(payload);
}

/**
 * Publish snippets and suggestions that were queued while offline. Network
 * failures leave records in IndexedDB so they can be retried later.
 */
export function flushOutbox(): Promise<SyncResult> {
  if (activeFlush) return activeFlush;

  activeFlush = (async () => {
    const summary: SyncResult = { synced: 0, failed: 0, snippets: 0, suggestions: 0 };
    if (!isOnline()) return summary;

    const items = await listOutbox();
    for (const item of items) {
      if (!isOnline()) break;
      try {
        await syncItem(item);
        if (typeof item.id === 'number') await removeOutbox(item.id);
        summary.synced += 1;
        if (item.kind === 'snippet') summary.snippets += 1;
        else summary.suggestions += 1;
      } catch (error) {
        summary.failed += 1;
        const status = error instanceof ApiError ? error.status : -1;
        const retryable = status === 0 || status === -1 || status === 429 || status >= 500;
        if (retryable) {
          if (typeof item.id === 'number') {
            await updateOutbox({
              ...item,
              attempts: item.attempts + 1,
              lastError: error instanceof Error ? error.message : 'Sync failed',
            });
          }
          // If the network vanished, stop and leave the rest for the next online event.
          if (status === 0 || status === -1) break;
        } else if (typeof item.id === 'number') {
          // Permanent validation errors are dropped so they do not block the queue.
          await removeOutbox(item.id);
        }
      }
    }
    return summary;
  })().finally(() => {
    activeFlush = null;
  });

  return activeFlush;
}

export async function pendingOutboxCount(): Promise<number> {
  return countOutbox();
}
