import type { Esdeveniment, ResumRegistreObservacio } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, View } from 'react-native';

import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useAchievements } from '@/features/achievements/useAchievements';
import { eventTypeLabelKey } from '@/features/calendar/phenomenonAppearance';
import { useEventQuery } from '@/features/event/eventRepository';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { ListCard, ListRow } from '@/shared/ui/ListRow';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { observationsRepository } from './observationsRepository';

const historyIcon = require('@/assets/images/calendar/history.svg');
const trophyIcon = require('@/assets/images/achievements/trophy.svg');
const medalIcon = require('@/assets/images/achievements/medal.svg');

function ObservationRow({
  observation,
  event,
}: {
  observation: ResumRegistreObservacio;
  event?: Esdeveniment;
}) {
  const styles = useStyles();
  const { t } = useTranslation();
  const date = new Date(observation.dataHora);
  const months = t('explore.calendar.monthsShort', { returnObjects: true }) as string[];
  return (
    <View style={styles.row}>
      <View style={styles.dateBox}>
        <AppText variant="heading">{date.getDate()}</AppText>
        <AppText variant="tag" color="boira">
          {months[date.getMonth()]}
        </AppText>
      </View>
      <View style={styles.copy}>
        <AppText variant="label">
          {event
            ? t('observationHistory.eventAtPlace', {
                event: event.nom,
                place: observation.punt.nom,
              })
            : observation.punt.nom}
        </AppText>
        <View style={styles.details}>
          <View
            style={styles.stars}
            accessible
            accessibilityLabel={t('observationHistory.rating', { rating: observation.valoracio })}
          >
            {Array.from({ length: 5 }, (_, index) => (
              <AppText key={index} variant="body" color="far">
                {index < observation.valoracio ? '★' : '☆'}
              </AppText>
            ))}
          </View>
          {event ? (
            <AppText variant="caption" color="boira">
              {' '}
              · {t(`calendar.types.${eventTypeLabelKey(event.tipus)}`)}
            </AppText>
          ) : null}
        </View>
      </View>
      {observation.miniatura ? (
        <Image
          source={{ uri: observation.miniatura }}
          style={styles.thumbnail}
          accessible={false}
        />
      ) : null}
    </View>
  );
}

function ObservationWithEvent({ observation }: { observation: ResumRegistreObservacio }) {
  const { i18n } = useTranslation();
  const event = useEventQuery(observation.esdevenimentId!, i18n.resolvedLanguage ?? 'ca');
  return <ObservationRow observation={observation} event={event.data} />;
}

export function ObservationHistoryScreen({ history = false }: { history?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuthViewModel();
  const achievements = useAchievements(
    history ? undefined : user?.id,
    i18n.resolvedLanguage ?? 'ca',
  );
  const query = useQuery({
    queryKey: ['observacions', user?.id, i18n.resolvedLanguage],
    queryFn: ({ signal }) => observationsRepository.list(signal),
    enabled: !!user,
  });
  const { refetch } = query;
  const refetchTrophies = achievements.trophies.refetch;
  const refetchBadges = achievements.badges.refetch;
  useFocusEffect(
    useCallback(() => {
      if (user) void refetch();
      if (user && !history) {
        void refetchTrophies();
        void refetchBadges();
      }
    }, [history, refetch, refetchTrophies, refetchBadges, user]),
  );
  const observations = query.data ?? [];
  const nights = new Set(observations.map((observation) => observation.nit)).size;
  const places = new Set(observations.map((observation) => observation.punt.id)).size;
  const title = history ? t('observationHistory.history') : t('profile.observations');
  return (
    <Screen
      stackedHeader
      title={title}
      back={{
        to: history ? t('profile.observations') : t('tabs.profile'),
        fallback: history ? '/observacions' : '/perfil',
      }}
      footer={<StackTabBar fallback="perfil" />}
    >
      {query.isPending ? (
        <Skeleton height={sizes.calendarEvent} radius="md" />
      ) : query.isError ? (
        <StateMessage
          fill
          title={t('observationHistory.error')}
          action={{ label: t('profile.retry'), onPress: () => void query.refetch() }}
        />
      ) : history ? (
        observations.length ? (
          <FlatList
            data={observations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <PressableScale
                onPress={() =>
                  router.push({ pathname: '/observacio-detall/[id]', params: { id: item.id } })
                }
                accessibilityLabel={t('observationHistory.openDetail', { place: item.punt.nom })}
              >
                {item.esdevenimentId ? (
                  <ObservationWithEvent observation={item} />
                ) : (
                  <ObservationRow observation={item} />
                )}
              </PressableScale>
            )}
          />
        ) : (
          <StateMessage fill title={t('observationHistory.empty')} />
        )
      ) : (
        <ScrollView style={styles.summary} contentContainerStyle={styles.summaryContent}>
          <View style={styles.stats}>
            {[
              { value: nights, label: t('observationHistory.nights') },
              { value: places, label: t('observationHistory.places') },
              { value: achievements.count ?? '—', label: t('observationHistory.achievements') },
            ].map((stat) => (
              <View key={stat.label} style={styles.stat}>
                <AppText variant="indexMd" color="far">
                  {stat.value}
                </AppText>
                <AppText variant="caption" color="boira">
                  {stat.label}
                </AppText>
              </View>
            ))}
          </View>
          {achievements.trophies.isError || achievements.badges.isError ? (
            <StateMessage
              title={t('observationHistory.achievementsError')}
              action={{
                label: t('profile.retry'),
                onPress: () => {
                  void refetchTrophies();
                  void refetchBadges();
                },
              }}
            />
          ) : null}
          {observations[0] ? (
            <>
              <View style={styles.sectionHeader}>
                <AppText variant="label" accessibilityRole="header">
                  {t('observationHistory.latest')}
                </AppText>
                <PressableScale
                  onPress={() => router.push('/historial-observacions')}
                  accessibilityLabel={t('observationHistory.all')}
                  style={styles.historyLink}
                >
                  <Image
                    source={historyIcon}
                    tintColor={colors.far}
                    style={styles.historyIcon}
                    accessible={false}
                  />
                  <AppText variant="link" color="far">
                    {t('observationHistory.all')}
                  </AppText>
                </PressableScale>
              </View>
              <PressableScale
                onPress={() =>
                  router.push({
                    pathname: '/observacio-detall/[id]',
                    params: { id: observations[0]!.id, des: 'resum' },
                  })
                }
                accessibilityLabel={`${t('observationHistory.latest')}, ${observations[0].punt.nom}`}
              >
                {observations[0].esdevenimentId ? (
                  <ObservationWithEvent observation={observations[0]} />
                ) : (
                  <ObservationRow observation={observations[0]} />
                )}
              </PressableScale>
            </>
          ) : (
            <View style={styles.emptySummary}>
              <AppText variant="small" color="boira">
                {t('observationHistory.empty')}
              </AppText>
            </View>
          )}
          <AppText variant="label" accessibilityRole="header">
            {t('achievements.section')}
          </AppText>
          <ListCard>
            <ListRow
              icon={trophyIcon}
              title={t('achievements.trophies')}
              onPress={() => router.push('/trofeus')}
            />
          </ListCard>
          <ListCard>
            <ListRow
              icon={medalIcon}
              title={t('achievements.badges')}
              onPress={() => router.push('/insignies')}
            />
          </ListCard>
        </ScrollView>
      )}
      <Button label={t('observationHistory.add')} onPress={() => router.push('/observacio')} />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  summary: { flex: 1 },
  summaryContent: { gap: spacing.md, paddingBottom: spacing.md },
  emptySummary: { paddingVertical: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
  },
  historyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touch,
  },
  historyIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  list: { gap: spacing.sm, paddingBottom: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  dateBox: {
    width: sizes.calendarDateWidth,
    height: sizes.calendarDateHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.vel,
  },
  details: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  stars: { flexDirection: 'row', gap: spacing.xxs },
  thumbnail: { width: sizes.touch, height: sizes.touch, borderRadius: radii.md },
  copy: { flex: 1, gap: spacing.xxs },
}));
