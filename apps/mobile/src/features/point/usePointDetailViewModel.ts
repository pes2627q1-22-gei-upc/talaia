import { useRouter } from 'expo-router';
import { Alert, Linking, Platform } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DireccioHoritzo } from '@talaia/shared';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/core/api/httpClient';
import { originBack, type OriginKey } from '@/core/navigation/origin';
import { eventAppearance } from '@/features/calendar/phenomenonAppearance';
import { useEventQuery } from '@/features/event/eventRepository';
import {
  addDays,
  CALENDAR_DAYS,
  isNightDate,
  nightOf,
  shortNight,
} from '@/features/explore/exploreModel';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';
import { useMonthCalendarLabels } from '@/features/explore/useMonthCalendarLabels';
import { nightStyle } from '@/features/map/style/nightStyle';
import { eventFitsDay } from '@/features/plans/planModel';

import { directionsUrl, twoDigitHours } from './pointModel';
import {
  fetchPointRoutes,
  pointKeys,
  usePointBreakdownQuery,
  usePointDetailQuery,
  usePointRoutesQuery,
} from './pointRepository';
import { skyDarknessBand } from './skyDarkness';

import { useCurrentHour, useIndexHours } from './useIndexHours';

/** El que porta la ruta de la fitxa: d'on s'obre, i el fenomen i la nit que es miraven (TG-315). */
export type PointContext = {
  /** `des`: l'enrere ho diu i la barra marca aquella pestanya (ADR-0043). */
  origin?: OriginKey;
  /** `esdevenimentId`: el fenomen que es mirava. */
  eventId?: string;
  /** `data`: la nit (`YYYY-MM-DD`, el dia del vespre). Sense, aquesta nit. */
  night?: string;
  breakdownEnabled?: boolean;
};

export function usePointDetailViewModel(
  pointId: string,
  {
    origin: from = 'explora',
    eventId: initialEventId,
    night: initialNight,
    breakdownEnabled = true,
  }: PointContext = {},
) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentHour = useCurrentHour();
  const calendarLabels = useMonthCalendarLabels();
  const query = usePointDetailQuery(pointId);
  // El context viatja (ADR-0043): la fitxa calcula amb la nit d'on ve, i «Canvia» en tria una altra.
  const tonight = nightOf(new Date());
  const [chosenNight, setChosenNight] = useState<string>();
  // Una nit passada (els resultats oberts fins al matí) es torna aquesta nit.
  const routeNight = isNightDate(initialNight) && initialNight > tonight ? initialNight : tonight;
  const night = chosenNight ?? routeNight;
  const otherNight = night !== tonight;
  const [nightSheetVisible, setNightSheetVisible] = useState(false);
  const [eventId, setEventId] = useState(initialEventId?.trim() || undefined);
  const event = useEventQuery(eventId ?? '', i18n.resolvedLanguage ?? 'ca', !!eventId).data;
  const breakdown = usePointBreakdownQuery(pointId, night, breakdownEnabled);
  const currentPlace = useCurrentPlaceQuery(false);
  const origin = currentPlace.data?.status === 'ready' ? currentPlace.data.place : undefined;
  const [routeDeparture, setRouteDeparture] = useState<string | undefined>();
  const routes = usePointRoutesQuery(pointId, query.data ? origin : undefined, routeDeparture);
  const [routeOptionsVisible, setRouteOptionsVisible] = useState(false);
  const [openingDirections, setOpeningDirections] = useState(false);
  const [routeRequested, setRouteRequested] = useState(false);
  const previousDeparture = useRef(routeDeparture);
  useEffect(() => {
    if (previousDeparture.current !== routeDeparture) {
      previousDeparture.current = routeDeparture;
      if (routeRequested && routeOptionsVisible) void routes.refetch();
    }
  }, [routeDeparture, routeOptionsVisible, routeRequested, routes]);
  const point = query.data;
  const invalidId = !pointId.trim();
  const notFound =
    invalidId || (query.error instanceof ApiError && [400, 404].includes(query.error.status));
  const status = point ? 'ok' : query.isFetching ? 'loading' : notFound ? 'notFound' : 'error';
  const locale = i18n.resolvedLanguage ?? 'ca';
  const {
    hours: displayHours,
    defaultHourId,
    bestHourId,
    bestPeriod,
    bestWindow,
    indexIsNow,
    indexTimestamp,
    clockFormatter,
    dateTimeFormatter,
  } = useIndexHours(breakdown.data?.hores, point?.indexActual?.hora, currentHour);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const oneDecimal = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const routeAlternatives = routes.data?.estat === 'disponible' ? routes.data.alternatives : [];
  const openMaps = () => {
    if (!point) return;
    if (routeOptionsVisible) setRouteOptionsVisible(false);
    void Linking.openURL(directionsUrl(point.lat, point.lon, Platform.OS)).catch(() =>
      Alert.alert(t('point.mapsErrorTitle'), t('point.mapsErrorMessage')),
    );
  };
  const openDirections = async () => {
    if (!point || openingDirections) return;
    setOpeningDirections(true);
    try {
      const location = (await currentPlace.refetch()).data;
      if (location?.status !== 'ready') {
        openMaps();
        return;
      }
      const place = location.place;
      const result = await queryClient.fetchQuery({
        queryKey: pointKeys.routes(pointId, place.lat, place.lon, routeDeparture),
        queryFn: ({ signal }) => fetchPointRoutes(pointId, place, routeDeparture, signal),
        staleTime: 0,
        retry: (count, error) => error instanceof ApiError && error.status === 429 && count < 1,
        retryDelay: 5_000,
      });
      if (result.estat === 'disponible' && result.alternatives.length > 0) {
        setRouteRequested(true);
        setRouteOptionsVisible(true);
      } else {
        openMaps();
      }
    } catch {
      openMaps();
    } finally {
      setOpeningDirections(false);
    }
  };
  const changeRouteDeparture = (departure?: string) => {
    setRouteDeparture(departure);
  };
  const altitude =
    point?.altitud == null
      ? t('point.unavailable')
      : t('point.metres', { value: number.format(point.altitud) });
  const directionLabels: Record<DireccioHoritzo, string> = {
    N: t('point.directionN'),
    NE: t('point.directionNE'),
    E: t('point.directionE'),
    SE: t('point.directionSE'),
    S: t('point.directionS'),
    SW: t('point.directionSW'),
    W: t('point.directionW'),
    NW: t('point.directionNW'),
  };
  const horizonDirections = point?.horitzoObert?.map((direction) => {
    return directionLabels[direction];
  });
  const horizonList = horizonDirections?.length
    ? horizonDirections.length === 1
      ? horizonDirections[0]
      : `${horizonDirections.slice(0, -1).join(', ')} ${t('point.listAnd')} ${horizonDirections.at(-1)}`
    : undefined;
  // «d'ara» només si l'índex és de l'hora en curs. Si un refresc falla, o encara no ha arribat el de
  // l'hora nova (al minut 5), la fitxa conserva l'índex antic i en diu el dia i l'hora.
  const currentLabel = !Number.isFinite(indexTimestamp)
    ? t('point.currentIndex')
    : indexIsNow
      ? t('point.indexNow', { time: twoDigitHours(clockFormatter.format(indexTimestamp)) })
      : t('point.indexAt', { time: twoDigitHours(dateTimeFormatter.format(indexTimestamp)) });
  // De dia, el Sol anul·la l'índex (ADR-0018): no és que estigui tapat, és que no és de nit.
  const daytime = !otherNight && point?.indexActual?.factors.sol === 0;
  // Una altra nit no ensenya mai l'índex d'ara (TG-295): la targeta en dona la millor hora.
  const nightBest = otherNight
    ? breakdown.data?.hores.find((entry) => entry.hora === bestHourId)
    : undefined;
  const unavailable = otherNight && breakdown.isSuccess && displayHours.length === 0;
  const nightLabel = shortNight(t, night);
  const contextLabel = event
    ? t('point.context.event', { event: event.nom, date: nightLabel })
    : t('point.context.night', { date: nightLabel });
  const chooseNight = (date: string) => {
    setChosenNight(date);
    // Un fenomen que no toca la nit nova es treu, com al pla.
    if (event && !eventFitsDay(event, date)) setEventId(undefined);
    setNightSheetVisible(false);
  };
  return {
    status,
    title: point?.nom ?? t('point.title'),
    municipality: point?.municipi,
    coordinates: point ? { lat: point.lat, lon: point.lon } : undefined,
    mapLabel: t('point.mapA11y', { name: point?.nom }),
    mapCreditsLabel: t('point.mapCredits'),
    back: originBack(from, t),
    mapStyle: nightStyle,
    mapUnavailable: t('point.mapUnavailable'),
    daytime,
    unavailable,
    indexLoading: otherNight && breakdown.isPending,
    currentIndex: otherNight ? (nightBest ?? null) : daytime ? null : (point?.indexActual ?? null),
    currentLevel: otherNight
      ? nightBest && t(`index.level.${nightBest.franja}`)
      : daytime
        ? t('point.daytime')
        : point?.indexActual
          ? t(`index.level.${point.indexActual.franja}`)
          : undefined,
    currentLabel: unavailable
      ? t('point.checkLater')
      : otherNight
        ? nightBest
          ? t('point.indexAt', {
              time: twoDigitHours(dateTimeFormatter.format(Date.parse(nightBest.hora))),
            })
          : undefined
        : daytime
          ? t('point.daytimeHint')
          : currentLabel,
    noIndex: t('point.noIndex'),
    bestWindow,
    bestWindowKey: otherNight ? ('point.bestHourNight' as const) : ('point.bestHour' as const),
    /** La càpsula de sota el títol (pantalla 11): el fenomen i la nit, i «Canvia». */
    context: {
      icon: event ? eventAppearance(event).icon : null,
      label: contextLabel,
      changeLabel: t('point.context.change'),
      accessibilityLabel: t('point.context.a11y', { label: contextLabel }),
      onPress: () => setNightSheetVisible(true),
    },
    nightSheet: {
      visible: nightSheetVisible,
      title: t('explore.calendar.title'),
      closeLabel: t('explore.calendar.close'),
      onClose: () => setNightSheetVisible(false),
      value: night,
      today: tonight,
      min: tonight,
      max: addDays(tonight, CALENDAR_DAYS),
      ...calendarLabels,
      onChange: chooseNight,
    },
    altitude,
    altitudeTag: t('point.altitudeTag', { value: altitude }),
    rating: point?.valoracio
      ? {
          label: t('point.rating', {
            value: oneDecimal.format(point.valoracio.mitjana),
            count: point.valoracio.total,
          }),
          accessibilityLabel: t('point.ratingA11y', {
            value: oneDecimal.format(point.valoracio.mitjana),
            count: point.valoracio.total,
          }),
        }
      : { label: t('point.noRatings'), accessibilityLabel: t('point.noRatings') },
    routeAlternatives,
    routeDeparture,
    setRouteDeparture: changeRouteDeparture,
    routesLoading: routes.isFetching,
    routesError: routes.isError,
    routeOptionsVisible,
    closeRouteOptions: () => setRouteOptionsVisible(false),
    openingDirections,
    openMaps,
    skyDarkness:
      point?.sqm == null || !Number.isFinite(point.sqm)
        ? undefined
        : t('point.sqmValue', {
            value: point.sqm.toLocaleString(locale, { maximumFractionDigits: 2 }),
          }),
    skyDarknessLabel: t('point.sqmLabel'),
    skyDarknessQuality:
      point?.sqm == null || !Number.isFinite(point.sqm)
        ? undefined
        : t(`point.sqmQuality.${skyDarknessBand(point.sqm)}`),
    skyDarknessHint: t('point.sqmHint'),
    pointInfoLabel: t('point.info'),
    horizonLabel: t('point.openHorizon'),
    horizon: horizonList ? t('point.openHorizonValue', { directions: horizonList }) : undefined,
    descriptionLabel: t('point.description'),
    description: point?.descripcio?.trim(),
    accessibilityLabel: t('point.accessibility'),
    accessibility: point?.accessibilitat?.trim(),
    directionsLabel: t('point.directions'),
    createPlanLabel: t('point.planNight'),
    observationLabel: t('observation.open'),
    openObservation: () =>
      router.push({ pathname: '/observacio', params: { puntId: pointId, nom: point?.nom ?? '' } }),
    openDirections,
    // El pla surt amb la nit i el fenomen de la fitxa, i la millor franja si n'hi ha (TG-157, TG-315).
    createPlan: () =>
      router.push({
        pathname: '/pla/nou',
        params: {
          puntId: pointId,
          data: night,
          ...(eventId ? { esdevenimentId: eventId } : {}),
          ...(bestPeriod ? { inici: bestPeriod.start, fi: bestPeriod.end } : {}),
        },
      }),
    hoursLabel: otherNight ? t('point.nightOf', { date: nightLabel }) : t('point.tonight'),
    // Què vol dir l'índex i que les hores es poden tocar (troballes 4 i 8 de TG-264).
    indexExplanation: t('point.indexExplanation'),
    hoursTapHint: t('point.hoursTapHint'),
    hourA11yHint: t('point.hourA11yHint'),
    timezoneLabel: t('point.timezone'),
    noHours: t('point.noHours'),
    hours: displayHours,
    defaultHourId,
    hoursLoading: breakdown.isPending,
    hoursError: breakdown.isError && !breakdown.data ? t('point.hoursError') : undefined,
    errorTitle: notFound ? t('point.notFoundTitle') : t('point.errorTitle'),
    errorMessage: notFound ? t('point.notFoundMessage') : t('point.errorMessage'),
    staleMessage: point && query.isError ? t('point.refreshError') : undefined,
    retryLabel: t('point.retry'),
    refreshing: query.isFetching,
    retry: () => {
      if (invalidId) return;
      void query.refetch();
      void breakdown.refetch();
    },
  };
}
