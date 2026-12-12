import { SymbolView } from 'expo-symbols';
import { type ComponentRef, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, findNodeHandle, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { TAB_ICONS } from '@/core/navigation/TabBar';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';

const ROWS = [
  { tab: '(explora)', name: 'tabs.explore', hint: 'onboarding.tabs.explore' },
  { tab: 'mapa', name: 'tabs.map', hint: 'onboarding.tabs.map' },
  { tab: 'calendari', name: 'tabs.calendar', hint: 'onboarding.tabs.calendar' },
  { tab: 'perfil', name: 'tabs.profile', hint: 'onboarding.tabs.profile' },
] as const;

/**
 * Les quatre pestanyes (04B): una capa damunt de les pantalles, sota la barra de veritat, que queda
 * ressaltada i es pot tocar (tocar-ne una tanca la capa). `bottom` és l'alçada de la barra.
 */
export function TabsTour({ bottom, onStart }: { bottom: number; onStart: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const title = useRef<ComponentRef<typeof View>>(null);

  // VoiceOver i TalkBack van directament a la targeta.
  useEffect(() => {
    const node = findNodeHandle(title.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, []);

  return (
    <Animated.View entering={FadeIn.duration(motion.base)} style={[styles.scrim, { bottom }]}>
      <Animated.View
        entering={
          reduceMotion
            ? FadeIn.duration(motion.base)
            : FadeInDown.duration(motion.slow).easing(motion.enter)
        }
        style={styles.card}
      >
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View ref={title} accessible accessibilityRole="header">
            <AppText variant="title">{t('onboarding.tabs.title')}</AppText>
          </View>
          <AppText variant="small" color="boira">
            {t('onboarding.tabs.message')}
          </AppText>
          {ROWS.map((row) => (
            <View key={row.tab} style={styles.row} accessible>
              <View style={styles.iconBox}>
                <SymbolView
                  name={TAB_ICONS[row.tab]!}
                  tintColor={colors.far}
                  size={sizes.icon}
                  style={styles.icon}
                />
              </View>
              <View style={styles.flex}>
                <AppText variant="label">{t(row.name)}</AppText>
                <AppText variant="small" color="boira">
                  {t(row.hint)}
                </AppText>
              </View>
            </View>
          ))}
          <AppText variant="small" color="boira">
            {t('onboarding.tabs.index')}
          </AppText>
          <Button label={t('onboarding.tabs.start')} onPress={onStart} />
          <AppText variant="caption" color="boira">
            {t('onboarding.tabs.footer')}
          </AppText>
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'flex-end',
    padding: spacing.md,
    backgroundColor: `${colors.nit}D9`,
  },
  card: {
    maxHeight: '100%',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.far,
    backgroundColor: colors.sheet,
  },
  // Compacta com al Figma (04B): la capa no ha de tapar tota la pantalla.
  content: { gap: spacing.sm, padding: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  iconBox: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.crep,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  flex: { flex: 1, gap: spacing.xxs },
}));
