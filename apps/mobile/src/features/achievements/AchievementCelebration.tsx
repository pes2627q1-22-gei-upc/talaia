import type { RegistreObservacioCreat } from '@talaia/shared';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { AchievementIcon } from './AchievementIcon';
import { trophyUnitKey } from './achievementPresentation';
import { useAchievementCelebration } from './useAchievementCelebration';

export function AchievementCelebration({
  result,
  onContinue,
}: {
  result: RegistreObservacioCreat;
  onContinue: () => void;
}) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const { trophies, badges, needsTrophies, needsBadges, loading, failed } =
    useAchievementCelebration(result, i18n.resolvedLanguage ?? 'ca');

  const awards = [
    ...result.trofeusNous.map((item) => {
      const trophy = trophies.data?.find((family) => family.codi === item.familiaCodi);
      const target = trophy?.nivells?.find((level) => level.nivell === item.nivell)?.objectiu;
      const next = trophy?.nivells?.find((level) => level.nivell === item.nivell + 1)?.objectiu;
      const unit = trophyUnitKey(item.familiaCodi);
      const description =
        target === undefined
          ? (trophy?.descripcio ?? '')
          : t('achievements.milestoneReached', {
              target: t(`achievements.units.${unit}`, { count: target }),
            });
      return {
        key: `${item.familiaCodi}-${item.nivell}`,
        name: trophy?.nom ?? '',
        icon: trophy?.icona ?? '',
        title: t('achievements.celebrationTrophy', { name: trophy?.nom, level: item.nivell }),
        description:
          next === undefined
            ? description
            : `${description} ${t('achievements.nextMilestone', { target: t(`achievements.units.${unit}`, { count: next }) })}`,
        type: t('achievements.trophyType'),
        level: t('achievements.level', { level: item.nivell }),
      };
    }),
    ...result.insigniesNoves.map((item) => {
      const badge = badges.data?.insignies.find((entry) => entry.codi === item.codi);
      return {
        key: `${item.codi}-${item.anyEdicio ?? ''}`,
        name: badge?.nom ?? '',
        icon: badge?.icona ?? '',
        title: badge?.nom ?? '',
        description: badge?.descripcio ?? '',
        type: t('achievements.badgeType'),
        level: item.anyEdicio?.toString() ?? '',
      };
    }),
  ];
  const hero = awards[0];

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <Skeleton height={sizes.calendarEvent} radius="md" />
        ) : failed ? (
          <StateMessage
            title={t('achievements.error')}
            action={{
              label: t('profile.retry'),
              onPress: () => {
                if (needsTrophies) void trophies.refetch();
                if (needsBadges) void badges.refetch();
              },
            }}
          />
        ) : hero ? (
          <>
            <View
              style={styles.hero}
              accessible
              accessibilityLabel={`${hero.type}, ${hero.name}${hero.level ? `, ${hero.level}` : ''}`}
            >
              <View style={styles.halo}>
                <AchievementIcon
                  name={hero.icon}
                  progress={1}
                  size={sizes.pointIndex + spacing.lg}
                />
              </View>
              <AppText variant="display" style={styles.center}>
                {hero.title}
              </AppText>
              <AppText variant="small" color="far">
                {hero.type}
                {hero.level ? ` · ${hero.level}` : ''}
              </AppText>
              <AppText variant="body" color="boira" style={styles.center}>
                {hero.description}
              </AppText>
            </View>
            {awards.length > 1 ? (
              <View style={styles.otherAwards}>
                <AppText variant="small" color="boira">
                  {t('achievements.alsoEarned')}
                </AppText>
                {awards.slice(1).map((award) => (
                  <View
                    key={award.key}
                    style={styles.awardRow}
                    accessible
                    accessibilityLabel={`${award.type}, ${award.name}${award.level ? `, ${award.level}` : ''}`}
                  >
                    <AchievementIcon name={award.icon} size={sizes.touch} />
                    <View style={styles.grow}>
                      <AppText variant="label">{award.name}</AppText>
                      <AppText variant="caption" color="boira">
                        {award.type}
                        {award.level ? ` · ${award.level}` : ''}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button label={t('achievements.continue')} onPress={onContinue} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.xl,
    padding: spacing.ml,
    paddingVertical: spacing.xl,
  },
  hero: { alignItems: 'center', gap: spacing.md },
  halo: {
    padding: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.vel,
    marginBottom: spacing.sm,
  },
  center: { textAlign: 'center' },
  otherAwards: { gap: spacing.sm },
  awardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    padding: spacing.ms,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  grow: { flex: 1 },
  footer: { padding: spacing.md },
}));
