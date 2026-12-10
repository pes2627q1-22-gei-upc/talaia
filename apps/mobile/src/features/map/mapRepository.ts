import type { ObjectiuIndex, PuntsMapaGeoJson } from '@talaia/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { apiGet } from '@/core/api/httpClient';

const HOUR_MS = 60 * 60 * 1000;

export const mapKeys = {
  /** Sense objectiu, les condicions (TG-319); amb, l'índex d'aquell fenomen (TG-274). */
  points: (language: string, objectiu: ObjectiuIndex | null = null) =>
    ['map', 'points', language, objectiu ?? 'condicions'] as const,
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
  const client = useQueryClient();
  const { i18n } = useTranslation();
  const key = mapKeys.points(i18n.resolvedLanguage ?? 'ca', objectiu);
  return useQuery({
    enabled,
    queryKey: key,
    queryFn: () =>
      fetchMapPoints(objectiu, client.getQueryData<PuntsMapaGeoJson>(key)?.features.length === 0),
    // Excepció per al catàleg buit: permet recuperar punts acabats de publicar.
    staleTime: (query) =>
      query.state.data?.features.length === 0
        ? 30_000
        : HOUR_MS - (query.state.dataUpdatedAt % HOUR_MS),
    // Conserva les dades quan l'usuari surt del mapa i hi torna dins de la mateixa hora.
    gcTime: HOUR_MS,
  });
}
