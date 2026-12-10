import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';

const radiant = require('@/assets/images/event/radiant.svg');

const STARS = 12;
/** Estels i estrelles fugaces: dibuix, no són tokens. */
const STAR_SIZE = { min: 1, max: 2.4 };
const METEOR_WIDTH = 1.5;
/** Traços de les estrelles fugaces del cel. */
const METEORS = [
  { left: '48%', top: '48%', length: 60 },
  { left: '38%', top: '69%', length: 44 },
  { left: '57%', top: '74%', length: 38 },
] as const;

/** Generador pseudoaleatori amb llavor (mulberry32): el mateix esdeveniment, el mateix cel. */
export function random(seed: string) {
  let state = [...seed].reduce(
    (hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619),
    2166136261,
  );
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

type EventSkyProps = {
  seed: string;
  icon: ImageSource;
  /** Pluges d'estels: les estrelles fugaces surten del radiant. */
  meteors: boolean;
  caption: string;
  topInset: number;
};

/** Targeta del cel de la fitxa (mockup 09): el radiant amb la icona del fenomen, sobre l'horitzó. */
export function EventSky({ seed, icon, meteors, caption, topInset }: EventSkyProps) {
  const nightTint = useNightTint();
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors, gradients } = useTheme();
  const stars = useMemo(() => {
    const next = random(seed);
    return Array.from({ length: STARS }, () => {
      const size = STAR_SIZE.min + next() * (STAR_SIZE.max - STAR_SIZE.min);
      return {
        left: `${(next() * 100).toFixed(1)}%` as const,
        top: `${(next() * 92).toFixed(1)}%` as const,
        width: size,
        height: size,
        borderRadius: size / 2,
        opacity: 0.3 + next() * 0.65,
      };
    });
  }, [seed]);

  return (
    <View
      style={[styles.card, { height: sizes.eventSky * 1.5 + topInset + sizes.touch }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={caption}
    >
      <LinearGradient
        colors={gradients.eventSky.colors}
        locations={gradients.eventSky.locations}
        style={StyleSheet.absoluteFill}
      />
      {stars.map((star, index) => (
        <View key={index} style={[styles.star, star]} />
      ))}
      {meteors
        ? METEORS.map(({ left, top, length }) => (
            <View key={left} style={[styles.meteor, { left, top, width: length }]} />
          ))
        : null}
      <View style={[styles.radiant, { top: topInset + sizes.touch + spacing.md }]}>
        {meteors ? (
          <>
            <View style={styles.radiantCircle} />
            <AppText variant="tag" color="far">
              {t('event.radiant')}
            </AppText>
          </>
        ) : (
          <View style={styles.phenomenon}>
            <Image tintColor={nightTint} source={radiant} style={styles.ring} accessible={false} />
            <Image source={icon} tintColor={colors.far} style={styles.icon} accessible={false} />
          </View>
        )}
      </View>
      <LinearGradient colors={['transparent', colors.nit]} style={styles.horizon} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    marginHorizontal: -spacing.ml,
    overflow: 'hidden',
  },
  star: { position: 'absolute', backgroundColor: colors.lluna },
  radiant: {
    position: 'absolute',
    right: spacing.xl,
    top: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  radiantCircle: {
    width: sizes.eventRadiant,
    height: sizes.eventRadiant,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.far,
  },
  phenomenon: {
    width: sizes.eventRadiant,
    height: sizes.eventRadiant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: { position: 'absolute', width: sizes.eventRadiant, height: sizes.eventRadiant },
  icon: { width: sizes.iconSmall, height: sizes.iconSmall },
  meteor: {
    position: 'absolute',
    height: METEOR_WIDTH,
    borderRadius: METEOR_WIDTH,
    backgroundColor: colors.boira,
    transform: [{ rotate: '35deg' }],
  },
  horizon: { position: 'absolute', left: 0, right: 0, bottom: 0, height: sizes.eventSky },
}));
