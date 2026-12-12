import type { Esdeveniment, ResumRegistreObservacio } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, View } from 'react-native';

import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { linkHitSlop, radii, sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useAchievements } from '@/features/achievements/useAchievements';
import { AchievementIcon } from '@/features/achievements/AchievementIcon';
import { eventTypeLabelKey } from '@/features/calendar/phenomenonAppearance';
import { useEventQuery } from '@/features/event/eventRepository';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { observationPlace } from './observationPlace';
import { OBSERVATIONS_KEY } from './observationKeys';
import { observationsRepository } from './observationsRepository';

const historyIcon = require('@/assets/images/calendar/history.svg');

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
                place: observationPlace(observation).nom,
              })
            : observationPlace(observation).nom}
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
    queryKey: [...OBSERVATIONS_KEY, user?.id, i18n.resolvedLanguage],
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
  const places = new Set(observations.map((observation) => observationPlace(observation).id)).size;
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
      {history && query.isPending ? (
        <Skeleton height={sizes.calendarEvent} radius="md" />
      ) : history && query.isError ? (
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
                accessibilityLabel={t('observationHistory.openDetail', {
                  place: observationPlace(item).nom,
                })}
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
              {
                value: query.isPending || query.isError ? '—' : nights,
                label: t('observationHistory.nights'),
              },
              {
                value: query.isPending || query.isError ? '—' : places,
                label: t('observationHistory.places'),
              },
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
              title={t('achievements.error')}
              action={{
                label: t('profile.retry'),
                onPress: () => {
                  void refetchTrophies();
                  void refetchBadges();
                },
              }}
            />
          ) : null}
          <View style={styles.sectionHeader}>
            <AppText variant="label" accessibilityRole="header">
              {t('achievements.trophies')}
            </AppText>
            <PressableScale
              accessibilityLabel={t('achievements.trophies')}
              onPress={() => router.push('/trofeus')}
              hitSlop={linkHitSlop}
            >
              <AppText variant="link" color="far">
                {t('achievements.viewAll')}
              </AppText>
            </PressableScale>
          </View>
          {achievements.trophies.data?.length ? (
            <View style={styles.previewRow}>
              {[...achievements.trophies.data]
                .filter((trophy) => trophy.nivellSeguent !== null)
                .sort((a, b) => {
                  const ratio = (item: typeof a) =>
                    item.objectiu > 0 ? Math.min(1, Math.max(0, item.progres / item.objectiu)) : 0;
                  return ratio(b) - ratio(a);
                })
                .slice(0, 3)
                .map((trophy) => (
                  <PressableScale
                    key={trophy.codi}
                    accessibilityLabel={`${trophy.nom}, ${t(trophy.nivellAssolit === 0 ? 'achievements.notStarted' : 'achievements.level', { level: trophy.nivellAssolit })}, ${t('achievements.progressAccessible', { count: trophy.progres, target: trophy.objectiu })}`}
                    onPress={() => router.push('/trofeus')}
                    style={styles.previewCard}
                  >
                    <AchievementIcon
                      name={trophy.icona}
                      progress={trophy.objectiu > 0 ? trophy.progres / trophy.objectiu : 0}
                      completed={trophy.nivellSeguent === null}
                    />
                    <AppText variant="tag" style={styles.previewName}>
                      {trophy.nom}
                    </AppText>
                    <AppText variant="caption" color="boira">
                      {trophy.progres} / {trophy.objectiu}
                    </AppText>
                  </PressableScale>
                ))}
            </View>
          ) : null}
          <View style={styles.sectionHeader}>
            <AppText variant="label" accessibilityRole="header">
              {t('achievements.badges')}
              {achievements.badges.data
                ? ` · ${achievements.badges.data.descobertes} / ${achievements.badges.data.total}`
                : ''}
            </AppText>
            <PressableScale
              accessibilityLabel={t('achievements.badges')}
              onPress={() => router.push('/insignies')}
              hitSlop={linkHitSlop}
            >
              <AppText variant="link" color="far">
                {t('achievements.viewAll')}
              </AppText>
            </PressableScale>
          </View>
          {achievements.badges.data && achievements.badges.data.total > 0 ? (
            <View style={styles.previewRow}>
              {achievements.badges.data.insignies.slice(0, 4).map((badge) => (
                <PressableScale
                  key={badge.codi}
                  accessibilityLabel={badge.nom}
                  onPress={() => router.push('/insignies')}
                >
                  <AchievementIcon name={badge.icona} size={sizes.touch} />
                </PressableScale>
              ))}
              {achievements.badges.data.total >
              Math.min(4, achievements.badges.data.insignies.length) ? (
                <PressableScale
                  accessibilityLabel={t('achievements.remainingBadges', {
                    count:
                      achievements.badges.data.total -
                      Math.min(4, achievements.badges.data.insignies.length),
                  })}
                  onPress={() => router.push('/insignies')}
                  style={styles.remainingBadges}
                >
                  <AppText variant="tag" color="boira">
                    +
                    {achievements.badges.data.total -
                      Math.min(4, achievements.badges.data.insignies.length)}
                  </AppText>
                </PressableScale>
              ) : null}
            </View>
          ) : null}
          {query.isPending ? (
            <Skeleton height={sizes.calendarEvent} radius="md" />
          ) : query.isError ? (
            <StateMessage
              title={t('observationHistory.error')}
              action={{ label: t('profile.retry'), onPress: () => void query.refetch() }}
            />
          ) : observations[0] ? (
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
                accessibilityLabel={`${t('observationHistory.latest')}, ${observationPlace(observations[0]).nom}`}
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
        </ScrollView>
      )}
      <Button label={t('observationHistory.add')} onPress={() => router.push('/observacio')} />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  remainingBadges: {
    width: sizes.touch,
    height: sizes.touch,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.vora,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewRow: { flexDirection: 'row', gap: spacing.sm },
  previewCard: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
  },
  previewName: { textAlign: 'center' },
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
