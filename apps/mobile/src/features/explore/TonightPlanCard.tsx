import type { Pla } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { radii, spacing } from '@/core/theme/tokens';
import { distanceKm, travelMinutes } from '@/features/map/useMapSpot';
import { fetchPointRoutes, pointKeys, usePointDetailQuery } from '@/features/point/pointRepository';
import { formatTravel } from '@/features/recommendations/recommendationsModel';
import { RouteOptionsModal } from '@/features/point/RouteOptionsModal';
import { usePointDetailViewModel } from '@/features/point/usePointDetailViewModel';
import { planRow } from '@/features/plans/planModel';
import { usePlansQuery } from '@/features/plans/plansRepository';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';

import { useCurrentPlaceQuery } from './locationRepository';
import { PlanIndex } from './PlanIndex';
import { minutesUntilDeparture, tonightPlan } from './tonightPlanModel';

export function TonightPlanCard() {
  const plans = usePlansQuery('futurs');
  const [now, setNow] = useState(() => new Date());

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout>;
      const update = () => {
        setNow(new Date());
        timer = setTimeout(update, 60_000);
      };
      update();
      return () => clearTimeout(timer);
    }, []),
  );

  const plan = tonightPlan(plans.data ?? [], now);
  if (!plan) return null;
  return <TonightPlanContent plan={plan} now={now} />;
}

function TonightPlanContent({ plan, now }: { plan: Pla; now: Date }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const point = usePointDetailViewModel(plan.punt.publicat ? plan.punt.id : '');
  const detail = usePointDetailQuery(plan.punt.publicat ? plan.punt.id : '');
  const currentPlace = useCurrentPlaceQuery(false);
  const origin = currentPlace.data?.status === 'ready' ? currentPlace.data.place : undefined;
  const routes = useQuery({
    queryKey: pointKeys.routes(plan.punt.id, origin?.lat ?? 0, origin?.lon ?? 0),
    queryFn: ({ signal }) => fetchPointRoutes(plan.punt.id, origin!, undefined, signal),
    enabled: Boolean(origin && plan.punt.publicat),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const car = routes.data?.alternatives.find((route) =>
    route.trams.some((tram) => tram.mode === 'CAR'),
  );
  const estimatedMinutes =
    origin && detail.data ? travelMinutes(distanceKm(origin, detail.data)) : null;
  const travel = car
    ? t('recommendations.byCar', { travel: formatTravel(t, Math.ceil(car.duradaSegons / 60)) })
    : estimatedMinutes !== null
      ? t('explore.plans.estimatedTravel', { travel: formatTravel(t, estimatedMinutes) })
      : null;
  const row = planRow(plan, new Map());
  const title = t('explore.plans.planTitle', {
    phenomenon:
      row.phenomenon ?? t(row.eventLinked ? 'plans.list.eventUnknown' : 'plans.list.starrySky'),
    point: row.pointName,
  });
  const minutes = minutesUntilDeparture(plan, now);
  const duration = t('explore.plans.duration', {
    hours: Math.floor(minutes / 60),
    minutes: minutes % 60,
  });

  return (
    <View style={styles.card}>
      <AppText variant="small" color="far">
        {t('explore.plans.tonight')}
      </AppText>
      <AppText variant="title">{title}</AppText>
      <View style={styles.details}>
        <View style={styles.detailText}>
          <AppText variant="label">
            {minutes > 0 ? t('explore.plans.countdown', { duration }) : t('explore.plans.started')}
          </AppText>
          <AppText variant="small" color="boira">
            {t('explore.plans.at', { time: row.time })}
            {travel ? ` · ${travel}` : ''}
          </AppText>
        </View>
        <PlanIndex plan={plan} layout="side" />
      </View>
      <View style={styles.actions}>
        {point.status === 'ok' && (
          <Button
            style={styles.action}
            label={
              point.openingDirections ? t('explore.plans.loadingDirections') : point.directionsLabel
            }
            onPress={point.openDirections}
            disabled={point.openingDirections}
          />
        )}
        <Button
          style={styles.action}
          variant="secondary"
          label={t('explore.plans.open')}
          onPress={() =>
            router.push({ pathname: '/pla/[id]', params: { id: plan.id, des: 'explora' } })
          }
        />
      </View>
      <RouteOptionsModal
        backTo={t('tabs.explore')}
        visible={point.routeOptionsVisible}
        alternatives={point.routeAlternatives}
        departure={point.routeDeparture}
        onDepartureChange={point.setRouteDeparture}
        loading={point.routesLoading}
        error={point.routesError}
        onClose={point.closeRouteOptions}
        onOpenMaps={point.openMaps}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  details: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  detailText: { flex: 1, gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, paddingHorizontal: spacing.sm },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.far,
    backgroundColor: colors.crep,
  },
}));
