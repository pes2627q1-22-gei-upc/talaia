import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { radii, spacing } from '@/core/theme/tokens';
import { usePlansQuery } from '@/features/plans/plansRepository';
import { planRow } from '@/features/plans/planModel';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';

import { PlanIndex } from './PlanIndex';

export function PlansSection() {
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const plans = usePlansQuery('futurs').data?.slice(0, 2) ?? [];
  const months = t('explore.calendar.monthsShort', { returnObjects: true }) as string[];
  if (!plans.length) return null;

  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {t('explore.plans.title')}
      </AppText>
      {plans.map((plan) => {
        const row = planRow(plan, new Map());
        const title = t('explore.plans.planTitle', {
          phenomenon:
            row.phenomenon ??
            t(row.eventLinked ? 'plans.list.eventUnknown' : 'plans.list.starrySky'),
          point: row.pointName,
        });
        return (
          <PressableScale
            key={plan.id}
            style={styles.card}
            onPress={() =>
              router.push({ pathname: '/pla/[id]', params: { id: plan.id, des: 'explora' } })
            }
            accessibilityLabel={`${title}, ${row.day} ${months[row.month]}, ${row.time}`}
          >
            <View style={styles.date}>
              <AppText variant="hourlyIndex">{row.day}</AppText>
              <AppText variant="chip" color="boira">
                {months[row.month]}
              </AppText>
            </View>
            <View style={styles.text}>
              <AppText variant="label">{title}</AppText>
              <AppText variant="small" color="boira">
                {t('explore.plans.departure', { time: row.time })}
              </AppText>
            </View>
            <PlanIndex plan={plan} />
          </PressableScale>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  section: { gap: spacing.ms },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  date: {
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.crep,
  },
  text: { flex: 1, gap: spacing.xs },
}));
