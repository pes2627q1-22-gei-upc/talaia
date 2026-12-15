import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';

import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

const backIcon = require('@/assets/images/alerts/enrere.svg');

export type BackButtonProps = {
  /** El títol de la pantalla on torna. Amb `to`, el botó és una càpsula que ho diu (ADR-0043). */
  to?: string;
  /** On va si no hi ha historial (s'hi ha arribat per una notificació o un enllaç). */
  fallback?: Href;
  /** Etiqueta d'accessibilitat quan no hi ha `to` i «Enrere» no n'hi ha prou. */
  label?: string;
  onPress?: () => void;
  /** P. ex. mentre s'envia un formulari, que no es pot abandonar a mitges. */
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * L'únic enrere de l'app, del tema. Va en lloc del de la capçalera nativa, que des d'iOS 26 és de
 * vidre i en mode nit no es pot posar en vermell (ADR-0032).
 */
export function BackButton({
  to,
  fallback,
  label,
  onPress,
  disabled = false,
  style,
}: BackButtonProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const tint = useNightTint();
  const goBack = () => {
    // `canDismiss` i no `canGoBack`: les pestanyes sempre poden tornar a la primera, i això no és
    // historial. Només compta una pila amb alguna pantalla a sota.
    if (router.canDismiss()) router.back();
    else router.replace(fallback ?? '/');
  };
  return (
    <PressableScale
      onPress={onPress ?? goBack}
      disabled={disabled}
      accessibilityLabel={to ? t('nav.backTo', { to }) : (label ?? t('nav.back'))}
      accessibilityState={{ disabled }}
      style={[styles.back, to ? styles.withText : null, disabled && styles.disabled, style]}
    >
      <Image tintColor={tint} source={backIcon} style={styles.icon} accessible={false} />
      {to ? (
        <AppText variant="label" numberOfLines={1} style={styles.text}>
          {to}
        </AppText>
      ) : null}
    </PressableScale>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  back: {
    minWidth: sizes.touch,
    height: sizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  withText: { gap: spacing.xs, paddingLeft: spacing.sm, paddingRight: spacing.md },
  icon: { width: sizes.icon, height: sizes.icon },
  text: { flexShrink: 1 },
  // La mateixa opacitat que un `Button` desactivat.
  disabled: { opacity: 0.4 },
}));
