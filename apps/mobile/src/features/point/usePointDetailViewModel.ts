import { useRouter } from 'expo-router';
import { Alert, Linking, Platform } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DireccioHoritzo } from '@talaia/shared';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/core/api/httpClient';
import { originBack, type OriginKey } from '@/core/navigation/origin';
import { nightStyle } from '@/features/map/style/nightStyle';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';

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

export function usePointDetailViewModel(
  pointId: string,
  unavailableDate?: string,
  from: OriginKey = 'explora',
) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentHour = useCurrentHour();
  const query = usePointDetailQuery(pointId);
  const breakdown = usePointBreakdownQuery(pointId, !unavailableDate);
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
    bestPeriod,
    bestWindow,
    indexIsNow,
    indexTimestamp,
    clockFormatter,
    dateTimeFormatter,
  } = useIndexHours(
    unavailableDate ? undefined : breakdown.data?.hores,
    point?.indexActual?.hora,
    currentHour,
  );
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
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
  const daytime = !unavailableDate && point?.indexActual?.factors.sol === 0;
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
    currentIndex: daytime || unavailableDate ? null : (point?.indexActual ?? null),
    currentLevel: daytime
      ? t('point.daytime')
      : !unavailableDate && point?.indexActual
        ? t(`index.level.${point.indexActual.franja}`)
        : undefined,
    currentLabel: unavailableDate
      ? t('point.checkLater')
      : daytime
        ? t('point.daytimeHint')
        : currentLabel,
    noIndex: t('point.noIndex'),
    bestWindow,
    altitude,
    altitudeTag: t('point.altitudeTag', { value: altitude }),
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
    createPlanLabel: t('point.createPlan'),
    observationLabel: t('observation.open'),
    openObservation: () =>
      router.push({ pathname: '/observacio', params: { puntId: pointId, nom: point?.nom ?? '' } }),
    openDirections,
    // El pla surt amb la millor franja de la nit com a hora de sortida, si n'hi ha (TG-157).
    createPlan: () =>
      router.push({
        pathname: '/pla/nou',
        params: {
          puntId: pointId,
          ...(bestPeriod ? { inici: bestPeriod.start, fi: bestPeriod.end } : {}),
        },
      }),
    hoursLabel: t('point.tonight'),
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
