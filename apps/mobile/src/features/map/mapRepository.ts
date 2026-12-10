import type { ObjectiuIndex, PuntsMapaGeoJson } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { apiGet } from '@/core/api/httpClient';
import { useCurrentHour } from '@/features/point/useIndexHours';

const HOUR_MS = 60 * 60 * 1000;

export const mapKeys = {
  /** Sense objectiu, les condicions (TG-319); amb, l'índex d'aquell fenomen (TG-274). */
  points: (language: string, objectiu: ObjectiuIndex | null = null, hour?: number) =>
    ['map', 'points', language, objectiu ?? 'condicions', hour] as const,
};

/**
 * Tot el catàleg en una sola petició; moure el mapa no canvia la consulta. Amb `objectiu`, l'índex
 * d'aquell fenomen; sense, les condicions de cada punt (ADR-0041).
 */
export function fetchMapPoints(
  objectiu: ObjectiuIndex | null = null,
  revalidate = false,
): Promise<PuntsMapaGeoJson> {
  const query = objectiu ? { objectiu } : undefined;
  if (revalidate) {
    // Un reintent després d'un catàleg buit també ha de revalidar la memòria cau HTTP.
    return apiGet<PuntsMapaGeoJson>('/punts', query, {
      headers: { 'Cache-Control': 'no-cache' },
    });
  }
  return query ? apiGet<PuntsMapaGeoJson>('/punts', query) : apiGet<PuntsMapaGeoJson>('/punts');
}

/** Reutilitza el GeoJSON fins al següent canvi d'hora (ADR-0012), un per fenomen. */
export function useMapPointsQuery(enabled = true, objectiu: ObjectiuIndex | null = null) {
  const { i18n } = useTranslation();
  const hour = useCurrentHour();
  const key = mapKeys.points(i18n.resolvedLanguage ?? 'ca', objectiu, hour);
  const query = useQuery({
    enabled,
    queryKey: key,
    queryFn: () => fetchMapPoints(objectiu, true),
    // Excepció per al catàleg buit: permet recuperar punts acabats de publicar.
    staleTime: (query) =>
      query.state.data?.features.length === 0
        ? 30_000
        : HOUR_MS - (query.state.dataUpdatedAt % HOUR_MS),
    // Conserva les dades quan l'usuari surt del mapa i hi torna dins de la mateixa hora.
    gcTime: HOUR_MS,
    // El worker pot acabar després del canvi d'hora; revalidem quan ja ha tingut marge.
    refetchInterval: () => {
      const next = new Date(Date.now());
      next.setUTCMinutes(5, 30, 0);
      if (next.getTime() <= Date.now()) next.setUTCHours(next.getUTCHours() + 1);
      return next.getTime() - Date.now();
    },
  });
  return { ...query, hour };
}
