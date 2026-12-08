import type { RegistreObservacioCreat } from '@talaia/shared';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { AchievementIcon } from './AchievementsScreen';
import { useAchievementCelebration } from './useAchievementCelebration';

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
  const { trophies, badges, needsTrophies, needsBadges, loading, failed } =
    useAchievementCelebration(result, i18n.resolvedLanguage ?? 'ca');

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title" accessibilityRole="header">
          {t('achievements.unlocked')}
        </AppText>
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
        ) : (
          <View style={styles.grid}>
            {result.trofeusNous.map((item, index) => {
              const trophy = trophies.data?.find((family) => family.codi === item.familiaCodi);
              return (
                <View
                  style={[styles.item, index === 0 && styles.featured]}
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
            {result.insigniesNoves.map((item, index) => {
              const badge = badges.data?.insignies.find((entry) => entry.codi === item.codi);
              return (
                <View
                  style={[styles.item, !needsTrophies && index === 0 && styles.featured]}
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
  featured: { width: '100%', paddingBottom: spacing.md },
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
