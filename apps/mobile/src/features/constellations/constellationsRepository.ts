import type { ConstellacioResum, ConstellacionsVisibles } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';

import { apiGet } from '@/core/api/httpClient';
import type { Place } from '@/features/explore/locationRepository';

export function useConstellationsQuery(place: Place | null, language: string, night: string) {
  return useQuery({
    queryKey: ['constellacions', place?.lat, place?.lon, language, night],
    enabled: place !== null,
    queryFn: async ({ signal }) => {
      if (!place) throw new Error('Missing location');
      const [visible, catalog] = await Promise.all([
        apiGet<ConstellacionsVisibles>(
          '/constellacions/visibles',
          { lat: place.lat, lon: place.lon, nit: night },
          { signal },
        ),
        apiGet<ConstellacioResum[]>('/constellacions', undefined, {
          signal,
          headers: { 'Accept-Language': language },
        }),
      ]);
      const names = new Map(catalog.map((item) => [item.codi, item.nom]));
      return {
        foscor: visible.foscor,
        items: visible.constellacions.map((item) => ({
          ...item,
          name: names.get(item.codi) ?? item.nomLlati,
        })),
      };
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}
