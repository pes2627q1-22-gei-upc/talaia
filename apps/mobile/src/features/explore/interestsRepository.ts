import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';

import { type Interest, isInterest } from './exploreModel';

/** Clau d'AsyncStorage on el primer cop (TG-300) desa què li agrada mirar a l'usuari. */
export const INTERESTS_KEY = 'talaia:interessos';

/** Els interessos desats, en ordre. Si no n'hi ha o no es poden llegir, cap. */
export async function loadInterests(): Promise<Interest[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(INTERESTS_KEY)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isInterest) : [];
  } catch {
    return [];
  }
}

export const INTERESTS_QUERY_KEY = ['interessos'] as const;

export function useInterestsQuery() {
  return useQuery({ queryKey: INTERESTS_QUERY_KEY, queryFn: loadInterests, staleTime: Infinity });
}

/** Desa els interessos del primer cop. Si falla, Explora es queda amb l'ordre per defecte. */
export async function saveInterests(interests: readonly Interest[]): Promise<void> {
  await AsyncStorage.setItem(INTERESTS_KEY, JSON.stringify(interests)).catch(() => undefined);
}
