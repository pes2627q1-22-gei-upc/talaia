import type { FamiliaTrofeu, InsigniaDescoberta } from '@talaia/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { useAchievements } from './useAchievements';

const icons: Record<string, number> = {
  telescopi: require('@/assets/images/achievements/telescope.svg'),
  bruixola: require('@/assets/images/achievements/binoculars.svg'),
  punt: require('@/assets/images/explora/ubicacio.svg'),
  colleccio: require('@/assets/images/achievements/book.svg'),
  cel: require('@/assets/images/point/sparkle.svg'),
  nit: require('@/assets/images/point/moon.svg'),
  estacions: require('@/assets/images/explora/sortida-sol.svg'),
  rastre: require('@/assets/images/calendar/pluja-estels.svg'),
  coet: require('@/assets/images/achievements/rocket.svg'),
  asteroide: require('@/assets/images/achievements/asteroid.svg'),
  lluna: require('@/assets/images/point/moon.svg'),
  superlluna: require('@/assets/images/calendar/superlluna.svg'),
  sol: require('@/assets/images/point/sun.svg'),
  eclipsi: require('@/assets/images/calendar/eclipsi-solar.svg'),
  eclipsi_solar: require('@/assets/images/calendar/eclipsi-solar.svg'),
  eclipsi_llunar: require('@/assets/images/calendar/eclipsi-llunar.svg'),
  estel_fugac: require('@/assets/images/calendar/pluja-estels.svg'),
  estels: require('@/assets/images/explora/cel-estrellat.svg'),
  estrelles: require('@/assets/images/explora/cel-estrellat.svg'),
  conjuncio: require('@/assets/images/calendar/conjuncio.svg'),
  calendari: require('@/assets/images/plans/calendari.svg'),
  ubicacio: require('@/assets/images/explora/ubicacio.svg'),
};
const defaultIcon = require('@/assets/images/point/sparkle.svg');

export function AchievementIcon({ name }: { name: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.iconCircle}>
      <Image
        source={icons[name] ?? defaultIcon}
        tintColor={colors.far}
        style={styles.icon}
        accessible={false}
      />
    </View>
  );
}

function Progress({ trophy }: { trophy: FamiliaTrofeu }) {
  const styles = useStyles();
  const ratio =
    trophy.objectiu > 0 ? Math.min(1, Math.max(0, trophy.progres / trophy.objectiu)) : 0;
  return (
    <View style={styles.progressRow}>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityValue={{
          min: 0,
          max: trophy.objectiu,
          now: Math.min(trophy.progres, trophy.objectiu),
        }}
      >
        <View style={[styles.progress, { width: `${ratio * 100}%` }]} />
      </View>
      <AppText variant="tag">
        {trophy.progres} / {trophy.objectiu}
      </AppText>
    </View>
  );
}

export function AchievementsScreen({ kind }: { kind: 'trophies' | 'badges' }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const { user } = useAuthViewModel();
  const { trophies, badges } = useAchievements(user?.id, i18n.resolvedLanguage ?? 'ca');
  const [selectedTrophy, setSelectedTrophy] = useState<FamiliaTrofeu | null>(null);
  const [selectedBadge, setSelectedBadge] = useState<InsigniaDescoberta | null>(null);
  const isTrophies = kind === 'trophies';
  const query = isTrophies ? trophies : badges;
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
      back={{ to: t('profile.observations'), fallback: '/observacions' }}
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
          <AppText variant="heading">
            {t(isTrophies ? 'achievements.progressTitle' : 'achievements.collectionTitle')}
          </AppText>
          <AppText variant="small" color="boira">
            {t(isTrophies ? 'achievements.progressSubtitle' : 'achievements.collectionSubtitle')}
          </AppText>
          {isTrophies ? (
            <>
              <AppText variant="heading">
                {t('achievements.totalLevels', {
                  count: trophies.data?.reduce(
                    (sum, item) => sum + item.nivells.filter((level) => level.assolit).length,
                    0,
                  ),
                  total: trophies.data?.reduce((sum, item) => sum + item.nivells.length, 0),
                })}
              </AppText>
              {trophyGroups.map((group) =>
                group.items.length ? (
                  <View key={group.key} style={styles.group}>
                    <AppText variant="label" color="boira">
                      {t(`achievements.${group.key}`)}
                    </AppText>
                    {group.items.map((trophy) => (
                      <PressableScale
                        key={trophy.codi}
                        onPress={() => setSelectedTrophy(trophy)}
                        accessibilityLabel={`${trophy.nom}, ${t(trophy.nivellSeguent === null ? 'achievements.completed' : trophy.nivellAssolit === 0 ? 'achievements.notStarted' : 'achievements.level', { level: trophy.nivellAssolit })}, ${trophy.progres} / ${trophy.objectiu}`}
                        style={[styles.card, trophy.nivellAssolit === 0 && styles.notStarted]}
                      >
                        <View style={styles.header}>
                          <AchievementIcon name={trophy.icona} />
                          <View style={styles.grow}>
                            <AppText variant="label">{trophy.nom}</AppText>
                            <AppText variant="small" color="boira">
                              {t(
                                trophy.nivellSeguent === null
                                  ? 'achievements.completed'
                                  : trophy.nivellAssolit === 0
                                    ? 'achievements.notStarted'
                                    : 'achievements.level',
                                { level: trophy.nivellAssolit },
                              )}{' '}
                              · {trophy.progres} / {trophy.objectiu}
                            </AppText>
                          </View>
                        </View>
                        <Progress trophy={trophy} />
                      </PressableScale>
                    ))}
                  </View>
                ) : null,
              )}
            </>
          ) : (
            <>
              <AppText variant="tag" color="far">
                {t('achievements.discovered', {
                  count: badges.data?.descobertes,
                  total: badges.data?.total,
                })}
              </AppText>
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
                        style={styles.badge}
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
          <>
            <AppText variant="small" color="boira">
              {selectedTrophy.descripcio}
            </AppText>
            <AppText variant="label" color="far">
              {t(
                selectedTrophy.nivellSeguent === null
                  ? 'achievements.completed'
                  : selectedTrophy.nivellAssolit === 0
                    ? 'achievements.notStarted'
                    : 'achievements.level',
                { level: selectedTrophy.nivellAssolit },
              )}
            </AppText>
            <Progress trophy={selectedTrophy} />
            <AppText variant="label">{t('achievements.levels')}</AppText>
            {selectedTrophy.nivells.map((level) => (
              <AppText
                key={level.nivell}
                variant="small"
                accessibilityLabel={`${t('achievements.levelTarget', { level: level.nivell, target: level.objectiu })}, ${t(level.assolit ? 'achievements.achieved' : 'achievements.pending')}`}
                color={level.assolit ? 'lluna' : 'boira'}
              >
                {level.assolit ? '✓' : '○'}{' '}
                {t('achievements.levelTarget', { level: level.nivell, target: level.objectiu })}
              </AppText>
            ))}
          </>
        ) : null}
      </Sheet>
      <Sheet
        visible={!!selectedBadge}
        onClose={() => setSelectedBadge(null)}
        title={selectedBadge?.nom ?? ''}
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
          <View style={styles.badgeDetail}>
            <AchievementIcon name={selectedBadge.icona} />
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
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  group: { gap: spacing.sm },
  notStarted: { opacity: 0.65 },
  hiddenIcon: {
    width: sizes.button,
    height: sizes.button,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: spacing.md,
    gap: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  iconCircle: {
    width: sizes.button,
    height: sizes.button,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.far,
    backgroundColor: colors.crep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: sizes.icon, height: sizes.icon },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: {
    height: spacing.sm,
    borderRadius: radii.pill,
    flex: 1,
    backgroundColor: colors.crep,
    overflow: 'hidden',
  },
  progress: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.far },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg },
  badge: { width: '33.333%', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  badgeDetail: { alignItems: 'center', gap: spacing.md },
  center: { textAlign: 'center' },
  close: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
