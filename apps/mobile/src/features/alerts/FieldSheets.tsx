import { View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { type ColorToken, spacing } from '@/core/theme/tokens';
import { GoalCard } from '@/features/explore/GoalCard';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { Slider } from '@/shared/ui/Slider';

import { GOAL_ICONS } from './goalIcons';
import type { useNewAlertViewModel } from './useNewAlertViewModel';

type GoalSheetProps = ReturnType<typeof useNewAlertViewModel>['goalSheet'];

/** Full del buit «fenomen» (TG-318): la graella de «Què vols veure?». Triar-ne un el tanca. */
export function GoalSheet({ visible, title, goals, doneLabel, onClose }: GoalSheetProps) {
  const styles = useStyles();
  const rows = [goals.slice(0, 3), goals.slice(3)];
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={doneLabel}>
      <View style={styles.goals}>
        {rows.map((row, index) => (
          <View key={index} style={styles.goalRow}>
            {row.map((goal) => (
              <GoalCard
                key={goal.id}
                label={goal.label}
                icon={GOAL_ICONS[goal.id]}
                selected={goal.selected}
                onPress={goal.onPress}
                badge={goal.badge}
                disabled={goal.disabled}
              />
            ))}
          </View>
        ))}
      </View>
    </Sheet>
  );
}

type SliderSheetProps = {
  visible: boolean;
  title: string;
  help: string;
  label: string;
  /** Color del valor (la franja de l'índex). */
  color?: ColorToken;
  value: number;
  min: number;
  max: number;
  step: number;
  segments?: readonly { until: number; color: ColorToken }[];
  minLabel: string;
  maxLabel: string;
  onChange: (value: number) => void;
  doneLabel: string;
  onClose: () => void;
};

/**
 * Full dels buits «índex» i «distància» (TG-318): el valor a dalt, la barra i què vol dir. Es pot
 * arrossegar cap avall, però també té «Fet» (res només amb un gest).
 */
export function SliderSheet({
  visible,
  title,
  help,
  label,
  color,
  minLabel,
  maxLabel,
  doneLabel,
  onClose,
  ...slider
}: SliderSheetProps) {
  const styles = useStyles();
  return (
    // `swipeToClose` també posa l'arrel de gestos que la barra necessita dins del `Modal` (Android).
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={doneLabel} swipeToClose>
      <AppText variant="title" color={color} accessibilityLiveRegion="polite">
        {label}
      </AppText>
      <View>
        <Slider {...slider} accessibilityLabel={title} accessibilityValueText={label} />
        <View style={styles.limits}>
          <AppText variant="caption" color="boira">
            {minLabel}
          </AppText>
          <AppText variant="caption" color="boira">
            {maxLabel}
          </AppText>
        </View>
      </View>
      <AppText variant="small" color="boira">
        {help}
      </AppText>
      <Button label={doneLabel} onPress={onClose} />
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  goals: { gap: spacing.sm },
  goalRow: { flexDirection: 'row', gap: spacing.sm },
  limits: { flexDirection: 'row', justifyContent: 'space-between' },
}));
