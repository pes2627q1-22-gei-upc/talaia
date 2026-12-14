import {
  defaultNight,
  type IndexHora,
  type IndexVisibilitat,
  isInCataloniaBox,
  type MiradorPersonal,
  type ObjectiuIndex,
} from '@talaia/shared';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/core/api/httpClient';

import type { Place } from '../explore/locationRepository';
import type { IndexBreakdown } from '../point/IndexBreakdown';
import { useCurrentHour, useIndexHours } from '../point/useIndexHours';
import { elision, formatTravel, localTime } from '../recommendations/recommendationsModel';
import { useSaveViewpointViewModel } from '../viewpoints/useSaveViewpointViewModel';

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
  /**
   * `index` és `null` de dia: el Sol encara no s'ha post i l'índex no diu res del cel. `best` és la
   * millor franja de les 48 h, i `breakdown`, la previsió hora a hora amb els factors (HU52).
   */
  | {
      kind: 'result';
      index: IndexVisibilitat | null;
      at: string;
      best: { label: string; level: IndexHora['franja'] } | null;
      notes: string[];
      breakdown: ComponentProps<typeof IndexBreakdown>;
    }
  | {
      kind: 'problem';
      title: string;
      description: string;
      action: { label: string; onPress: () => void } | null;
    };

/**
 * «Desa com a mirador» (HU51, TG-311). `primary` quan el full no té cap altre botó principal (amb el
 * resultat, o amb un problema sense reintent); si no, és el secundari, al costat. Sense sessió surt
 * desactivat i amb la pista, com el cor de favorit.
 */
export type SpotSave = {
  label: string;
  onPress: () => void;
  primary: boolean;
  disabled: boolean;
  hint: string | null;
};

type SpotOptions = {
  /** Hi ha sessió: sense, no es pot desar cap mirador. */
  signedIn: boolean;
  /** Els miradors de l'usuari, per posar el nom al full quan se'n toca un. */
  viewpoints?: readonly MiradorPersonal[];
  /** El lloc amb què s'obre el mapa: el mirador triat a «Els meus miradors» (TG-312). */
  initialSpot?: SpotWithViewpoint | null;
  /** El fenomen del xip del mapa: l'índex del lloc és el seu (TG-341). Sense, el cel estrellat. */
  goal?: ObjectiuIndex | null;
};

type SpotWithViewpoint = Spot & { viewpointId?: string };

/** Sense opcions: sense sessió (no es pot desar cap mirador). */
const NO_SESSION: SpotOptions = { signedIn: false };

/**
 * Un lloc qualsevol tocat al mapa (HU05; full 10, HU52): l'índex de l'hora en curs i la previsió de
 * les 48 h següents, hora a hora i amb els factors, com a la fitxa d'un punt. L'índex no es demana
 * fins que l'usuari prem «Calcula l'índex aquí»: cada consulta nova compta per al límit horari de
 * l'API (20 per client), i totes les hores en són una de sola.
 */
export function useMapSpot(
  place: Place | null,
  points?: MapPoints,
  { signedIn, viewpoints = [], initialSpot = null, goal = null }: SpotOptions = NO_SESSION,
) {
  const { t, i18n } = useTranslation();
  // `viewpointId`: el lloc és un mirador de l'usuari (tocat al mapa, acabat de desar o obert des
  // d'«Els meus miradors»).
  const [spot, setSpot] = useState<SpotWithViewpoint | null>(initialSpot);
  const [justSaved, setJustSaved] = useState(false);
  const saver = useSaveViewpointViewModel((mirador) => {
    setSpot((current) => current && { ...current, viewpointId: mirador.id });
    setJustSaved(true);
  });
  const [requested, setRequested] = useState(false);
  const fenomen = goal && goal !== 'cel_estrellat' ? goal : undefined;
  const query = useVisibilityQuery(requested ? spot : null, fenomen);
  const currentHour = useCurrentHour();
  const entries = useMemo(
    () => (query.data ? [query.data.index, ...(query.data.properesHores ?? [])] : undefined),
    [query.data],
  );
  const forecast = useIndexHours(entries, query.data?.index.hora, currentHour, {
    dayLabels: true,
    // La posta, la sortida i l'eclipsi no tenen factor Sol: el seu `sol` és la condició (TG-341).
    hideSun: fenomen === 'posta_sol' || fenomen === 'sortida_sol' || fenomen === 'eclipsi',
  });

  const pick = useCallback((lat: number, lon: number, viewpointId?: string) => {
    setSpot({ lat, lon, ...(viewpointId ? { viewpointId } : {}) });
    setRequested(false);
    setJustSaved(false);
  }, []);
  /** Un mirador tocat al mapa obre el mateix full amb el seu nom. */
  const pickViewpoint = (id: string) => {
    const mirador = viewpoints.find((item) => item.id === id);
    if (!mirador) return;
    setSpot({ lat: mirador.lat, lon: mirador.lon, viewpointId: mirador.id });
    setRequested(false);
    setJustSaved(false);
  };
  // Estable: el mapa la crida en tornar d'una proposta enviada (TG-215).
  const clear = useCallback(() => {
    setSpot(null);
    setRequested(false);
    setJustSaved(false);
  }, []);

  if (!spot) {
    return { spot: null, card: null, pick, pickViewpoint, clear, saveSheet: saver.sheet };
  }
  // Si s'ha esborrat (TG-312) o encara no ha arribat la llista, és un lloc qualsevol.
  const viewpoint = spot.viewpointId
    ? viewpoints.find((item) => item.id === spot.viewpointId)
    : undefined;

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
      // Amb un fenomen, el que compta és si passa ara (la posta passa de dia), no si és de dia.
      const hidden = fenomen ? index.factors.sol === 0 : deDia;
      const notes = [
        ...(hidden ? [t(fenomen ? 'map.spot.inactive' : 'map.spot.daytime')] : []),
        ...(index.foscorEstimada ? [t('map.spot.estimated')] : []),
      ];
      const { bestPeriod, bestWindow } = forecast;
      // Amb 48 h, la millor franja pot ser la nit de demà: llavors ho diu.
      const bestNight = bestPeriod && defaultNight(new Date(bestPeriod.start));
      return {
        kind: 'result',
        index: hidden ? null : { valor: index.valor, franja: index.franja },
        at: t('map.spot.at', { time: localTime(index.hora) }),
        best:
          bestPeriod && bestWindow && bestNight
            ? {
                label: t('map.spot.best', {
                  ...bestWindow,
                  night: forecast.nightLabel(bestNight),
                  context: bestNight === defaultNight() ? undefined : 'night',
                }),
                level: forecast.hours.find((hour) => hour.id === bestPeriod.start)?.level ?? 'ras',
              }
            : null,
        notes,
        breakdown: {
          hours: forecast.hours,
          defaultHourId: forecast.defaultHourId,
          hoursLabel: t('map.spot.hours'),
          timezoneLabel: t('point.timezone'),
          noHours: t('map.spot.noHours'),
          indexExplanation: t('point.indexExplanation'),
          hoursTapHint: t('point.hoursTapHint'),
          hourA11yHint: t('point.hourA11yHint'),
          // Les hores arriben amb l'índex: si la consulta falla, la targeta ja ho diu.
          hoursLoading: false,
          hoursError: undefined,
          retryLabel: t('map.retry'),
          retry: () => void query.refetch(),
        },
      };
    }
    return { kind: 'loading', label: t('map.spot.loading') };
  })();

  // No s'ofereix proposar un lloc que l'API rebutjaria: fora de la caixa de Catalunya (Saragossa, el
  // mar…) o quan `/visibilitat` ja ha dit que és fora del contorn de l'ICGC (Andorra…).
  const outside =
    !isInCataloniaBox(spot.lat, spot.lon) ||
    (query.error instanceof ApiError && query.error.code === 'fora_de_catalunya');
  // Un mirador no es torna a desar; reanomenar-lo o esborrar-lo és a «Els meus miradors» (TG-312).
  const save: SpotSave | null =
    outside || viewpoint
      ? null
      : {
          label: t('map.spot.save'),
          onPress: () => saver.open({ lat: spot.lat, lon: spot.lon }),
          primary: state.kind === 'result' || (state.kind === 'problem' && !state.action),
          disabled: !signedIn,
          hint: signedIn ? null : t('map.spot.saveLogin'),
        };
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
      title: viewpoint?.nom ?? t('map.spot.title'),
      notCatalog: viewpoint
        ? t(justSaved ? 'map.spot.viewpointSaved' : 'map.spot.viewpoint')
        : nearest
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
      save,
      actions,
    },
    pick,
    pickViewpoint,
    clear,
    saveSheet: saver.sheet,
  };
}
