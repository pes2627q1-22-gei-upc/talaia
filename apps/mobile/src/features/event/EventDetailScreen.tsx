import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing, typography } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { EventSky } from './EventSky';
import { useEventDetailViewModel } from './useEventDetailViewModel';

const appear = FadeIn.duration(motion.base).reduceMotion(ReduceMotion.System);
const infoIcon = require('@/assets/images/point/info.svg');
const alertIcon = require('@/assets/images/profile/alerts.svg');

/** Fitxa d'un esdeveniment del calendari (HU10, mockup 09). El mite, el millor lloc i els plans són d'altres històries. */
export function EventDetailScreen({ eventId }: { eventId: string }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { colors, gradients } = useTheme();
  // El color de la icona, com el de l'enrere: vermell en mode nit.
  const tint = useNightTint();
  const vm = useEventDetailViewModel(eventId);
  return (
    <SafeAreaView edges={['left', 'right']} style={styles.root}>
      {vm.status === 'loading' ? (
        <View
          style={[
            styles.content,
            styles.body,
            { paddingTop: insets.top + sizes.touch + spacing.md },
          ]}
        >
          <Skeleton height={sizes.eventSky} radius="lg" />
          <Skeleton height={typography.display.lineHeight} width="60%" />
          <Skeleton height={typography.tag.lineHeight + spacing.sm} width="70%" />
          <Skeleton height={typography.small.lineHeight * 3} />
        </View>
      ) : vm.status !== 'ok' ? (
        <View style={[styles.error, { paddingTop: insets.top + sizes.touch }]}>
          <StateMessage
            title={vm.errorTitle}
            message={vm.errorMessage}
            action={vm.status === 'error' ? { label: vm.retryLabel, onPress: vm.retry } : undefined}
            fill
          />
        </View>
      ) : (
        <>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Animated.View entering={appear} style={styles.body}>
              <EventSky
                seed={vm.skySeed}
                icon={vm.icon}
                meteors={vm.meteors}
                caption={vm.source}
                topInset={insets.top}
              />
              <View style={styles.heading}>
                <AppText variant="display" accessibilityRole="header">
                  {vm.name}
                </AppText>
                <View style={styles.typeRow}>
                  <Image
                    source={vm.icon}
                    tintColor={colors[vm.typeColor]}
                    style={styles.typeIcon}
                    accessible={false}
                  />
                  <AppText variant="small" color={vm.typeColor}>
                    {vm.typeLabel}
                  </AppText>
                </View>
              </View>
              <View style={styles.facts}>
                <View style={styles.fact}>
                  <AppText variant="label">{vm.whenTitle}</AppText>
                  <AppText variant="small" color="boira">
                    {vm.whenCard}
                  </AppText>
                </View>
                {vm.bestMoment ? (
                  <View style={styles.fact}>
                    <AppText variant="label">{vm.bestMomentTitle}</AppText>
                    <AppText variant="small" color="boira">
                      {vm.bestMoment}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <View style={styles.observation}>
                <AppText variant="heading" accessibilityRole="header">
                  {vm.descriptionTitle}
                </AppText>
                <AppText color="boira">{vm.description}</AppText>
              </View>
              {vm.particularity ? (
                <View style={styles.observation}>
                  <AppText variant="heading" accessibilityRole="header">
                    {vm.particularityTitle}
                  </AppText>
                  <AppText color="boira">{vm.particularity}</AppText>
                </View>
              ) : null}
              {vm.howToWatch ? (
                <View style={styles.observation}>
                  <AppText variant="heading" accessibilityRole="header">
                    {vm.howToWatchTitle}
                  </AppText>
                  <AppText color="boira">{vm.howToWatch}</AppText>
                </View>
              ) : null}
              <View style={styles.sourceRow}>
                <Image
                  source={infoIcon}
                  tintColor={colors.boira}
                  style={styles.sourceIcon}
                  accessible={false}
                />
                <AppText variant="small" color="boira">
                  {vm.source}
                </AppText>
              </View>
            </Animated.View>
          </ScrollView>
          <View style={styles.action}>
            {vm.past ? (
              <View style={styles.pastNotice} accessibilityRole="text">
                <AppText variant="label" color="boira">
                  {vm.pastLabel}
                </AppText>
              </View>
            ) : (
              <Button {...vm.recommendations} haptic />
            )}
            {!vm.past && vm.recommendations.message ? (
              <AppText variant="small" color="boira" accessibilityLiveRegion="polite">
                {vm.recommendations.message}
              </AppText>
            ) : null}
          </View>
        </>
      )}
      <LinearGradient
        pointerEvents="none"
        colors={gradients.statusScrim.colors}
        locations={gradients.statusScrim.locations}
        style={[styles.statusScrim, { height: insets.top + spacing.sm }]}
      />
      <BackButton {...vm.back} style={[styles.back, { top: insets.top + spacing.sm }]} />
      {/* Com la campana d'Explora: a sota, al costat de «On veure-ho», no es veia (TG-318). */}
      {vm.status === 'ok' && vm.alert ? (
        <PressableScale
          onPress={vm.alert.onPress}
          accessibilityRole="button"
          accessibilityLabel={vm.alert.label}
          style={[styles.alert, { top: insets.top + spacing.sm }]}
        >
          <Image
            source={alertIcon}
            tintColor={tint}
            style={styles.alertIcon}
            testID="event-alert-icon"
            accessible={false}
          />
        </PressableScale>
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  back: { position: 'absolute', left: spacing.md },
  alert: {
    position: 'absolute',
    right: spacing.md,
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  alertIcon: { width: sizes.icon, height: sizes.icon },
  statusScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
  error: { flex: 1 },
  scroll: { backgroundColor: colors.nit },
  content: { paddingHorizontal: spacing.ml, paddingBottom: spacing.lg },
  body: { gap: spacing.ms },
  heading: { gap: spacing.xs },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  typeIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  sourceIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  pastNotice: {
    minHeight: sizes.button,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  facts: { flexDirection: 'row', gap: spacing.sm },
  fact: {
    flex: 1,
    padding: spacing.ms,
    borderWidth: 1,
    borderColor: colors.vora,
    borderRadius: radii.lg,
    backgroundColor: colors.sheet,
    gap: spacing.xxs,
  },
  observation: { gap: spacing.sm },
  action: {
    backgroundColor: colors.nit,
    paddingHorizontal: spacing.ml,
    paddingVertical: spacing.ms,
    gap: spacing.sm,
  },
}));
