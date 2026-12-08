import type { RegistreObservacioCreat } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { AchievementIcon } from './AchievementsScreen';
import { achievementsRepository } from './achievementsRepository';

const trophyTypeIcon = require('@/assets/images/achievements/trophy.svg');
const badgeTypeIcon = require('@/assets/images/achievements/medal.svg');

export function AchievementCelebration({
  result,
  onContinue,
}: {
  result: RegistreObservacioCreat;
  onContinue: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const { user } = useAuthViewModel();
  const language = i18n.resolvedLanguage ?? 'ca';
  const trophies = useQuery({
    queryKey: ['achievements', 'trophies', user?.id, language],
    queryFn: ({ signal }) => achievementsRepository.trophies(language, signal),
    enabled: !!user && result.trofeusNous.length > 0,
    staleTime: 0,
  });
  const badges = useQuery({
    queryKey: ['achievements', 'badges', user?.id, language],
    queryFn: ({ signal }) => achievementsRepository.badges(language, signal),
    enabled: !!user && result.insigniesNoves.length > 0,
    staleTime: 0,
  });
  const needsTrophies = result.trofeusNous.length > 0;
  const needsBadges = result.insigniesNoves.length > 0;
  const loading =
    (needsTrophies && (trophies.isPending || trophies.isFetching)) ||
    (needsBadges && (badges.isPending || badges.isFetching));
  const missingTrophy =
    needsTrophies &&
    !!trophies.data &&
    result.trofeusNous.some(
      (item) => !trophies.data.some((entry) => entry.codi === item.familiaCodi),
    );
  const missingBadge =
    needsBadges &&
    !!badges.data &&
    result.insigniesNoves.some(
      (item) => !badges.data.insignies.some((entry) => entry.codi === item.codi),
    );
  const failed =
    (needsTrophies && trophies.isError) ||
    (needsBadges && badges.isError) ||
    missingTrophy ||
    missingBadge;

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">
          {t('achievements.unlocked')}
        </AppText>
        {loading ? (
          <Skeleton height={80} radius="md" />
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
        ) : (
          <View style={styles.grid}>
            {result.trofeusNous.map((item) => {
              const trophy = trophies.data?.find((family) => family.codi === item.familiaCodi);
              return (
                <View
                  style={styles.item}
                  key={`${item.familiaCodi}-${item.nivell}`}
                  accessible
                  accessibilityLabel={`${t('achievements.trophyType')}, ${trophy?.nom ?? ''}, ${t('achievements.level', { level: item.nivell })}`}
                >
                  <View style={styles.iconWrapper}>
                    <AchievementIcon name={trophy?.icona ?? ''} />
                    <View style={styles.typeMarker}>
                      <Image
                        source={trophyTypeIcon}
                        style={styles.typeIcon}
                        tintColor={colors.far}
                        accessible={false}
                      />
                    </View>
                  </View>
                  <AppText variant="label" style={styles.name}>
                    {trophy?.nom ?? t('achievements.trophies')}
                  </AppText>
                  <AppText variant="small" color="far">
                    {t('achievements.level', { level: item.nivell })}
                  </AppText>
                </View>
              );
            })}
            {result.insigniesNoves.map((item) => {
              const badge = badges.data?.insignies.find((entry) => entry.codi === item.codi);
              return (
                <View
                  style={styles.item}
                  key={`${item.codi}-${item.anyEdicio ?? ''}`}
                  accessible
                  accessibilityLabel={`${t('achievements.badgeType')}, ${badge?.nom ?? ''}`}
                >
                  <View style={styles.iconWrapper}>
                    <AchievementIcon name={badge?.icona ?? ''} />
                    <View style={styles.typeMarker}>
                      <Image
                        source={badgeTypeIcon}
                        style={styles.typeIcon}
                        tintColor={colors.far}
                        accessible={false}
                      />
                    </View>
                  </View>
                  <AppText variant="label" style={styles.name}>
                    {badge?.nom ?? t('achievements.badges')}
                  </AppText>
                </View>
              );
            })}
          </View>
        )}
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
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.ml,
  },
  grid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    rowGap: spacing.lg,
  },
  item: { width: '50%', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xs },
  iconWrapper: { position: 'relative' },
  typeMarker: {
    position: 'absolute',
    top: -spacing.xs,
    right: -spacing.xs,
    width: sizes.icon,
    height: sizes.icon,
    borderRadius: sizes.icon / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.nit,
  },
  typeIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  name: { textAlign: 'center' },
  footer: { padding: spacing.md },
}));
