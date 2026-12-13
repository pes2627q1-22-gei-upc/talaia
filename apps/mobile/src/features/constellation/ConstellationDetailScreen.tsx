import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing, typography } from '@/core/theme/tokens';
import { constellationIllustrations } from '@/features/constellations/constellationIllustrations';
import { random } from '@/features/event/EventSky';
import { ActionBar } from '@/shared/ui/ActionBar';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import {
  type TonightSection,
  useConstellationDetailViewModel,
} from './useConstellationDetailViewModel';

const appear = FadeIn.duration(motion.base).reduceMotion(ReduceMotion.System);
const clockIcon = require('@/assets/images/explora/rellotge.svg');
const findIcon = require('@/assets/images/point/directions.svg');
const mythIcon = require('@/assets/images/explora/constellacions.svg');
const infoIcon = require('@/assets/images/point/info.svg');

const STARS = 28;
/** Estrelles del cel: dibuix, no són tokens. */
const STAR_SIZE = { min: 1, max: 2.6 };

/** Targeta del cel (mockup 16 de la Incepció): el nom a dalt i cap on mirar a la dreta. */
function Sky({
  seed,
  name,
  compass,
  illustration,
}: {
  seed: string;
  name: string;
  compass?: string;
  /** La figura de la constel·lació, la mateixa de la llista. */
  illustration?: number;
}) {
  const styles = useStyles();
  const { gradients } = useTheme();
  const tint = useNightTint();
  const stars = useMemo(() => {
    const next = random(seed);
    return Array.from({ length: STARS }, () => {
      const size = STAR_SIZE.min + next() * (STAR_SIZE.max - STAR_SIZE.min);
      return {
        left: `${(next() * 100).toFixed(1)}%` as const,
        top: `${(next() * 100).toFixed(1)}%` as const,
        width: size,
        height: size,
        borderRadius: size / 2,
        opacity: 0.25 + next() * 0.7,
      };
    });
  }, [seed]);
  return (
    <View style={styles.sky} accessible={false} importantForAccessibility="no-hide-descendants">
      <LinearGradient
        colors={gradients.eventSky.colors}
        locations={gradients.eventSky.locations}
        style={StyleSheet.absoluteFill}
      />
      {stars.map((star, index) => (
        <View key={index} style={[styles.star, star]} />
      ))}
      {illustration ? (
        <View style={styles.figure} testID="constellation-figure">
          <Image
            source={illustration}
            tintColor={tint}
            style={styles.figureImage}
            accessible={false}
          />
        </View>
      ) : null}
      <View style={styles.skyTop}>
        <AppText variant="title">{name}</AppText>
        {compass ? (
          <AppText variant="label" color="boira">
            {compass}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

/** Una fila amb icona, títol i text («Quan la veuràs», «Com trobar-la»). */
function InfoRow({ icon, title, text }: { icon: ImageSource; title: string; text: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Image source={icon} tintColor={colors.jus} style={styles.rowIcon} accessible={false} />
      <View style={styles.rowText}>
        <AppText variant="label">{title}</AppText>
        <AppText color="boira">{text}</AppText>
      </View>
    </View>
  );
}

function Tonight({
  section,
  titles,
}: {
  section: TonightSection;
  titles: { when: string; find: string };
}) {
  const styles = useStyles();
  if (section.status === 'loading') {
    return (
      <View style={styles.rows} testID="constellation-tonight-loading">
        <Skeleton height={typography.body.lineHeight * 2} />
        <Skeleton height={typography.body.lineHeight * 2} width="80%" />
      </View>
    );
  }
  if (section.status === 'error') {
    return (
      <View style={styles.rows} accessibilityLiveRegion="polite">
        <AppText color="boira">{section.message}</AppText>
        <Button label={section.retryLabel} variant="secondary" onPress={section.retry} />
      </View>
    );
  }
  return (
    <View style={styles.rows}>
      <View style={styles.chips}>
        {[section.visibility, section.from].map((label) => (
          <View key={label} style={styles.chip}>
            <AppText variant="chip" color="jus">
              {label}
            </AppText>
          </View>
        ))}
      </View>
      {section.status === 'hidden' ? (
        <InfoRow icon={clockIcon} title={titles.when} text={section.message} />
      ) : (
        <>
          <InfoRow icon={clockIcon} title={titles.when} text={section.when} />
          <InfoRow icon={findIcon} title={titles.find} text={section.find} />
        </>
      )}
    </View>
  );
}

/**
 * Fitxa d'una constel·lació (HU33), com el mockup 16 de la Incepció. A sota, fora del scroll,
 * «Apunta al cel» (TG-247) i «On veure-la» (TG-213), com a la fitxa del fenomen.
 */
export function ConstellationDetailScreen({ code }: { code: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useConstellationDetailViewModel(code);
  return (
    <Screen
      title={vm.title}
      back={vm.back}
      footer={vm.status === 'ok' ? <ActionBar actions={vm.actions} /> : undefined}
    >
      {vm.status === 'loading' ? (
        <View style={styles.body} testID="constellation-loading">
          <Skeleton height={sizes.eventSky * 2} radius="lg" />
          <Skeleton height={typography.display.lineHeight} width="50%" />
          <Skeleton height={typography.body.lineHeight * 2} />
          <Skeleton height={typography.body.lineHeight * 5} radius="lg" />
        </View>
      ) : vm.status !== 'ok' ? (
        <StateMessage
          title={vm.errorTitle}
          message={vm.errorMessage}
          action={vm.status === 'error' ? { label: vm.retryLabel, onPress: vm.retry } : undefined}
          fill
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Animated.View entering={appear} style={styles.body}>
            <Sky
              seed={vm.skySeed}
              illustration={constellationIllustrations[code]}
              name={vm.name}
              compass={vm.tonight.status === 'visible' ? vm.tonight.compass : undefined}
            />
            <AppText variant="display" accessibilityRole="header">
              {vm.name}
            </AppText>
            <Tonight section={vm.tonight} titles={{ when: vm.whenTitle, find: vm.findTitle }} />
            <View style={styles.myth}>
              <View style={styles.eyebrow}>
                <Image
                  source={mythIcon}
                  tintColor={colors.far}
                  style={styles.smallIcon}
                  accessible={false}
                />
                <AppText variant="overline" color="far" accessibilityRole="header">
                  {vm.mythTitle}
                </AppText>
              </View>
              <AppText color="boira">{vm.myth}</AppText>
              {vm.source ? (
                <View style={styles.source}>
                  <View style={styles.sourceRow}>
                    <Image
                      source={infoIcon}
                      tintColor={colors.far}
                      style={styles.smallIcon}
                      accessible={false}
                    />
                    <AppText variant="small" color="boira" style={styles.fill}>
                      {vm.source.text}
                    </AppText>
                  </View>
                  <View style={styles.links}>
                    {[vm.source.openSource, vm.source.openLicence].map((link) => (
                      <PressableScale
                        key={link.label}
                        onPress={link.onPress}
                        accessibilityRole="link"
                        accessibilityLabel={link.label}
                        style={styles.link}
                      >
                        <AppText variant="link" color="far">
                          {link.label}
                        </AppText>
                      </PressableScale>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          </Animated.View>
        </ScrollView>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { paddingBottom: spacing.lg },
  body: { gap: spacing.md },
  fill: { flex: 1 },
  sky: {
    height: sizes.eventSky * 2,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.vora,
    overflow: 'hidden',
  },
  star: { position: 'absolute', backgroundColor: colors.lluna },
  figure: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  figureImage: { width: sizes.eventSky * 1.5, height: sizes.eventSky * 1.5 },
  skyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: sizes.chip,
    justifyContent: 'center',
    paddingHorizontal: spacing.ms,
    borderRadius: radii.pill,
    backgroundColor: colors.vel,
  },
  rows: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  rowIcon: { width: sizes.iconSmall + spacing.xs, height: sizes.iconSmall + spacing.xs },
  rowText: { flex: 1, gap: spacing.xxs },
  myth: {
    gap: spacing.sm,
    padding: spacing.ml,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.vel,
  },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  smallIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  source: {
    gap: spacing.xxs,
    marginTop: spacing.xs,
    paddingTop: spacing.ms,
    borderTopWidth: 1,
    borderTopColor: colors.vora,
  },
  sourceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  link: { minHeight: sizes.touch, justifyContent: 'center' },
}));
