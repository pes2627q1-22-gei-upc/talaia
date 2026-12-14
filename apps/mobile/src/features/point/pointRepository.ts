import type { DesglossamentIndex, ObjectiuIndex, PuntFitxa, RutesPunt } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { ApiError, apiGet } from '@/core/api/httpClient';

import type { PointDetailModel } from './pointModel';

export const pointKeys = {
  detail: (pointId: string, language: string, goal?: ObjectiuIndex) =>
    ['punts', 'detail', pointId, language, goal ?? 'cel_estrellat'] as const,
  breakdown: (pointId: string, night: string, goal?: ObjectiuIndex) =>
    ['punts', 'breakdown', pointId, night, goal ?? 'cel_estrellat'] as const,
  routes: (pointId: string, lat: number, lon: number, departure?: string) =>
    ['punts', 'routes', pointId, lat.toFixed(3), lon.toFixed(3), departure ?? 'now'] as const,
};

export function fetchPointRoutes(
  pointId: string,
  origin: { lat: number; lon: number },
  departure?: string,
  signal?: AbortSignal,
) {
  return apiGet<RutesPunt>(
    `/punts/${encodeURIComponent(pointId)}/rutes`,
    { lat: origin.lat, lon: origin.lon, sortida: departure },
    { signal },
  );
}

export function usePointRoutesQuery(
  pointId: string,
  origin?: { lat: number; lon: number },
  departure?: string,
) {
  return useQuery({
    queryKey: pointKeys.routes(pointId, origin?.lat ?? 0, origin?.lon ?? 0, departure),
    queryFn: ({ signal }) => fetchPointRoutes(pointId, origin!, departure, signal),
    enabled: false,
    staleTime: departure ? 5 * 60_000 : 0,
    retry: (count, error) => error instanceof ApiError && error.status === 429 && count < 1,
    retryDelay: 5_000,
  });
}

/** El worker publica l'índex cada hora al minut 5; deixem 30 s de marge. */
export function millisecondsUntilNextPointRefresh(now = Date.now()) {
  const next = new Date(now);
  next.setUTCMinutes(5, 30, 0);
  if (next.getTime() <= now) next.setUTCHours(next.getUTCHours() + 1);
  return next.getTime() - now;
}

/** `goal`: el fenomen de l'índex (TG-341); sense, el cel estrellat. */
export async function fetchPointDetail(
  pointId: string,
  signal?: AbortSignal,
  goal?: ObjectiuIndex,
): Promise<PointDetailModel> {
  // Revalida la memòria cau HTTP (`max-age=60`): si no, en tornar després de valorar el lloc
  // (HU53), iOS dona la fitxa d'abans i la puntuació no canvia, com passava al mapa.
  const fitxa = await apiGet<PuntFitxa>(
    `/punts/${encodeURIComponent(pointId)}`,
    goal ? { objectiu: goal } : undefined,
    {
      signal,
      headers: { 'Cache-Control': 'no-cache' },
    },
  );
  return {
    id: fitxa.id,
    nom: fitxa.nom,
    municipi: fitxa.municipi,
    lat: fitxa.lat,
    lon: fitxa.lon,
    descripcio: fitxa.descripcio,
    altitud: fitxa.altitud,
    sqm: fitxa.sqm,
    horitzoObert: fitxa.horitzoObert,
    accessibilitat: fitxa.accessibilitat,
    indexActual: fitxa.index.actual,
    properesHores: fitxa.index.properesHores,
    valoracio: fitxa.valoracio,
  };
}

export function usePointDetailQuery(pointId: string, goal?: ObjectiuIndex) {
  const { i18n } = useTranslation();
  return useQuery({
    queryKey: pointKeys.detail(pointId, i18n.resolvedLanguage ?? 'ca', goal),
    queryFn: ({ signal }) => fetchPointDetail(pointId, signal, goal),
    enabled: pointId.trim().length > 0,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data ? millisecondsUntilNextPointRefresh() : false),
  });
}

/**
 * `GET /punts/{id}/index` (TG-104): l'índex d'una nit (`YYYY-MM-DD`, el dia del vespre) hora a
 * hora, amb els factors.
 */
export function fetchPointBreakdown(
  pointId: string,
  night: string,
  signal?: AbortSignal,
  goal?: ObjectiuIndex,
) {
  return apiGet<DesglossamentIndex>(
    `/punts/${encodeURIComponent(pointId)}/index`,
    { nit: night, objectiu: goal },
    { signal },
  );
}

export function usePointBreakdownQuery(
  pointId: string,
  night: string,
  enabled = true,
  goal?: ObjectiuIndex,
) {
  return useQuery({
    queryKey: pointKeys.breakdown(pointId, night, goal),
    queryFn: ({ signal }) => fetchPointBreakdown(pointId, night, signal, goal),
    enabled: enabled && pointId.trim().length > 0,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data ? millisecondsUntilNextPointRefresh() : false),
  });
}
