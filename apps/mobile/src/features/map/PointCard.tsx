import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { FavoriteButton } from '@/features/point/FavoriteButton';
import { RouteOptionsModal } from '@/features/point/RouteOptionsModal';
import { usePointDirections } from '@/features/point/usePointDirections';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';
import { PressableScale } from '@/shared/ui/PressableScale';
import { svgIcon } from '@/shared/ui/svgIcon';

import { pointConditions } from './pointConditions';
import type { useMapViewModel } from './useMapViewModel';

type Card = NonNullable<ReturnType<typeof useMapViewModel>['selectedPoint']>;

export function PointCard({ card }: { card: Card }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const { point, data, phenomenon } = card;
  const [lon, lat] = point.geometry.coordinates;
  const directions = usePointDirections(point.properties.id, { lat, lon });
  const conditions = data && !phenomenon ? pointConditions(data.condicions, t) : null;
  const index = phenomenon ? data?.index : null;
  const time =
    card.hour === undefined
      ? undefined
      : new Intl.DateTimeFormat(i18n.resolvedLanguage ?? 'ca', {
          timeZone: 'Europe/Madrid',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(card.hour * 60 * 60 * 1000);
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.header}>
        <View style={styles.title}>
          <AppText variant="heading" accessibilityRole="header">
            {point.properties.nom}
          </AppText>
          <AppText variant="small" color="boira">
            {t('map.pointCard.subtitle', { municipality: point.properties.municipi })}
          </AppText>
        </View>
        <FavoriteButton key={point.properties.id} pointId={point.properties.id} />
        <PressableScale
          onPress={card.close}
          accessibilityRole="button"
          accessibilityLabel={t('map.pick.close')}
          style={styles.close}
        >
          <AppText variant="heading">×</AppText>
        </PressableScale>
      </View>
      <ScrollView style={{ maxHeight: height * 0.4 }} contentContainerStyle={styles.content}>
        <AppText variant="label">
          {phenomenon ? t(`explore.goals.${phenomenon}`) : t('map.pointCard.conditions')}
        </AppText>
        {time && data && (
          <AppText variant="small" color="boira">
            {t('map.pointCard.at', { time })}
          </AppText>
        )}
        {card.loading && !data ? (
          <AppText variant="small" color="boira">
            {t('map.pointsLoading')}
          </AppText>
        ) : card.error && !data ? (
          <View>
            <AppText variant="small" color="boira">
              {t('map.pointCard.unavailable')}
            </AppText>
            <Button variant="text" label={t('map.retry')} onPress={card.retry} />
          </View>
        ) : phenomenon ? (
          index && index.actiu !== false ? (
            <IndexIndicator index={index} withScale />
          ) : (
            <AppText variant="small" color="boira">
              {t(index ? 'map.pointCard.inactive' : 'index.unavailable')}
            </AppText>
          )
        ) : conditions ? (
          <>
            <View style={styles.factors}>
              {conditions.rows.map((row) => {
                const circumference = 2 * Math.PI * 29;
                const ring = svgIcon(
                  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="none" stroke="${colors.vora}" stroke-width="4"/><circle cx="32" cy="32" r="29" fill="none" stroke="${colors[row.level]}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(row.value / 100) * circumference} ${circumference}" transform="rotate(-90 32 32)"/></svg>`,
                );
                return (
                  <View
                    key={row.key}
                    style={styles.factor}
                    accessible
                    accessibilityLabel={`${row.label}: ${row.value}/100. ${row.hint}${row.note ? `. ${row.note}` : ''}`}
                  >
                    <View style={styles.ring}>
                      <Image source={ring} style={styles.ringImage} accessible={false} />
                      <AppText variant="label">{row.value}</AppText>
                    </View>
                    <AppText variant="small" style={styles.center}>
                      {row.label}
                    </AppText>
                  </View>
                );
              })}
            </View>
            {conditions.humidityUnavailable && (
              <AppText variant="small" color="boira">
                {t('map.pointCard.humidityUnavailable')}
              </AppText>
            )}
            <AppText variant="small" color="boira">
              {t('map.pointCard.darknessHint')}
            </AppText>
            {conditions.rows
              .filter(
                (row) => row.note || (row.key === 'foscor' && data?.condicions?.foscorEstimada),
              )
              .map((row) => (
                <AppText key={row.key} variant="small" color="boira">
                  {row.note ?? row.hint}
                </AppText>
              ))}
          </>
        ) : (
          <AppText variant="small" color="boira">
            {t('map.pointCard.unavailable')}
          </AppText>
        )}
      </ScrollView>
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label={t('point.directions')}
          onPress={directions.openDirections}
          disabled={directions.openingDirections}
          style={styles.action}
        />
        <Button label={t('map.pointCard.open')} onPress={card.open} style={styles.action} />
      </View>
      <RouteOptionsModal
        visible={directions.routeOptionsVisible}
        alternatives={directions.routeAlternatives}
        departure={directions.routeDeparture}
        onDepartureChange={directions.setRouteDeparture}
        loading={directions.routesLoading}
        error={directions.routesError}
        onClose={directions.closeRouteOptions}
        onOpenMaps={directions.openMaps}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  title: { flex: 1, gap: spacing.xxs },
  close: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { gap: spacing.sm },
  factors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    gap: spacing.sm,
  },
  factor: { alignItems: 'center', width: sizes.rankIndex, gap: spacing.xs },
  ring: {
    width: sizes.pointMarker,
    height: sizes.pointMarker,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringImage: { position: 'absolute', width: '100%', height: '100%' },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1 },
}));
