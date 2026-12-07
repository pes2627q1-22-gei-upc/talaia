import { Image } from 'expo-image';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { CalendarSheet } from '@/features/explore/CalendarSheet';
import { FieldRow } from '@/features/explore/FieldRow';
import { TimeRangeSheet } from '@/features/explore/TimeRangeSheet';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ListCard, ListRow } from '@/shared/ui/ListRow';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { Toggle } from '@/shared/ui/Toggle';

import { DepartureTimeSheet } from './DepartureTimeSheet';
import { EventSheet } from './EventSheet';
import { PointSheet } from './PointSheet';
import { type NewPlanParams, useNewPlanViewModel } from './useNewPlanViewModel';

const pinIcon = require('@/assets/images/explora/ubicacio.svg');
const calendarIcon = require('@/assets/images/plans/calendari.svg');
const clockIcon = require('@/assets/images/explora/rellotge.svg');
const carIcon = require('@/assets/images/point/route-car.svg');
const checkIcon = require('@/assets/images/profile/check.svg');

/**
 * «El teu pla» (pantalla 12A, TG-315): el pla ja omplert amb el que es mirava, una fila per a cada
 * cosa, el calendari del mòbil (TG-158) i «Desa el pla».
 */
export function NewPlanScreen(params: NewPlanParams) {
  const vm = useNewPlanViewModel(params);
  const styles = useStyles();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const { calendar, rows } = vm;

  if (vm.done) {
    const done = vm.done;
    // Les entrades de Reanimated ja respecten «reduir moviment» del sistema (`ReduceMotion.System`).
    return (
      <Screen title={vm.title} close={vm.close} edges={['top', 'bottom']}>
        <View style={styles.done}>
          <Animated.View entering={ZoomIn.duration(motion.base).easing(motion.enter)}>
            <View style={styles.check}>
              <Image
                source={checkIcon}
                tintColor={colors.far}
                style={styles.checkIcon}
                accessible={false}
              />
            </View>
          </Animated.View>
          <Animated.View
            entering={FadeIn.duration(motion.base).delay(motion.stagger)}
            style={styles.doneCopy}
          >
            <AppText
              variant="display"
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={styles.center}
            >
              {done.title}
            </AppText>
            <AppText variant="body" color="boira" style={styles.center}>
              {done.message}
            </AppText>
          </Animated.View>
        </View>
        <Button label={done.view.label} onPress={done.view.onPress} />
        <PressableScale onPress={done.back.onPress} style={styles.continue}>
          <AppText variant="link">{done.back.label}</AppText>
        </PressableScale>
      </Screen>
    );
  }

  if (vm.saved) {
    const saved = vm.saved;
    return (
      <Screen title={vm.title} close={vm.close} edges={['top', 'bottom']}>
        <AppText variant="display" accessibilityRole="header">
          {saved.title}
        </AppText>
        <AppText variant="body" accessibilityLiveRegion="polite">
          {saved.message}
        </AppText>
        {saved.busy ? (
          <Skeleton height={sizes.button} />
        ) : (
          <>
            {saved.settings && <Button {...saved.settings} />}
            <Button {...saved.retry} />
            <PressableScale onPress={saved.finish.onPress} style={styles.continue}>
              <AppText variant="link">{saved.finish.label}</AppText>
            </PressableScale>
          </>
        )}
      </Screen>
    );
  }

  return (
    <Screen title={vm.title} subtitle={vm.subtitle} close={vm.close} edges={['top', 'bottom']}>
      <ScrollView
        testID="new-plan-scroll"
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        pointerEvents={vm.busy ? 'none' : 'auto'}
      >
        <ListCard>
          <ListRow
            icon={rows.event.icon}
            title={rows.event.title}
            detail={rows.event.value}
            onPress={rows.event.onPress}
          />
          <ListRow
            icon={pinIcon}
            title={rows.point.title}
            detail={rows.point.value}
            onPress={rows.point.onPress}
          />
          <ListRow
            icon={calendarIcon}
            title={rows.night.title}
            detail={rows.night.value}
            onPress={rows.night.onPress}
          />
          <ListRow
            icon={clockIcon}
            title={rows.hours.title}
            detail={rows.hours.value}
            onPress={rows.hours.onPress}
          />
          <ListRow
            icon={carIcon}
            title={rows.departure.title}
            detail={rows.departure.value}
            onPress={rows.departure.onPress}
          />
        </ListCard>
        {vm.timeError ? (
          <AppText variant="small" color="tap" accessibilityRole="alert">
            {vm.timeError}
          </AppText>
        ) : null}

        <View style={styles.calendar}>
          <View style={styles.calendarRow}>
            <Image
              source={calendarIcon}
              tintColor={colors.pedra}
              style={styles.icon}
              accessible={false}
            />
            <View style={styles.calendarCopy}>
              <AppText variant="label">{calendar.label}</AppText>
              <AppText variant="small" color="boira">
                {calendar.hint}
              </AppText>
            </View>
            <Toggle
              value={calendar.value}
              onValueChange={calendar.onChange}
              accessibilityLabel={calendar.label}
              disabled={calendar.disabled}
            />
          </View>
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
        </View>
      </ScrollView>

      {vm.error ? (
        <AppText variant="small" color="tap" accessibilityRole="alert">
          {vm.error}
        </AppText>
      ) : null}
      <Button label={vm.save.label} onPress={vm.save.onPress} disabled={vm.save.disabled} haptic />

      <EventSheet {...vm.eventSheet} />
      <PointSheet {...vm.pointSheet} />
      <CalendarSheet {...vm.nightSheet} />
      <TimeRangeSheet {...vm.hoursSheet} />
      <DepartureTimeSheet {...vm.departureSheet} />
      <Sheet
        visible={vm.calendarSheet.visible}
        title={vm.calendarSheet.title}
        closeLabel={vm.calendarSheet.closeLabel}
        onClose={vm.calendarSheet.onClose}
      >
        <ScrollView style={{ maxHeight: height * 0.5 }}>
          {vm.calendarSheet.options.map((option) => (
            <PressableScale
              key={option.id}
              onPress={option.onPress}
              accessibilityRole="radio"
              accessibilityState={{ selected: option.selected }}
              accessibilityLabel={[option.label, option.hint].filter(Boolean).join(', ')}
              style={[styles.calendarOption, option.selected && styles.calendarSelected]}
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
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: { flex: 1 },
  content: { gap: spacing.md, paddingBottom: spacing.md },
  icon: { width: sizes.icon, height: sizes.icon },
  calendar: {
    gap: spacing.ms,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  calendarRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  calendarCopy: { flex: 1, gap: spacing.xs },
  calendarOption: {
    padding: spacing.md,
    gap: spacing.xs,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.linia,
    marginBottom: spacing.sm,
  },
  calendarSelected: { borderColor: colors.far },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  check: {
    width: sizes.icon * 4,
    height: sizes.icon * 4,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.far,
    backgroundColor: colors.crep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIcon: { width: sizes.icon * 2, height: sizes.icon * 2 },
  doneCopy: { gap: spacing.sm, paddingHorizontal: spacing.md },
  center: { textAlign: 'center' },
  continue: { minHeight: sizes.touch, justifyContent: 'center', alignItems: 'center' },
  link: { minHeight: sizes.touch, justifyContent: 'center', alignSelf: 'flex-start' },
}));
