import { Image } from 'expo-image';
import type { PropsWithChildren } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { AdjustSearchSheet } from './AdjustSearchSheet';
import { AskSheet } from './AskSheet';
import { PlansSection } from './PlansSection';
import { TonightCard } from './TonightCard';
import { TonightPlanCard } from './TonightPlanCard';
import { useExploreViewModel } from './useExploreViewModel';

const searchIcon = require('@/assets/images/explora/cerca.svg');
const alertIcon = require('@/assets/images/profile/alerts.svg');
const constellationIcon = require('@/assets/images/explora/constellacions.svg');
const chevronIcon = require('@/assets/images/calendar/chevron-down.svg');

/** Entrada en cascada, com `Screen`: fosa i 6 pt, com a molt 6 blocs. */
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

/** Explora (redisseny, pantalla 05A): l'inici de l'app. */
export function ExploreScreen() {
  const styles = useStyles();
  const tint = useNightTint();
  const { colors } = useTheme();
  const vm = useExploreViewModel();

  return (
    <View style={styles.root}>
      {/*
        L'àrea segura de dalt hi val a les dues plataformes (a Android, la capçalera quedava sota
        l'hora). La de baix ja la deixa la barra de pestanyes, que queda a sota (ADR-0037).
      */}
      <SafeAreaView edges={['top']} style={styles.root} testID="explore-safe-area">
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Enter index={0}>
            <View style={styles.header}>
              <View style={styles.flex}>
                <AppText variant="display" accessibilityRole="header">
                  {vm.title}
                </AppText>
                <AppText variant="body" color="boira">
                  {vm.subtitle}
                </AppText>
              </View>
              <PressableScale
                onPress={vm.alerts.onPress}
                accessibilityLabel={vm.alerts.label}
                style={styles.iconButton}
              >
                <Image
                  source={alertIcon}
                  tintColor={tint}
                  style={styles.icon}
                  testID="explore-alert-icon"
                  accessible={false}
                />
              </PressableScale>
            </View>
          </Enter>

          <TonightPlanCard />

          <Enter index={1}>
            <PressableScale
              haptic
              onPress={vm.ask.onPress}
              accessibilityLabel={vm.ask.label}
              accessibilityHint={vm.ask.hint}
              style={styles.ask}
            >
              <Image
                source={searchIcon}
                tintColor={colors.far}
                style={styles.icon}
                accessible={false}
              />
              <View style={styles.flex}>
                <AppText variant="label" numberOfLines={1}>
                  {vm.ask.label}
                </AppText>
                <AppText variant="small" color="boira" numberOfLines={1}>
                  {vm.ask.hint}
                </AppText>
              </View>
              <Image
                source={chevronIcon}
                tintColor={tint}
                style={styles.chevron}
                accessible={false}
              />
            </PressableScale>
            <PressableScale
              onPress={vm.ask.settings.onPress}
              accessibilityLabel={vm.ask.settings.accessibilityLabel}
              style={styles.settings}
            >
              <AppText variant="small" color="boira" numberOfLines={1} style={styles.flex}>
                {vm.ask.settings.summary}
              </AppText>
              <AppText variant="label" color="far">
                {vm.ask.settings.actionLabel}
              </AppText>
            </PressableScale>
          </Enter>

          <View style={styles.section}>
            <Enter index={2}>
              <View style={styles.section}>
                <AppText variant="heading" accessibilityRole="header">
                  {vm.tonight.title}
                </AppText>
                <TonightCard card={vm.tonight.card} />
              </View>
            </Enter>

            <Enter index={3}>
              <PressableScale
                onPress={vm.constellations.onPress}
                accessibilityLabel={vm.constellations.label}
                accessibilityHint={vm.constellations.hint}
                style={styles.constellations}
              >
                <Image
                  source={constellationIcon}
                  tintColor={colors.far}
                  style={styles.icon}
                  accessible={false}
                />
                <View style={styles.flex}>
                  <AppText variant="label">{vm.constellations.label}</AppText>
                  <AppText variant="small" color="boira">
                    {vm.constellations.hint}
                  </AppText>
                </View>
                <Image
                  source={chevronIcon}
                  tintColor={tint}
                  style={styles.chevron}
                  accessible={false}
                />
              </PressableScale>
            </Enter>
          </View>

          {vm.week.state === 'error' && (
            <Enter index={4}>
              <View style={styles.section}>
                <AppText variant="heading" accessibilityRole="header">
                  {vm.week.title}
                </AppText>
                <StateMessage
                  title={vm.week.errorLabel}
                  action={{ label: vm.week.retryLabel, onPress: vm.week.onRetry }}
                />
              </View>
            </Enter>
          )}
          {(vm.week.state === 'loading' ||
            (vm.week.state === 'ready' && vm.week.items.length > 0)) && (
            <Enter index={4}>
              <View style={styles.section}>
                <AppText variant="heading" accessibilityRole="header">
                  {vm.week.title}
                </AppText>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.week}
                  style={styles.weekScroll}
                >
                  {vm.week.state === 'loading'
                    ? [0, 1].map((key) => (
                        <View key={key} style={styles.eventCard} testID="week-skeleton">
                          <Skeleton height={sizes.icon} width={sizes.icon} />
                          <Skeleton height={16} width="70%" />
                          <Skeleton height={14} width="50%" />
                        </View>
                      ))
                    : vm.week.items.map((event) => (
                        <PressableScale
                          key={event.id}
                          onPress={event.onPress}
                          accessibilityLabel={`${event.name}, ${event.detail}`}
                          style={styles.eventCard}
                        >
                          <Image
                            source={event.icon}
                            tintColor={colors.far}
                            style={styles.icon}
                            accessible={false}
                          />
                          <AppText variant="label" numberOfLines={2}>
                            {event.name}
                          </AppText>
                          <AppText variant="small" color="boira" numberOfLines={1}>
                            {event.when}
                          </AppText>
                        </PressableScale>
                      ))}
                </ScrollView>
              </View>
            </Enter>
          )}

          <PlansSection />
        </ScrollView>
      </SafeAreaView>

      <AskSheet sheet={vm.askSheet} />
      <AdjustSearchSheet adjust={vm.adjust} />
    </View>
  );
}

/** Amplada d'una targeta de la setmana: n'hi caben dues i mitja, i es veu que hi ha més a la dreta. */
const EVENT_CARD_WIDTH = 150;

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  flex: { flex: 1 },
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.ms },
  iconButton: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  // El cercador mana a la pantalla: vora en `far` i més alt que una fila (proposta A, 08/12).
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: sizes.button + spacing.ms,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.far,
    backgroundColor: colors.sheet,
  },
  settings: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.touch,
  },
  chevron: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
    transform: [{ rotate: '-90deg' }],
  },
  section: { gap: spacing.ms },
  constellations: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: sizes.touch,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  // La llista horitzontal arriba fins a les vores de la pantalla.
  weekScroll: { marginHorizontal: -spacing.ml },
  week: { gap: spacing.sm, paddingHorizontal: spacing.ml },
  eventCard: {
    width: EVENT_CARD_WIDTH,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
}));
