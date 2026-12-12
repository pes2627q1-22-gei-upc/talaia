import type { ObjectiuIndex, PuntsMapaGeoJson } from '@talaia/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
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
 * d'aquell fenomen; sense, les condicions de cada punt (ADR-0041). Revalida la memòria cau HTTP.
 */
export function fetchMapPoints(objectiu: ObjectiuIndex | null = null): Promise<PuntsMapaGeoJson> {
  const query = objectiu ? { objectiu } : undefined;
  return apiGet<PuntsMapaGeoJson>('/punts', query, {
    headers: { 'Cache-Control': 'no-cache' },
  });
}

/** Reutilitza el GeoJSON fins al següent canvi d'hora (ADR-0012), un per fenomen. */
export function useMapPointsQuery(enabled = true, objectiu: ObjectiuIndex | null = null) {
  const { i18n } = useTranslation();
  const client = useQueryClient();
  const hour = useCurrentHour();
  const [lastPoints, setLastPoints] = useState<PuntsMapaGeoJson>();
  const key = mapKeys.points(i18n.resolvedLanguage ?? 'ca', objectiu, hour);
  const query = useQuery({
    enabled,
    queryKey: key,
    queryFn: () => fetchMapPoints(objectiu),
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
  // Si encara no hi ha dades de la consulta actual, conservem només la geometria i les metadades.
  // Així també es mantenen els punts després d'un error o en canviar de categoria o idioma.
  if (query.data && query.data !== lastPoints) setLastPoints(query.data);
  const previous = !query.data
    ? (client
        .getQueryCache()
        .findAll({ queryKey: ['map', 'points'] })
        .filter((entry) => entry.state.data !== undefined)
        .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]?.state.data as
        PuntsMapaGeoJson | undefined)
    : undefined;
  const knownPoints = previous ?? (!query.data ? lastPoints : undefined);
  const positions = useMemo(
    () =>
      knownPoints && {
        ...knownPoints,
        features: knownPoints.features.map((feature) => ({
          ...feature,
          properties: { ...feature.properties, index: null, condicions: null },
        })),
      },
    [knownPoints],
  );
  return { ...query, hour, positions };
}
