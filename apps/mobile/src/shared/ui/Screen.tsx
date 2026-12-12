import type { PropsWithChildren, ReactNode } from 'react';

import Animated, { FadeInDown } from 'react-native-reanimated';
import { type Edges, SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/core/theme/theme';
import { motion, spacing } from '@/core/theme/tokens';

import { AppText } from './AppText';
import type { BackButtonProps } from './BackButton';
import { type CloseButtonProps, ScreenHeader } from './ScreenHeader';

type ScreenProps = PropsWithChildren<{
  title: string;
  subtitle?: ReactNode;
  headerAction?: ReactNode;
  /** Vores on s'aplica l'àrea segura. */
  edges?: Edges;
  /**
   * Una pantalla de consulta de la pila (`/plans`): `ScreenHeader` amb l'enrere i el títol al costat.
   * El de la capçalera nativa és de vidre des d'iOS 26 i en mode nit no es pot posar en vermell
   * (ADR-0032).
   */
  back?: BackButtonProps;
  /** Passa el títol sota l’enrere si no hi cap al costat. */
  stackedHeader?: boolean;
  /** Una tasca (`/pla/[id]` mentre carrega): `ScreenHeader` amb el títol i la ✕. */
  close?: CloseButtonProps;
  /**
   * Va a sota del cos, fora de l'àrea segura de baix: la barra de pestanyes de les pantalles de la
   * pila arrel (`StackTabBar`, ADR-0043), que ja aparta la seva.
   */
  footer?: ReactNode;
  /** Deixa que el contingut desplaçable arribi fins al peu de la pantalla. */
  flushBottom?: boolean;
}>;

/** Entrada del primer cop que es munta una pantalla: fosa i 6 pt, sense fer esperar. */
const enter = (delay: number) =>
  FadeInDown.duration(motion.base)
    .delay(delay)
    .easing(motion.enter)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] });

/**
 * Esquelet comú d'una pantalla: fons de nit, títol i subtítol. Les pestanyes porten el títol de la
 * marca; les pantalles de la pila, la capçalera única (`ScreenHeader`).
 */
export function Screen({
  title,
  subtitle,
  edges,
  back,
  close,
  footer,
  headerAction,
  stackedHeader,
  flushBottom,
  children,
}: ScreenProps) {
  const styles = useStyles();
  return (
    <SafeAreaView
      edges={edges ?? (footer ? ['top', 'left', 'right'] : undefined)}
      style={styles.safeArea}
    >
      <Animated.View entering={enter(0)} style={styles.header}>
        {back || close ? (
          <ScreenHeader
            title={title}
            back={back}
            close={close}
            right={headerAction}
            stacked={stackedHeader}
          />
        ) : (
          <AppText variant="display" accessibilityRole="header">
            {title}
          </AppText>
        )}
        {subtitle ? (
          <AppText variant="body" color="boira">
            {subtitle}
          </AppText>
        ) : null}
      </Animated.View>
      <Animated.View
        entering={enter(motion.stagger)}
        style={[styles.body, flushBottom && styles.flushBottom]}
      >
        {children}
      </Animated.View>
      {footer}
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  safeArea: {
    flex: 1,
    backgroundColor: colors.nit,
  },
  header: {
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  body: {
    flex: 1,
    padding: spacing.ml,
    gap: spacing.md,
  },
  flushBottom: { paddingBottom: 0 },
}));
