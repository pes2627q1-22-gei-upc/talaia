import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { makeStyles } from '@/core/theme/theme';
import { motion, radii, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';

import { showMapHint } from './onboardingModel';
import { useOnboardingActions, useOnboardingQuery } from './onboardingRepository';

/** Si toca la pista del Mapa (08): el primer cop que s'obre, després de la capa de les pestanyes. */
export function useMapHint() {
  const { data } = useOnboardingQuery();
  const { dismissMapHint } = useOnboardingActions();
  return { visible: data ? showMapHint(data) : false, dismiss: dismissMapHint };
}

/** La pista del Mapa (08): una targeta a baix amb «D'acord». */
export function MapHintCard({ onDismiss }: { onDismiss: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={
        reduceMotion
          ? FadeIn.duration(motion.base)
          : FadeInDown.duration(motion.base).easing(motion.enter)
      }
      style={styles.card}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.text}>
        <AppText variant="label" accessibilityRole="header">
          {t('onboarding.mapHint.title')}
        </AppText>
        <AppText variant="small" color="boira">
          {t('onboarding.mapHint.message')}
        </AppText>
      </View>
      <Button variant="secondary" label={t('onboarding.mapHint.ok')} onPress={onDismiss} />
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.ms,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.far,
    backgroundColor: colors.crep,
  },
  text: { gap: spacing.xs },
}));
