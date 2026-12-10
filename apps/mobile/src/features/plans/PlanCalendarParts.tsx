import { ScrollView, useWindowDimensions, View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { FieldRow } from '@/features/explore/FieldRow';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';

import type { usePlanCalendarFields } from './usePlanFormFields';

type CalendarFields = ReturnType<typeof usePlanCalendarFields>;

const calendarIcon = require('@/assets/images/plans/calendari.svg');

/**
 * Sota l'interruptor del calendari del mòbil (TG-158): la càrrega, el calendari triat, l'error i
 * l'acció. El comparteixen el nou pla i l'edició.
 */
export function PlanCalendarStatus({ calendar }: { calendar: CalendarFields['calendar'] }) {
  const styles = useStyles();
  return (
    <>
      {calendar.loading && (
        <View accessible accessibilityLabel={calendar.loadingLabel}>
          <Skeleton height={sizes.button} />
        </View>
      )}
      {calendar.target && (
        <FieldRow
          icon={calendarIcon}
          label={calendar.target.value}
          accessibilityLabel={`${calendar.target.label}: ${calendar.target.value}`}
          onPress={calendar.target.onPress}
          chevron
        />
      )}
      {calendar.error && (
        <AppText variant="small" color="tap" accessibilityRole="alert">
          {calendar.error}
        </AppText>
      )}
      {calendar.action && (
        <PressableScale onPress={calendar.action.onPress} style={styles.link}>
          <AppText variant="link">{calendar.action.label}</AppText>
        </PressableScale>
      )}
    </>
  );
}

/** El full per triar a quin calendari del mòbil va el pla. */
export function PlanCalendarSheet(sheet: CalendarFields['calendarSheet']) {
  const styles = useStyles();
  const { height } = useWindowDimensions();
  return (
    <Sheet
      visible={sheet.visible}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      onClose={sheet.onClose}
    >
      <ScrollView style={{ maxHeight: height * 0.5 }}>
        {sheet.options.map((option) => (
          <PressableScale
            key={option.id}
            onPress={option.onPress}
            accessibilityRole="radio"
            accessibilityState={{ selected: option.selected }}
            accessibilityLabel={[option.label, option.hint].filter(Boolean).join(', ')}
            style={[styles.option, option.selected && styles.selected]}
          >
            <AppText variant="label">{option.label}</AppText>
            {!!option.hint && (
              <AppText variant="small" color="boira">
                {option.hint}
              </AppText>
            )}
          </PressableScale>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  option: {
    padding: spacing.md,
    gap: spacing.xs,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.linia,
    marginBottom: spacing.sm,
  },
  selected: { borderColor: colors.far },
  link: { minHeight: sizes.touch, justifyContent: 'center', alignSelf: 'flex-start' },
}));
