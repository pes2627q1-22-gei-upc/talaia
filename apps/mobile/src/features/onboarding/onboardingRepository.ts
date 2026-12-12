import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { Interest } from '@/features/explore/exploreModel';
import { deferLocationPrompt, loadLocationDeferral } from '@/features/explore/locationRepository';
import { INTERESTS_QUERY_KEY, saveInterests } from '@/features/explore/interestsRepository';

import {
  ALL_DONE,
  ONBOARDING_KEYS,
  type OnboardingDone,
  type OnboardingPart,
  readDone,
  REPLAY,
  SKIPPED,
} from './onboardingModel';

const ONBOARDING_QUERY_KEY = ['primer-cop'] as const;

async function loadOnboarding(): Promise<OnboardingDone> {
  try {
    const [pairs] = await Promise.all([
      AsyncStorage.multiGet(Object.values(ONBOARDING_KEYS)),
      loadLocationDeferral(),
    ]);
    return readDone(pairs);
  } catch {
    return ALL_DONE;
  }
}

/** Què del tutorial ja s'ha vist en aquest dispositiu. Es llegeix un cop: després, la memòria cau. */
export function useOnboardingQuery(enabled = true) {
  return useQuery({
    queryKey: ONBOARDING_QUERY_KEY,
    queryFn: loadOnboarding,
    staleTime: Infinity,
    enabled,
  });
}

/**
 * Canvia què s'ha vist: primer la memòria cau, perquè la pantalla respongui de seguida, i després
 * AsyncStorage. Si desar falla, el pitjor és que una part torni a sortir en obrir l'app.
 */
export function useOnboardingActions() {
  const queryClient = useQueryClient();
  return useMemo(() => {
    const update = async (patch: Partial<OnboardingDone>) => {
      queryClient.setQueryData<OnboardingDone>(ONBOARDING_QUERY_KEY, (prev) => ({
        ...(prev ?? { firstRun: false, tour: false, mapHint: false }),
        ...patch,
      }));
      const parts = Object.entries(patch) as [OnboardingPart, boolean][];
      const seen = parts.filter(([, done]) => done).map(([part]) => ONBOARDING_KEYS[part]);
      const unseen = parts.filter(([, done]) => !done).map(([part]) => ONBOARDING_KEYS[part]);
      await Promise.all([
        seen.length && AsyncStorage.multiSet(seen.map((key) => [key, '1'])),
        unseen.length && AsyncStorage.multiRemove(unseen),
      ]).catch(() => undefined);
    };
    return {
      finishFirstRun: () => update({ firstRun: true }),
      // Saltar el tutorial també ajorna el permís d'ubicació (HU49).
      skip: () => {
        deferLocationPrompt();
        return update(SKIPPED);
      },
      dismissTour: () => update({ tour: true }),
      dismissMapHint: () => update({ mapHint: true }),
      replay: () => update(REPLAY),
      saveInterests: (interests: readonly Interest[]) => {
        queryClient.setQueryData(INTERESTS_QUERY_KEY, [...interests]);
        return saveInterests(interests);
      },
    };
  }, [queryClient]);
}
