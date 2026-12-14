import { ScrollView, View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Sheet } from '@/shared/ui/Sheet';

import type { useMapViewModel } from './useMapViewModel';

type Props = { sheet: ReturnType<typeof useMapViewModel>['phenomenonSheet'] };

/**
 * «Què vols veure al mapa?» (TG-274): les condicions o un dels fenòmens, amb el mateix full que els
 * altres selectors. Amb el text gran, les opcions es desplacen: el full no passa del 90 % (`header`).
 */
export function PhenomenonSheet({ sheet }: Props) {
  const styles = useStyles();
  return (
    <Sheet
      visible={sheet.open}
      title={sheet.title}
      header={
        <AppText variant="heading" accessibilityRole="header">
          {sheet.title}
        </AppText>
      }
      closeLabel={sheet.closeLabel}
      onClose={sheet.onClose}
      swipeToClose
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.options}
        showsVerticalScrollIndicator={false}
        accessibilityRole="radiogroup"
      >
        {sheet.options.map((option) => (
          <PressableScale
            key={option.id}
            testID={`phenomenon-${option.id}`}
            accessibilityRole="radio"
            accessibilityLabel={
              option.description ? `${option.label}. ${option.description}` : option.label
            }
            accessibilityState={{ selected: option.selected }}
            haptic="selection"
            onPress={option.onPress}
            style={[styles.option, option.selected && styles.selected]}
          >
            <View style={styles.text}>
              <AppText variant="body">{option.label}</AppText>
              {option.description ? (
                <AppText variant="small" color="boira">
                  {option.description}
                </AppText>
              ) : null}
            </View>
            {option.selected ? <View style={styles.selectedDot} /> : null}
          </PressableScale>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: { flexShrink: 1 },
  options: { gap: spacing.sm },
  option: {
    minHeight: sizes.button,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
  },
  text: { flex: 1, gap: spacing.xxs },
  selected: { borderColor: colors.far },
  selectedDot: {
    width: sizes.legendDot,
    height: sizes.legendDot,
    borderRadius: radii.pill,
    backgroundColor: colors.far,
  },
}));
