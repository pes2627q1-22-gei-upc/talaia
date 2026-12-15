import type { ComparacioPunts } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';

import { apiGet } from '@/core/api/httpClient';

import { millisecondsUntilNextPointRefresh } from '../point/pointRepository';

export function useComparisonQuery(ids: string[]) {
  return useQuery({
    queryKey: ['punts', 'comparacio', ids],
    queryFn: ({ signal }) =>
      apiGet<ComparacioPunts>('/punts/comparacio', { ids: ids.join(',') }, { signal }),
    enabled: ids.length >= 2 && ids.length <= 4,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data ? millisecondsUntilNextPointRefresh() : false),
  });
}
