import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';

import { AppText } from './AppText';
import { BackButton, type BackButtonProps } from './BackButton';
import { PressableScale } from './PressableScale';

const closeIcon = require('@/assets/images/profile/close.svg');

export type CloseButtonProps = {
  onPress: () => void;
  /** Etiqueta d'accessibilitat; per defecte, «Tanca». */
  label?: string;
};

type ScreenHeaderProps = {
  /** El mateix text que el botó o la fila que hi porta. */
  title: string;
  /** Pantalla de consulta: l'enrere a l'esquerra i el títol al costat. */
  back?: BackButtonProps;
  /** Tasca, que puja des de baix: el títol a l'esquerra i la ✕ a la dreta. */
  close?: CloseButtonProps;
  /** Permet que el títol passi a sota quan no cap al costat de l’enrere. */
  stacked?: boolean;
  /** Una acció a la dreta, abans de la ✕. */
  right?: ReactNode;
};

/**
 * L'única capçalera de les pantalles de la pila arrel (ADR-0043, docs/redisseny/01-marc-de-navegacio.md):
 * les de consulta tornen amb `BackButton`, i les tasques es tanquen amb la ✕.
 */
export function ScreenHeader({ title, back, close, right, stacked = false }: ScreenHeaderProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const tint = useNightTint();
  return (
    <View style={[styles.header, stacked && styles.adaptive]}>
      {back ? <BackButton {...back} style={styles.center} /> : null}
      <AppText
        variant="heading"
        accessibilityRole="header"
        numberOfLines={stacked ? undefined : 2}
        style={[styles.title, stacked && styles.adaptiveTitle]}
      >
        {title}
      </AppText>
      {right}
      {close ? (
        <PressableScale
          onPress={close.onPress}
          accessibilityLabel={close.label ?? t('nav.close')}
          style={styles.close}
        >
          <Image tintColor={tint} source={closeIcon} style={styles.icon} accessible={false} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: sizes.touch,
  },
  adaptive: { flexWrap: 'wrap' },
  adaptiveTitle: { flexGrow: 0, flexShrink: 0, maxWidth: '100%' },
  center: { alignSelf: 'center' },
  // Ocupa el que queda i baixa de línia amb els títols llargs (es, en).
  title: { flexGrow: 1, flexShrink: 1 },
  // Com `BackButton` sense text: rodó, de 44, sobre `sheet` amb la vora `vora`.
  close: {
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
}));
