import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import { askForLocation, useCurrentPlaceQuery } from '@/features/explore/locationRepository';

import { directionsUrl } from './pointModel';
import { fetchPointRoutes, pointKeys, usePointRoutesQuery } from './pointRepository';

export function usePointDirections(pointId: string, point?: { lat: number; lon: number }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const currentPlace = useCurrentPlaceQuery(false);
  const origin = currentPlace.data?.status === 'ready' ? currentPlace.data.place : undefined;
  const [routeDeparture, setRouteDeparture] = useState<string>();
  const routes = usePointRoutesQuery(pointId, point ? origin : undefined, routeDeparture);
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
      const location = (await askForLocation(currentPlace.refetch)).data;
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
  return {
    routeAlternatives: routes.data?.estat === 'disponible' ? routes.data.alternatives : [],
    routeDeparture,
    setRouteDeparture,
    routesLoading: routes.isFetching,
    routesError: routes.isError,
    routeOptionsVisible,
    closeRouteOptions: () => setRouteOptionsVisible(false),
    openingDirections,
    openMaps,
    openDirections,
  };
}
