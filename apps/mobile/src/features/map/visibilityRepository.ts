import type { ObjectiuIndex, VisibilitatUbicacio } from '@talaia/shared';
import { skipToken, useQuery } from '@tanstack/react-query';

import { apiGet } from '@/core/api/httpClient';

const HOUR_MS = 60 * 60 * 1000;
// Marge perquè un rellotge del mòbil una mica avançat no demani encara l'hora anterior.
const HOUR_MARGIN_MS = 30_000;

/** Un lloc triat al mapa. Graus WGS84. */
export type Spot = { lat: number; lon: number };

export const visibilityKeys = {
  spot: (spot: Spot, goal?: ObjectiuIndex) =>
    ['visibility', spot.lat, spot.lon, goal ?? 'cel_estrellat'] as const,
};

/** Fins al canvi d'hora (UTC i Catalunya canvien d'hora alhora), amb el marge. */
export const millisecondsUntilNextHour = (now = Date.now()) =>
  HOUR_MS - (now % HOUR_MS) + HOUR_MARGIN_MS;

/** L'hora en curs i les 47 següents: les 48 h del full del lloc (HU52). */
export const SPOT_FORECAST_HOURS = 47;

/**
 * `GET /visibilitat` (TG-130): l'índex d'un lloc qualsevol de Catalunya per a l'hora en curs i, amb
 * `hores` (TG-308), el de les hores següents, en una sola consulta per al límit. Les coordenades van
 * tal com s'han tocat: l'API mira si són a Catalunya abans d'arrodonir-les a la cel·la de 0,01°, i
 * una cel·la de la costa o de la frontera pot quedar a fora encara que el toc no.
 */
export function fetchVisibility(spot: Spot, goal?: ObjectiuIndex) {
  return apiGet<VisibilitatUbicacio>('/visibilitat', {
    lat: spot.lat,
    lon: spot.lon,
    hores: SPOT_FORECAST_HOURS,
    // El fenomen del xip del mapa (TG-341); sense, el cel estrellat.
    objectiu: goal,
  });
}

/**
 * L'índex del lloc triat, quan es demana (`spot` no nul). Mentre la targeta és oberta, es torna a
 * demanar en canviar d'hora. Sense reintents: cada consulta nova compta per al límit horari de
 * l'API, i el reintent el fa l'usuari.
 */
export function useVisibilityQuery(spot: Spot | null, goal?: ObjectiuIndex) {
  return useQuery({
    queryKey: spot ? visibilityKeys.spot(spot, goal) : ['visibility', null],
    queryFn: spot ? () => fetchVisibility(spot, goal) : skipToken,
    staleTime: (query) => millisecondsUntilNextHour(query.state.dataUpdatedAt),
    refetchInterval: (query) => (query.state.data ? millisecondsUntilNextHour() : false),
    retry: false,
  });
}
