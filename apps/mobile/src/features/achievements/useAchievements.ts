import { useQuery } from '@tanstack/react-query';

import { achievementCount, achievementsRepository } from './achievementsRepository';

/** Les claus inclouen el compte i l'idioma perquè les dades privades no es comparteixin. */
export function useAchievements(userId: string | undefined, language: string) {
  const trophies = useQuery({
    queryKey: ['achievements', 'trophies', userId, language],
    queryFn: ({ signal }) => achievementsRepository.trophies(language, signal),
    enabled: !!userId,
  });
  const badges = useQuery({
    queryKey: ['achievements', 'badges', userId, language],
    queryFn: ({ signal }) => achievementsRepository.badges(language, signal),
    enabled: !!userId,
  });

  return {
    trophies,
    badges,
    count: trophies.data && badges.data ? achievementCount(trophies.data, badges.data) : undefined,
  };
}
