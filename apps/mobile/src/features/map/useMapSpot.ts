import { type IndexVisibilitat, isInCataloniaBox } from '@talaia/shared';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/core/api/httpClient';

import type { Place } from '../explore/locationRepository';
import { elision, formatTravel, localTime } from '../recommendations/recommendationsModel';

import type { MapPoints } from './pointMarkers';
import { type Spot, useVisibilityQuery } from './visibilityRepository';

const EARTH_RADIUS_KM = 6371;
const toRad = (degrees: number) => (degrees * Math.PI) / 180;

/** Distància en línia recta (haversine), en km. */
export function distanceKm(a: Spot, b: Spot): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

// La mateixa estimació que l'API (`services/api/src/recomanacions/rutes.ts`: 60 km/h i ×1,3 de
// desviament), repetida a propòsit. Quan arribi Mobilicat, el temps l'haurà de donar l'API.
export const travelMinutes = (km: number) => Math.round(((km * 1.3) / 60) * 60);

export type SpotState =
  | { kind: 'idle'; action: { label: string; onPress: () => void } }
  | { kind: 'loading'; label: string }
  /** `index` és `null` de dia: el Sol encara no s'ha post i l'índex no diu res del cel. */
  | { kind: 'result'; index: IndexVisibilitat | null; at: string; notes: string[] }
  | {
      kind: 'problem';
      title: string;
      description: string;
      action: { label: string; onPress: () => void } | null;
    };

/**
 * Un lloc qualsevol tocat al mapa i el seu índex a l'hora en curs (HU05, mockup 04). L'índex no es
 * demana fins que l'usuari prem «Calcula l'índex aquí»: cada consulta nova compta per al límit
 * horari de l'API (20 per client).
 */
export function useMapSpot(place: Place | null, points?: MapPoints) {
  const { t, i18n } = useTranslation();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [requested, setRequested] = useState(false);
  const query = useVisibilityQuery(requested ? spot : null);

  const pick = (lat: number, lon: number) => {
    setSpot({ lat, lon });
    setRequested(false);
  };
  // Estable: el mapa la crida en tornar d'una proposta enviada (TG-215).
  const clear = useCallback(() => {
    setSpot(null);
    setRequested(false);
  }, []);

  if (!spot) return { spot: null, card: null, pick, clear };

  const coord = new Intl.NumberFormat(i18n.language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  let nearest: { name: string; km: number } | undefined;
  for (const point of points?.features ?? []) {
    const [lon, lat] = point.geometry.coordinates;
    const km = distanceKm(spot, { lat, lon });
    if (!nearest || km < nearest.km) nearest = { name: point.properties.nom, km };
  }
  const travel = place ? formatTravel(t, travelMinutes(distanceKm(place, spot))) : null;

  const state: SpotState = (() => {
    if (!requested) {
      return {
        kind: 'idle',
        action: { label: t('map.spot.calculate'), onPress: () => setRequested(true) },
      };
    }
    // Abans que les dades: si no s'ha pogut renovar el resultat en canviar d'hora, l'antic ja no
    // és de l'hora en curs. Mentre es reintenta, es carrega.
    if (query.isError && !query.isFetching) {
      const code = query.error instanceof ApiError ? query.error.code : null;
      if (code === 'fora_de_catalunya') {
        return {
          kind: 'problem',
          title: t('map.spot.outside.title'),
          description: t('map.spot.outside.description'),
          action: null,
        };
      }
      if (code === 'too_many_requests') {
        return {
          kind: 'problem',
          title: t('map.spot.limit.title'),
          description: t('map.spot.limit.description'),
          action: null,
        };
      }
      return {
        kind: 'problem',
        title: t('map.spot.error.title'),
        description: t('map.spot.error.description'),
        action: { label: t('map.retry'), onPress: () => void query.refetch() },
      };
    }
    if (query.data && !query.isError) {
      const { index, deDia } = query.data;
      const notes = [
        ...(deDia ? [t('map.spot.daytime')] : []),
        ...(index.foscorEstimada ? [t('map.spot.estimated')] : []),
      ];
      return {
        kind: 'result',
        index: deDia ? null : { valor: index.valor, franja: index.franja },
        at: t('map.spot.at', { time: localTime(index.hora) }),
        notes,
      };
    }
    return { kind: 'loading', label: t('map.spot.loading') };
  })();

  // No s'ofereix proposar un lloc que l'API rebutjaria: fora de la caixa de Catalunya (Saragossa, el
  // mar…) o quan `/visibilitat` ja ha dit que és fora del contorn de l'ICGC (Andorra…).
  const outside =
    !isInCataloniaBox(spot.lat, spot.lon) ||
    (query.error instanceof ApiError && query.error.code === 'fora_de_catalunya');
  const actions = outside
    ? []
    : [
        {
          label: t('map.spot.propose'),
          // Només el lloc, sense arrodonir; l'índex no es desa amb la proposta (HU28, TG-215).
          onPress: () =>
            router.push({
              pathname: '/proposa-punt',
              params: { lat: String(spot.lat), lon: String(spot.lon) },
            }),
        },
      ];

  return {
    spot,
    card: {
      title: t('map.spot.title'),
      notCatalog: nearest
        ? t('map.spot.nearCatalog', {
            km: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(
              nearest.km,
            ),
            name: nearest.name,
          })
        : t('map.spot.notCatalog'),
      coords: t('map.spot.coords', { lat: coord.format(spot.lat), lon: coord.format(spot.lon) }),
      travel: !travel
        ? null
        : place?.name
          ? t('map.spot.from', { travel, place: place.name, context: elision(place.name) })
          : t('map.spot.fromHere', { travel }),
      closeLabel: t('map.pick.close'),
      onClose: clear,
      state,
      actions,
    },
    pick,
    clear,
  };
}
