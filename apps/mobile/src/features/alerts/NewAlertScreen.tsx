import type { Alerta } from '@talaia/shared';
import { Image } from 'expo-image';
import type { PropsWithChildren } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { type ColorToken, motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { FieldRow } from '@/features/explore/FieldRow';
import { GoalCard } from '@/features/explore/GoalCard';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ConfirmationSheet } from '@/shared/ui/ConfirmationSheet';
import { PressableScale } from '@/shared/ui/PressableScale';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Slider } from '@/shared/ui/Slider';

import { GOAL_ICONS, NOTIFY_ICONS } from './goalIcons';
import { NotifyHourSheet } from './NotifyHourSheet';
import { ReachSheet } from './ReachSheet';
import { useNewAlertViewModel } from './useNewAlertViewModel';
import { ZoneSheet } from './ZoneSheet';

const locationIcon = require('@/assets/images/explora/ubicacio.svg');
// Un fitxer, com les icones d'Explora: una `data:` URI amb l'SVG no es pintava a Android.
const backIcon = require('@/assets/images/alerts/enrere.svg');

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

type SliderFieldProps = {
  title: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
  /** Color del valor (la franja de l'índex). */
  color?: ColorToken;
  segments?: readonly { until: number; color: ColorToken }[];
  onChange: (value: number) => void;
};

/** Títol i valor a dalt, barra i límits a sota (com «Fins a quina distància» d'Explora). */
function SliderField({ title, label, minLabel, maxLabel, color, ...slider }: SliderFieldProps) {
  const styles = useStyles();
  return (
    <>
      <View style={[styles.sliderHeader, styles.sectionTitle]}>
        <AppText variant="link" color="boira" style={styles.shrink}>
          {title}
        </AppText>
        <AppText variant="label" color={color}>
          {label}
        </AppText>
      </View>
      <Slider {...slider} accessibilityLabel={title} accessibilityValueText={label} />
      <View style={styles.limits}>
        <AppText variant="caption" color="boira">
          {minLabel}
        </AppText>
        <AppText variant="caption" color="boira">
          {maxLabel}
        </AppText>
      </View>
    </>
  );
}

/**
 * «Nova alerta» (HU16, mockup 11): s'hi arriba des de la pestanya Alertes. Amb `alert`, edita
 * aquella alerta (HU18).
 */
export function NewAlertScreen({ alert }: { alert?: Alerta } = {}) {
  const styles = useStyles();
  const nightTint = useNightTint();
  const vm = useNewAlertViewModel(alert);
  const [firstRow, secondRow] = [vm.goals.slice(0, 3), vm.goals.slice(3)];

  return (
    <View style={styles.root}>
      {/*
        Com a Explora: dalt, l'àrea segura; baix, a iOS la barra de pestanyes es pinta a sobre del
        contingut i `contentInsetAdjustmentBehavior` hi aparta el final («Crea l'alerta»). A
        Android no fa res: la barra ja queda fora de la pantalla.
      */}
      <SafeAreaView edges={['top']} style={styles.safeArea} testID="new-alert-safe-area">
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          testID="new-alert-scroll"
        >
          <Enter index={0}>
            <View style={styles.header}>
              <PressableScale
                onPress={vm.back.onPress}
                accessibilityLabel={vm.back.label}
                style={styles.back}
              >
                <Image
                  tintColor={nightTint}
                  source={backIcon}
                  style={styles.backIcon}
                  accessible={false}
                />
              </PressableScale>
              <AppText variant="display" accessibilityRole="header" style={styles.shrink}>
                {vm.title}
              </AppText>
            </View>
          </Enter>

          <Enter index={1}>
            <AppText variant="link" color="boira" style={styles.sectionTitle}>
              {vm.goalTitle}
            </AppText>
            <View style={styles.goals}>
              {[firstRow, secondRow].map((row, index) => (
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
          </Enter>

          <Enter index={2}>
            <AppText variant="link" color="boira" style={styles.sectionTitle}>
              {vm.originTitle}
            </AppText>
            <SegmentedControl
              options={vm.originModes.options}
              selectedIndex={vm.originModes.selectedIndex}
              onChange={vm.originModes.onChange}
              onReselect={vm.originModes.onChange}
            />
            <View style={styles.gap}>
              <FieldRow
                icon={locationIcon}
                label={vm.origin.label}
                hint={vm.origin.hint}
                loading={vm.origin.state === 'loading'}
                onPress={vm.origin.onPress}
              />
            </View>
          </Enter>

          <Enter index={3}>
            <SliderField {...vm.travel} />
            <SliderField {...vm.minIndex} />
          </Enter>

          <Enter index={4}>
            <AppText variant="link" color="boira" style={styles.sectionTitle}>
              {vm.notifyTitle}
            </AppText>
            {/* Els dos tipus d'avís (TG-268): targetes amples amb la seva icona, se'n tria una. */}
            <View style={styles.goals}>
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

      <ZoneSheet {...vm.zoneSheet} />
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
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  back: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  backIcon: { width: sizes.icon, height: sizes.icon },
  // El títol i els rètols llargs (es, en) baixen de línia en lloc de sortir de la pantalla.
  shrink: { flexShrink: 1 },
  sectionTitle: { marginTop: spacing.ml, marginBottom: spacing.sm },
  goals: { gap: spacing.sm },
  goalRow: { flexDirection: 'row', gap: spacing.sm },
  gap: { marginTop: spacing.sm },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  limits: { flexDirection: 'row', justifyContent: 'space-between' },
  error: { marginTop: spacing.ml },
  cta: { marginTop: spacing.ml },
  remove: { marginTop: spacing.ml, alignSelf: 'center' },
}));
