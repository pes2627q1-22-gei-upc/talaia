import type { ConstellacioFitxa, ConstellacionsVisibles } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';

import { apiGet } from '@/core/api/httpClient';

/** Les dades astronòmiques i el catàleg no canvien d'un moment a l'altre. */
const ONE_HOUR = 60 * 60 * 1000;

export const constellationKeys = {
  detail: (code: string, language: string) => ['constellacions', 'detail', code, language] as const,
  visible: (lat: number, lon: number) => ['constellacions', 'visibles', lat, lon] as const,
};

/** `GET /api/v1/constellacions/{codi}` (TG-208): nom, mite i font, en l'idioma de l'app. */
export function useConstellationQuery(code: string, language: string) {
  return useQuery({
    queryKey: constellationKeys.detail(code, language),
    queryFn: ({ signal }) =>
      apiGet<ConstellacioFitxa>(`/constellacions/${encodeURIComponent(code)}`, undefined, {
        signal,
        headers: { 'Accept-Language': language },
      }),
    staleTime: ONE_HOUR,
    retry: false,
  });
}

/**
 * `GET /api/v1/constellacions/visibles` (TG-209) per a la nit que toca. L'API arrodoneix la
 * ubicació a 0,01°: la clau també, perquè uns metres de GPS no tornin a demanar el càlcul.
 */
export function useVisibleConstellationsQuery(place?: { lat: number; lon: number }) {
  const lat = place ? Math.round(place.lat * 100) / 100 : 0;
  const lon = place ? Math.round(place.lon * 100) / 100 : 0;
  return useQuery({
    enabled: place !== undefined,
    queryKey: constellationKeys.visible(lat, lon),
    queryFn: ({ signal }) =>
      apiGet<ConstellacionsVisibles>('/constellacions/visibles', { lat, lon }, { signal }),
    staleTime: ONE_HOUR,
    retry: false,
  });
}
