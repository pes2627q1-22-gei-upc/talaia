import type { RegistreObservacioCreat } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { achievementsRepository } from './achievementsRepository';

export function useAchievementCelebration(result: RegistreObservacioCreat, language: string) {
  const { user } = useAuthViewModel();

  const trophies = useQuery({
    queryKey: ['achievements', 'trophies', user?.id, language],
    queryFn: ({ signal }) => achievementsRepository.trophies(language, signal),
    enabled: !!user && result.trofeusNous.length > 0,
    staleTime: 0,
  });
  const badges = useQuery({
    queryKey: ['achievements', 'badges', user?.id, language],
    queryFn: ({ signal }) => achievementsRepository.badges(language, signal),
    enabled: !!user && result.insigniesNoves.length > 0,
    staleTime: 0,
  });
  const needsTrophies = result.trofeusNous.length > 0;
  const needsBadges = result.insigniesNoves.length > 0;
  const loading =
    !!user &&
    ((needsTrophies && (trophies.isPending || trophies.isFetching)) ||
      (needsBadges && (badges.isPending || badges.isFetching)));
  const missingTrophy =
    needsTrophies &&
    !!trophies.data &&
    result.trofeusNous.some(
      (item) => !trophies.data.some((entry) => entry.codi === item.familiaCodi),
    );
  const missingBadge =
    needsBadges &&
    !!badges.data &&
    result.insigniesNoves.some(
      (item) => !badges.data.insignies.some((entry) => entry.codi === item.codi),
    );
  const failed =
    !user ||
    (needsTrophies && trophies.isError) ||
    (needsBadges && badges.isError) ||
    missingTrophy ||
    missingBadge;

  return { trophies, badges, needsTrophies, needsBadges, loading, failed };
}
