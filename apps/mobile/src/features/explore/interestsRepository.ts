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

export function useInterestsQuery() {
  return useQuery({ queryKey: ['interessos'], queryFn: loadInterests, staleTime: Infinity });
}
