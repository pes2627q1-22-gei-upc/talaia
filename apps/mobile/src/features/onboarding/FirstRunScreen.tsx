import { Image } from 'expo-image';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import type { Interest } from '@/features/explore/exploreModel';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';

import { type FirstRunViewModel, useFirstRunViewModel } from './useFirstRunViewModel';

const INTEREST_ICONS: Record<Interest, number> = {
  pluges: require('@/assets/images/explora/pluja-estels.svg'),
  cel_estrellat: require('@/assets/images/explora/cel-estrellat.svg'),
  lluna: require('@/assets/images/point/moon.svg'),
  postes: require('@/assets/images/explora/posta-sol.svg'),
  constellacions: require('@/assets/images/explora/constellacions.svg'),
  via_lactia: require('@/assets/images/explora/via-lactia.svg'),
};
const checkIcon = require('@/assets/images/profile/check.svg');
const placeIcon = require('@/assets/images/explora/ubicacio.svg');
const appIcon = require('@/assets/images/point/sparkle.svg');

/** El primer cop (pantalles 02, 03 i 04): una pregunta per pantalla, amb «Salta» a dalt. */
export function FirstRunScreen() {
  const vm = useFirstRunViewModel();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  // Amb «reduir moviment», cada pas entra amb una fosa i prou.
  const entering = reduceMotion
    ? FadeIn.duration(motion.base)
    : FadeInRight.duration(motion.base).easing(motion.enter);
  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={vm.progressLabel}
          accessibilityValue={{ min: 1, max: vm.total, now: vm.step + 1 }}
        >
          {Array.from({ length: vm.total }, (_, index) => (
            <View key={index} style={[styles.segment, index <= vm.step && styles.segmentDone]} />
          ))}
        </View>
        <Button variant="text" label={vm.skip.label} onPress={vm.skip.onPress} />
      </View>
      <Animated.View key={vm.step} entering={entering} style={styles.step}>
        {vm.step === 0 && <InterestsStep vm={vm.interests} />}
        {vm.step === 1 && <OriginStep vm={vm.origin} busy={vm.busy} />}
        {vm.step === 2 && <AlertsStep vm={vm.alerts} busy={vm.busy} />}
      </Animated.View>
    </SafeAreaView>
  );
}

function Intro({ title, message }: { title: string; message: string }) {
  const styles = useStyles();
  return (
    <View style={styles.intro}>
      <AppText variant="display" accessibilityRole="header">
        {title}
      </AppText>
      <AppText color="boira">{message}</AppText>
    </View>
  );
}

function InterestsStep({ vm }: { vm: FirstRunViewModel['interests'] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Intro title={vm.title} message={vm.message} />
        <View style={styles.grid}>
          {vm.options.map((option) => (
            <PressableScale
              key={option.key}
              onPress={option.onPress}
              haptic="selection"
              accessibilityRole="checkbox"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: option.selected }}
              style={[styles.interest, option.selected && styles.interestSelected]}
            >
              <View style={styles.interestTop}>
                <Image
                  source={INTEREST_ICONS[option.key]}
                  tintColor={colors.pedra}
                  style={styles.interestIcon}
                  accessible={false}
                />
                {option.selected && (
                  <View style={styles.check}>
                    <Image
                      source={checkIcon}
                      tintColor={colors.nit}
                      style={styles.checkIcon}
                      accessible={false}
                    />
                  </View>
                )}
              </View>
              <AppText variant="label">{option.label}</AppText>
            </PressableScale>
          ))}
        </View>
      </ScrollView>
      <View style={styles.actions}>
        <Button label={vm.continueLabel} onPress={vm.onContinue} />
      </View>
    </>
  );
}

function OriginStep({ vm, busy }: { vm: FirstRunViewModel['origin']; busy: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.halo} accessible={false}>
          {RINGS.map(({ scale, opacity }) => (
            <View
              key={scale}
              style={[styles.ring, { width: HALO * scale, height: HALO * scale, opacity }]}
            />
          ))}
          <Image source={placeIcon} tintColor={colors.far} style={styles.placeIcon} />
        </View>
        <Intro title={vm.title} message={vm.message} />
      </ScrollView>
      <View style={styles.actions}>
        <Button label={vm.useLocationLabel} onPress={vm.onUseLocation} disabled={busy} />
        <Button
          variant="text"
          label={vm.notNowLabel}
          onPress={vm.onNotNow}
          disabled={busy}
          style={styles.secondary}
        />
      </View>
    </>
  );
}

function AlertsStep({ vm, busy }: { vm: FirstRunViewModel['alerts']; busy: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Intro title={vm.title} message={vm.message} />
        {vm.examples.map((example) => (
          <View
            key={example.title}
            style={styles.notification}
            accessible
            accessibilityLabel={`${vm.app}, ${example.when}. ${example.title}. ${example.body}`}
          >
            <View style={styles.notificationTop}>
              <View style={styles.appIcon}>
                <Image source={appIcon} tintColor={colors.nit} style={styles.appIconImage} />
              </View>
              <AppText variant="tag" color="boira" style={styles.flex}>
                {vm.app}
              </AppText>
              <AppText variant="caption" color="boira">
                {example.when}
              </AppText>
            </View>
            <AppText variant="label">{example.title}</AppText>
            <AppText variant="small">{example.body}</AppText>
          </View>
        ))}
        <AppText variant="caption" color="boira">
          {vm.footer}
        </AppText>
      </ScrollView>
      <View style={styles.actions}>
        <Button label={vm.allowLabel} onPress={vm.onAllow} disabled={busy} />
        <Button
          variant="text"
          label={vm.notNowLabel}
          onPress={vm.onNotNow}
          disabled={busy}
          style={styles.secondary}
        />
      </View>
    </>
  );
}

/** La il·lustració del pas 03 (Figma `120:2423`), que només surt aquí: un halo de 220 pt. */
const HALO = 220;
/** Els tres anells del halo, de fora a dins: la mida respecte del halo i l'opacitat del `far`. */
const RINGS = [
  { scale: 1, opacity: 0.08 },
  { scale: 0.72, opacity: 0.14 },
  { scale: 0.44, opacity: 0.32 },
] as const;
/** La barra de progrés del Figma: trossos de 4 pt. Només la fa servir el primer cop. */
const PROGRESS_HEIGHT = 4;
/** La icona de l'app de les notificacions d'exemple, arrodonida com una d'iOS a 22 pt. */
const APP_ICON_RADIUS = 5;

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.md,
  },
  progress: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  segment: {
    flex: 1,
    height: PROGRESS_HEIGHT,
    borderRadius: radii.pill,
    backgroundColor: colors.vora,
  },
  segmentDone: { backgroundColor: colors.far },
  step: { flex: 1 },
  content: { gap: spacing.md, paddingHorizontal: spacing.ml, paddingTop: spacing.lg },
  intro: { gap: spacing.sm },
  actions: { gap: spacing.sm, paddingHorizontal: spacing.ml, paddingVertical: spacing.md },
  // L'acció secundària, centrada sota la principal com al Figma (03 i 04).
  secondary: { alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.ms },
  interest: {
    width: '47%',
    flexGrow: 1,
    minHeight: sizes.goalCard + spacing.lg,
    gap: spacing.ms,
    padding: spacing.md,
    justifyContent: 'space-between',
    borderRadius: radii.md,
    borderWidth: sizes.emphasisBorder,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  interestSelected: { borderColor: colors.far, backgroundColor: colors.vel },
  interestTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  interestIcon: { width: sizes.goalIcon, height: sizes.goalIcon },
  check: {
    width: sizes.icon,
    height: sizes.icon,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.far,
  },
  checkIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  halo: {
    alignSelf: 'center',
    width: HALO,
    height: HALO,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.lg,
  },
  ring: { position: 'absolute', borderRadius: radii.pill, backgroundColor: colors.far },
  placeIcon: { width: sizes.goalIcon + spacing.sm, height: sizes.goalIcon + spacing.sm },
  notification: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  notificationTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  appIcon: {
    width: sizes.icon,
    height: sizes.icon,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: APP_ICON_RADIUS,
    backgroundColor: colors.far,
  },
  appIconImage: { width: sizes.iconSmall, height: sizes.iconSmall },
  flex: { flex: 1 },
}));
