import type { Alerta, ObjectiuObservacio } from '@talaia/shared';
import { Image } from 'expo-image';
import { type PropsWithChildren, useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { FieldRow } from '@/features/explore/FieldRow';
import { GoalCard } from '@/features/explore/GoalCard';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { ConfirmationSheet } from '@/shared/ui/ConfirmationSheet';
import { PressableScale } from '@/shared/ui/PressableScale';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';

import { GoalSheet, SliderSheet } from './FieldSheets';
import { NOTIFY_ICONS } from './goalIcons';
import { NotifyHourSheet } from './NotifyHourSheet';
import { PlaceSheet } from './PlaceSheet';
import { ReachSheet } from './ReachSheet';
import { useNewAlertViewModel } from './useNewAlertViewModel';

// Fitxers, com les icones d'Explora: una `data:` URI amb l'SVG no es pintava a Android.
const chevronIcon = require('@/assets/images/calendar/chevron-down.svg');
const helpIcon = require('@/assets/images/point/info.svg');

type Part = ReturnType<typeof useNewAlertViewModel>['sentence'][number];
type ChipPart = Extract<Part, { kind: 'chip' }>;

/** Entrada en cascada, com a Explora: fosa i 6 pt, com a molt 6 blocs. */
function Enter({ index, children }: PropsWithChildren<{ index: number }>) {
  return (
    <Animated.View
      entering={FadeInDown.duration(motion.base)
        .delay(Math.min(index, 5) * motion.stagger)
        .easing(motion.enter)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] })}
    >
      {children}
    </Animated.View>
  );
}

/** Un buit de la frase: `crep` i, el triat, `far` (es fon amb una fosa curta, com `GoalCard`). */
function SentenceChip({ part }: { part: ChipPart }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(part.selected ? 1 : 0);
  useEffect(() => {
    const target = part.selected ? 1 : 0;
    fill.set(reduceMotion ? target : withTiming(target, { duration: motion.fast }));
  }, [part.selected, reduceMotion, fill]);
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.get() }));

  return (
    <PressableScale
      onPress={part.onPress}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={part.accessibilityLabel}
      accessibilityHint={part.accessibilityHint}
      accessibilityState={{ selected: part.selected }}
      style={styles.chip}
      testID={`alert-chip-${part.field}`}
    >
      <Animated.View style={[styles.chipFill, fillStyle]} />
      <AppText variant="title" color={part.selected ? 'nit' : 'lluna'}>
        {part.text}
      </AppText>
      <Image
        source={chevronIcon}
        tintColor={part.selected ? colors.nit : colors.lluna}
        style={styles.chevron}
        accessible={false}
      />
    </PressableScale>
  );
}

/**
 * «Nova alerta» (HU16, redisseny 21A, TG-318): una tasca modal amb l'alerta com una frase amb buits.
 * Amb `alert`, edita aquella alerta (HU18); `goal` ve del paràmetre `objectiu` de la ruta.
 */
export function NewAlertScreen({
  alert,
  goal,
}: { alert?: Alerta; goal?: ObjectiuObservacio } = {}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useNewAlertViewModel(alert, goal);

  return (
    <View style={styles.root}>
      {/*
        Dalt, l'àrea segura; baix, a iOS `contentInsetAdjustmentBehavior` aparta el final del que hi
        pugui haver a sobre. A Android no fa res.
      */}
      <SafeAreaView edges={['top']} style={styles.safeArea} testID="new-alert-safe-area">
        {/* Fora del ScrollView, com al pla: la ✕ no marxa en baixar. */}
        <Enter index={0}>
          <View style={styles.header}>
            <ScreenHeader title={vm.title} close={vm.close} />
          </View>
        </Enter>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          testID="new-alert-scroll"
        >
          <Enter index={1}>
            <AppText variant="small" color="boira">
              {vm.intro}
            </AppText>
            <Card style={styles.sentence}>
              {vm.sentence.map((part, index) =>
                part.kind === 'chip' ? (
                  <SentenceChip key={part.field} part={part} />
                ) : (
                  // Paraula a paraula: la frase baixa de línia entre els buits com un text.
                  part.text
                    .split(' ')
                    .filter(Boolean)
                    .map((word, wordIndex) => (
                      <AppText key={`${index}-${wordIndex}`} variant="title">
                        {word}
                      </AppText>
                    ))
                ),
              )}
            </Card>
          </Enter>

          <Enter index={2}>
            <Card style={styles.help}>
              <Image
                source={helpIcon}
                tintColor={colors.far}
                style={styles.helpIcon}
                accessible={false}
              />
              {/* Canvia amb el buit triat: una fosa curta i el lector de pantalla ho llegeix. */}
              <Animated.View
                key={vm.help.text}
                entering={FadeIn.duration(motion.fast)}
                style={styles.shrink}
              >
                <AppText
                  variant="small"
                  accessibilityLabel={`${vm.help.label}. ${vm.help.text}`}
                  accessibilityLiveRegion="polite"
                  testID="alert-help"
                >
                  {vm.help.text}
                </AppText>
              </Animated.View>
            </Card>
          </Enter>

          <Enter index={3}>
            <AppText variant="link" color="boira" style={styles.sectionTitle}>
              {vm.notifyTitle}
            </AppText>
            {/* Els dos tipus d'avís (TG-268): targetes amples amb la seva icona, se'n tria una. */}
            <View style={styles.options}>
              {vm.notifyOptions.map((option) => (
                <GoalCard
                  key={option.id}
                  label={option.label}
                  hint={option.hint}
                  icon={NOTIFY_ICONS[option.id]}
                  selected={option.selected}
                  onPress={option.onPress}
                />
              ))}
            </View>
            {vm.notifyHour ? (
              <Animated.View entering={FadeIn.duration(motion.fast)} style={styles.gap}>
                <FieldRow
                  icon={NOTIFY_ICONS.hour}
                  label={vm.notifyHour.label}
                  hint={vm.notifyHour.hint}
                  onPress={vm.notifyHour.onPress}
                />
                <AppText variant="caption" color="boira" style={styles.gap}>
                  {vm.notifyHour.note}
                </AppText>
              </Animated.View>
            ) : null}
          </Enter>

          <Enter index={4}>
            <AppText variant="link" color="boira" style={styles.sectionTitle}>
              {vm.sample.title}
            </AppText>
            <Card style={styles.sample}>
              <View style={styles.sampleTop}>
                <AppText variant="overline" color="boira">
                  {vm.sample.app}
                </AppText>
                <AppText variant="caption" color="boira">
                  {vm.sample.now}
                </AppText>
              </View>
              <AppText variant="label">{vm.sample.heading}</AppText>
              <AppText variant="small" color="boira">
                {vm.sample.body}
              </AppText>
            </Card>
          </Enter>

          <Enter index={5}>
            {vm.error ? (
              <Animated.View entering={FadeIn.duration(motion.fast)} style={styles.error}>
                <AppText variant="small" color="tap" accessibilityRole="alert">
                  {vm.error}
                </AppText>
              </Animated.View>
            ) : null}
            <Button
              label={vm.cta.label}
              onPress={vm.cta.onPress}
              disabled={vm.cta.disabled}
              haptic
              style={styles.cta}
            />
            {/* Només en editar (HU20): demana confirmació abans d'eliminar. */}
            {vm.remove ? (
              <Button
                variant="danger"
                label={vm.remove.label}
                onPress={vm.remove.onPress}
                disabled={vm.remove.disabled}
                style={styles.remove}
              />
            ) : null}
          </Enter>
        </ScrollView>
      </SafeAreaView>

      <GoalSheet {...vm.goalSheet} />
      <SliderSheet {...vm.indexSheet} />
      <SliderSheet {...vm.distanceSheet} />
      <PlaceSheet {...vm.placeSheet} />
      <NotifyHourSheet {...vm.hourSheet} />
      <ConfirmationSheet {...vm.deleteSheet} />
      <ReachSheet {...vm.reachSheet} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  safeArea: { flex: 1 },
  content: { paddingHorizontal: spacing.ml, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  header: { paddingHorizontal: spacing.ml, paddingTop: spacing.sm },
  shrink: { flex: 1 },
  sentence: {
    marginTop: spacing.ms,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    rowGap: spacing.ms,
    padding: spacing.ml,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touch,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.crep,
    overflow: 'hidden',
  },
  chipFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.far,
  },
  chevron: { width: sizes.iconSmall, height: sizes.iconSmall },
  help: { marginTop: spacing.ms, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.ms },
  helpIcon: { width: sizes.icon, height: sizes.icon },
  sectionTitle: { marginTop: spacing.ml, marginBottom: spacing.sm },
  options: { gap: spacing.sm },
  gap: { marginTop: spacing.sm },
  sample: { gap: spacing.xs },
  sampleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  error: { marginTop: spacing.ml },
  cta: { marginTop: spacing.ml },
  remove: { marginTop: spacing.ml, alignSelf: 'center' },
}));
