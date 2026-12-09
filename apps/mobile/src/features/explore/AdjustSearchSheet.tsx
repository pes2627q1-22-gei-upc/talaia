import { View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Sheet } from '@/shared/ui/Sheet';
import { Slider } from '@/shared/ui/Slider';

import { CalendarSheet } from './CalendarSheet';
import { FieldRow } from './FieldRow';
import { SheetLink } from './SheetLink';
import { TimeRangeSheet } from './TimeRangeSheet';
import type { AdjustSearch } from './useAdjustSearch';

const locationIcon = require('@/assets/images/explora/ubicacio.svg');
const clockIcon = require('@/assets/images/explora/rellotge.svg');

/** «Ajusta la cerca» (pantalla 07B), amb el calendari i les hores que s'hi obren a sobre. */
export function AdjustSearchSheet({ adjust }: { adjust: AdjustSearch }) {
  const styles = useStyles();
  const { sheet } = adjust;
  return (
    <>
      <Sheet
        visible={sheet.visible}
        onClose={sheet.onClose}
        title={sheet.title}
        closeLabel={sheet.closeLabel}
        headerAction={<SheetLink {...sheet.reset} />}
        swipeToClose
      >
        <View style={styles.section}>
          <AppText variant="link" color="boira">
            {sheet.night.title}
          </AppText>
          <SegmentedControl
            options={sheet.night.options}
            selectedIndex={sheet.night.selectedIndex}
            onChange={sheet.night.onChange}
            onReselect={sheet.night.onReselect}
          />
        </View>
        <View style={styles.section}>
          <AppText variant="link" color="boira">
            {sheet.hours.title}
          </AppText>
          <FieldRow
            icon={clockIcon}
            label={sheet.hours.label}
            hint={sheet.hours.hint}
            accessibilityLabel={sheet.hours.accessibilityLabel}
            onPress={sheet.hours.onPress}
            chevron
          />
        </View>
        <View style={styles.section}>
          <AppText variant="link" color="boira">
            {sheet.origin.title}
          </AppText>
          <FieldRow
            icon={locationIcon}
            label={sheet.origin.label}
            hint={sheet.origin.hint}
            loading={sheet.origin.state === 'loading'}
            onPress={sheet.origin.onPress}
          />
        </View>
        <View style={styles.section}>
          <View style={styles.travelHeader}>
            <AppText variant="link" color="boira">
              {sheet.travel.title}
            </AppText>
            <AppText variant="label">{sheet.travel.label}</AppText>
          </View>
          <Slider
            value={sheet.travel.value}
            min={sheet.travel.min}
            max={sheet.travel.max}
            step={sheet.travel.step}
            onChange={sheet.travel.onChange}
            accessibilityLabel={sheet.travel.title}
            accessibilityValueText={sheet.travel.label}
          />
        </View>
        <Button label={sheet.cta.label} onPress={sheet.cta.onPress} haptic />
      </Sheet>
      <CalendarSheet {...adjust.calendar} />
      <TimeRangeSheet {...adjust.rangeSheet} />
    </>
  );
}

const useStyles = makeStyles(() => ({
  section: { gap: spacing.sm },
  travelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
}));
