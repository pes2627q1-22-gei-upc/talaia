import type { FamiliaTrofeu, InsigniesResposta } from '@talaia/shared';

import { apiGet } from '@/core/api/httpClient';

export const achievementsRepository = {
  trophies(language: string, signal?: AbortSignal): Promise<FamiliaTrofeu[]> {
    return apiGet('/trofeus', undefined, {
      signal,
      headers: { 'Accept-Language': language },
    });
  },
  badges(language: string, signal?: AbortSignal): Promise<InsigniesResposta> {
    return apiGet('/insignies', undefined, {
      signal,
      headers: { 'Accept-Language': language },
    });
  },
};

/** Els nivells assolits es conserven encara que el progrés actual disminueixi. */
export function achievementCount(trophies: FamiliaTrofeu[], badges: InsigniesResposta): number {
  return trophies.reduce((total, trophy) => total + trophy.nivellAssolit, badges.descobertes);
}
