import type { MiradorPersonal } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';

import { apiGet } from '@/core/api/httpClient';

export function useViewpointsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['miradors'],
    queryFn: ({ signal }) => apiGet<MiradorPersonal[]>('/perfil/miradors', undefined, { signal }),
    enabled,
    staleTime: 0,
    retry: false,
  });
}
