import type { FamiliaTrofeu, InsigniaDescoberta } from '@talaia/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { AchievementIcon } from './AchievementIcon';
import { trophyUnitKey } from './achievementPresentation';
import { useAchievements } from './useAchievements';

export function AchievementsScreen({ kind }: { kind: 'trophies' | 'badges' }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const { user } = useAuthViewModel();
  const { trophies, badges } = useAchievements(user?.id, i18n.resolvedLanguage ?? 'ca');
  const [selectedTrophy, setSelectedTrophy] = useState<FamiliaTrofeu | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<InsigniaDescoberta | null>(null);
  const isTrophies = kind === 'trophies';
  const query = isTrophies ? trophies : badges;
  const targetLabel = (trophy: FamiliaTrofeu, count: number) =>
    t(`achievements.units.${trophyUnitKey(trophy.codi)}`, { count });
  const trophyGroups = [
    {
      key: 'inProgress',
      items:
        trophies.data?.filter((item) => item.nivellAssolit > 0 && item.nivellSeguent !== null) ??
        [],
    },
    { key: 'completed', items: trophies.data?.filter((item) => item.nivellSeguent === null) ?? [] },
    {
      key: 'notStarted',
      items:
        trophies.data?.filter((item) => item.nivellAssolit === 0 && item.nivellSeguent !== null) ??
        [],
    },
  ] as const;

  return (
    <Screen
      title={t(isTrophies ? 'achievements.trophies' : 'achievements.badges')}
      back={{ to: t('achievements.observationsBack'), fallback: '/observacions' }}
      footer={<StackTabBar fallback="perfil" />}
    >
      {query.isPending ? (
        <Skeleton height={sizes.calendarEvent} radius="md" />
      ) : query.isError ? (
        <StateMessage
          title={t('achievements.error')}
          action={{ label: t('profile.retry'), onPress: () => void query.refetch() }}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {isTrophies ? (
            <>
              <View style={styles.summary}>
                <AppText variant="indexLg" color="far">
                  {trophies.data?.reduce(
                    (sum, item) => sum + item.nivells.filter((level) => level.assolit).length,
                    0,
                  )}
                </AppText>
                <AppText variant="small" color="boira" style={styles.grow}>
                  {t('achievements.levelSummary', {
                    total: trophies.data?.reduce((sum, item) => sum + item.nivells.length, 0),
                    started: trophies.data?.filter((item) => item.nivellAssolit > 0).length,
                    families: trophies.data?.length,
                  })}
                </AppText>
              </View>
              {trophyGroups.map((group) =>
                group.items.length ? (
                  <View key={group.key} style={styles.group}>
                    <AppText variant="label" color="boira">
                      {t(`achievements.${group.key}`)}
                    </AppText>
                    <View style={styles.card}>
                      {group.items.map((trophy, index) => (
                        <PressableScale
                          key={trophy.codi}
                          onPress={() => setSelectedTrophy(trophy)}
                          accessibilityLabel={`${trophy.nom}, ${t(trophy.nivellSeguent === null ? 'achievements.completed' : trophy.nivellAssolit === 0 ? 'achievements.notStarted' : 'achievements.level', { level: trophy.nivellAssolit })}, ${t('achievements.progressAccessible', { count: trophy.progres, target: trophy.objectiu })}`}
                          style={[
                            styles.trophyRow,
                            index > 0 && styles.divider,
                            trophy.nivellAssolit === 0 && styles.notStarted,
                          ]}
                        >
                          <View style={styles.header}>
                            <AchievementIcon
                              name={trophy.icona}
                              size={sizes.touch}
                              progress={trophy.objectiu > 0 ? trophy.progres / trophy.objectiu : 0}
                              completed={trophy.nivellSeguent === null}
                            />
                            <View style={styles.grow}>
                              <AppText variant="label">{trophy.nom}</AppText>
                              <AppText variant="small" color="boira">
                                {t(
                                  trophy.nivellSeguent === null
                                    ? 'achievements.completed'
                                    : trophy.nivellAssolit === 0
                                      ? 'achievements.notStarted'
                                      : 'achievements.level',
                                  { level: trophy.nivellAssolit, total: trophy.nivells.length },
                                )}{' '}
                                · {trophy.progres} / {trophy.objectiu}
                              </AppText>
                            </View>
                          </View>
                        </PressableScale>
                      ))}
                    </View>
                  </View>
                ) : null,
              )}
            </>
          ) : (
            <>
              <View
                style={styles.summary}
                accessible
                accessibilityLabel={t('achievements.discovered', {
                  count: badges.data?.descobertes,
                  total: badges.data?.total,
                })}
              >
                <AppText variant="indexLg" color="far">
                  {badges.data?.descobertes}
                </AppText>
                <AppText variant="small" color="boira" style={styles.grow}>
                  {t('achievements.badgeSummary', {
                    count: badges.data?.descobertes,
                    total: badges.data?.total,
                  })}
                </AppText>
              </View>
              {badges.data ? (
                <View style={styles.grid}>
                  {badges.data.insignies.map((badge) => (
                    <PressableScale
                      key={badge.codi}
                      onPress={() => setSelectedBadge(badge)}
                      accessibilityLabel={badge.nom}
                      style={styles.badge}
                    >
                      <AchievementIcon name={badge.icona} />
                      <AppText variant="tag" style={styles.center}>
                        {badge.nom}
                      </AppText>
                    </PressableScale>
                  ))}
                  {Array.from(
                    { length: Math.max(0, badges.data.total - badges.data.descobertes) },
                    (_, index) => (
                      <View
                        key={`hidden-${index}`}
                        style={[styles.badge, styles.hiddenBadge]}
                        accessible
                        accessibilityLabel={t('achievements.undiscovered')}
                      >
                        <View style={styles.hiddenIcon}>
                          <AppText variant="heading" color="boira">
                            ?
                          </AppText>
                        </View>
                        <AppText variant="caption" color="boira" style={styles.center}>
                          {t('achievements.undiscovered')}
                        </AppText>
                      </View>
                    ),
                  )}
                </View>
              ) : (
                <StateMessage title={t('achievements.empty')} />
              )}
            </>
          )}
        </ScrollView>
      )}
      <Sheet
        visible={!!selectedTrophy}
        onClose={() => setSelectedTrophy(null)}
        title={selectedTrophy?.nom ?? ''}
        header={
          selectedTrophy ? (
            <View style={styles.header}>
              <AchievementIcon
                name={selectedTrophy.icona}
                size={sizes.hourlyChart}
                progress={
                  selectedTrophy.objectiu > 0 ? selectedTrophy.progres / selectedTrophy.objectiu : 0
                }
                completed={selectedTrophy.nivellSeguent === null}
              />
              <View style={styles.grow}>
                <AppText variant="title" accessibilityRole="header">
                  {selectedTrophy.nom}
                </AppText>
                <AppText variant="small" color="boira">
                  {selectedTrophy.descripcio}
                </AppText>
              </View>
            </View>
          ) : undefined
        }
        closeLabel={t('achievements.close')}
        headerAction={
          <PressableScale
            style={styles.close}
            onPress={() => setSelectedTrophy(null)}
            accessibilityLabel={t('achievements.close')}
          >
            <AppText variant="heading">×</AppText>
          </PressableScale>
        }
      >
        {selectedTrophy ? (
          <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailContent}>
            <View style={styles.summary}>
              <AppText variant="indexLg" color="far">
                {selectedTrophy.progres}
              </AppText>
              <AppText variant="small" color="boira">
                {t('achievements.outOf', {
                  target: targetLabel(selectedTrophy, selectedTrophy.objectiu),
                })}
              </AppText>
            </View>
            <AppText variant="label" color="boira">
              {t('achievements.levels')}
            </AppText>
            <View>
              {selectedTrophy.nivells.map((level, index) => (
                <View
                  key={level.nivell}
                  style={styles.levelRow}
                  accessible
                  accessibilityLabel={`${t('achievements.levelTarget', { level: level.nivell, target: level.objectiu })}, ${t(level.assolit ? 'achievements.achieved' : 'achievements.pending')}`}
                >
                  <View style={styles.timeline}>
                    {index < selectedTrophy.nivells.length - 1 ? (
                      <View style={styles.connector} />
                    ) : null}
                    <View
                      style={[
                        styles.levelDot,
                        level.assolit && styles.achievedDot,
                        level.nivell === selectedTrophy.nivellAssolit && styles.currentDot,
                        level.nivell === selectedTrophy.nivellSeguent && styles.nextDot,
                      ]}
                    >
                      <AppText
                        variant="caption"
                        color={
                          level.nivell === selectedTrophy.nivellAssolit
                            ? 'nit'
                            : level.assolit
                              ? 'lluna'
                              : 'far'
                        }
                      >
                        {level.assolit
                          ? '✓'
                          : level.nivell === selectedTrophy.nivellSeguent
                            ? '●'
                            : ''}
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.grow}>
                    <AppText variant="tag" color={level.assolit ? 'lluna' : 'boira'}>
                      {t('achievements.level', { level: level.nivell })}
                    </AppText>
                    <AppText variant="caption" color="boira">
                      {targetLabel(selectedTrophy, level.objectiu)}
                    </AppText>
                  </View>
                  <AppText
                    variant="caption"
                    color={level.nivell === selectedTrophy.nivellAssolit ? 'far' : 'boira'}
                  >
                    {level.assolit
                      ? t('achievements.levelEarned')
                      : level.nivell === selectedTrophy.nivellSeguent
                        ? t('achievements.nextProgress', {
                            count: selectedTrophy.progres,
                            target: level.objectiu,
                          })
                        : ''}
                  </AppText>
                </View>
              ))}
            </View>
          </ScrollView>
        ) : null}
      </Sheet>
      <Sheet
        visible={!!selectedBadge}
        onClose={() => setSelectedBadge(null)}
        title={selectedBadge?.nom ?? ''}
        header={
          <AppText variant="tag" color="boira">
            {t('achievements.badgeType')}
          </AppText>
        }
        closeLabel={t('achievements.close')}
        headerAction={
          <PressableScale
            style={styles.close}
            onPress={() => setSelectedBadge(null)}
            accessibilityLabel={t('achievements.close')}
          >
            <AppText variant="heading">×</AppText>
          </PressableScale>
        }
      >
        {selectedBadge ? (
          <ScrollView style={styles.detailScroll} contentContainerStyle={styles.badgeDetail}>
            <AchievementIcon name={selectedBadge.icona} size={sizes.pointIndex} />
            <AppText variant="title" accessibilityRole="header" style={styles.center}>
              {selectedBadge.nom}
            </AppText>
            <AppText variant="body" style={styles.center}>
              {selectedBadge.descripcio}
            </AppText>
            <AppText variant="caption" color="boira">
              {t('achievements.earned', {
                date: new Date(selectedBadge.assolidaEl).toLocaleDateString(i18n.resolvedLanguage),
              })}
            </AppText>
            {selectedBadge.edicions.length ? (
              <AppText variant="small">{selectedBadge.edicions.join(', ')}</AppText>
            ) : null}
          </ScrollView>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { gap: spacing.lg, paddingBottom: spacing.lg },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  group: { gap: spacing.sm },
  notStarted: { opacity: 0.65 },
  card: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  trophyRow: { padding: spacing.ms },
  divider: { borderTopWidth: 1, borderTopColor: colors.linia },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms, flex: 1 },
  grow: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badge: {
    width: '31%',
    flexGrow: 1,
    maxWidth: '33.333%',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    paddingVertical: spacing.ms,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  hiddenBadge: { backgroundColor: colors.nit, borderStyle: 'dashed' },
  hiddenIcon: {
    width: sizes.button,
    height: sizes.button,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.vora,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailScroll: { flexShrink: 1 },
  detailContent: { gap: spacing.md, paddingBottom: spacing.xl },
  badgeDetail: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.lg,
    paddingBottom: spacing.xl,
  },
  center: { textAlign: 'center' },
  close: {
    width: sizes.touch,
    height: sizes.touch,
    borderWidth: 1,
    borderColor: colors.linia,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.ms,
    minHeight: sizes.button,
  },
  timeline: { width: sizes.icon, alignItems: 'center', alignSelf: 'stretch' },
  connector: {
    position: 'absolute',
    width: 1,
    top: sizes.icon,
    bottom: 0,
    backgroundColor: colors.vora,
  },
  levelDot: {
    width: sizes.icon,
    height: sizes.icon,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sheet,
  },
  achievedDot: { backgroundColor: colors.crep, borderColor: colors.boira },
  currentDot: { backgroundColor: colors.far, borderColor: colors.far },
  nextDot: { borderColor: colors.far },
}));
