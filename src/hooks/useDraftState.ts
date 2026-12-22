import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { getDraft, saveDraft } from '../lib/idb';

export interface DraftMeta {
  hydrated: boolean;
  savedAt: number | null;
}

/**
 * React state backed by IndexedDB. Values are restored after a reload or while
 * completely offline, and written in the background so typing stays instant.
 */
export function useDraftState<T>(
  key: string,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>, DraftMeta] {
  const initialRef = useRef<T | null>(null);
  if (initialRef.current === null) {
    initialRef.current = typeof initial === 'function' ? (initial as () => T)() : initial;
  }
  const initialValue = initialRef.current as T;

  const [value, setValue] = useState<T>(initialValue);
  const [meta, setMeta] = useState<DraftMeta>({ hydrated: false, savedAt: null });
  const dirtyRef = useRef(false);
  const hydratedRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    let active = true;
    getDraft<T>(key)
      .then((stored) => {
        if (!active) return;
        hydratedRef.current = true;
        if (stored !== null && stored !== undefined && !dirtyRef.current) {
          setValue(stored);
          valueRef.current = stored;
        }
        setMeta((current) => ({ ...current, hydrated: true }));
      })
      .catch(() => {
        if (!active) return;
        hydratedRef.current = true;
        setMeta((current) => ({ ...current, hydrated: true }));
      });
    return () => {
      active = false;
    };
  }, [key]);

  useEffect(() => {
    if (!meta.hydrated || !dirtyRef.current) return;
    let cancelled = false;
    const snapshot = value;
    saveDraft(key, snapshot)
      .then(() => {
        if (cancelled) return;
        setMeta((current) => ({ ...current, savedAt: Date.now() }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [key, value, meta.hydrated]);

  const setDraft = useCallback<Dispatch<SetStateAction<T>>>((action) => {
    dirtyRef.current = true;
    setValue((previous) => (typeof action === 'function' ? (action as (prev: T) => T)(previous) : action));
  }, []);

  return [value, setDraft, meta];
}
