import { useCallback, useEffect, useState } from 'react';
import { getMeta, setMeta } from '../lib/idb';

const FAVORITES_KEY = 'pinned-tools';

let current: string[] = [];
let loaded = false;
let loadPromise: Promise<string[]> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export async function loadFavorites(): Promise<string[]> {
  if (loaded) return current;
  if (!loadPromise) {
    loadPromise = getMeta<string[]>(FAVORITES_KEY)
      .then((value) => {
        if (!loaded) {
          current = Array.isArray(value) ? value.filter((slug): slug is string => typeof slug === 'string') : [];
          loaded = true;
        }
        loadPromise = null;
        emit();
        return current;
      })
      .catch(() => {
        loaded = true;
        loadPromise = null;
        emit();
        return current;
      });
  }
  return loadPromise;
}

export async function toggleFavoriteTool(slug: string): Promise<boolean> {
  if (!loaded) await loadFavorites();
  const exists = current.includes(slug);
  const next = exists ? current.filter((item) => item !== slug) : [slug, ...current];
  current = next;
  emit();
  await setMeta(FAVORITES_KEY, next);
  return !exists;
}

export function useFavorites() {
  const [favorites, setFavorites] = useState<string[]>(current);

  useEffect(() => {
    const update = () => setFavorites(current);
    listeners.add(update);
    update();
    void loadFavorites();
    return () => {
      listeners.delete(update);
    };
  }, []);

  const isFavorite = useCallback((slug: string) => favorites.includes(slug), [favorites]);
  const toggleFavorite = useCallback((slug: string) => toggleFavoriteTool(slug), []);

  return { favorites, isFavorite, toggleFavorite };
}
