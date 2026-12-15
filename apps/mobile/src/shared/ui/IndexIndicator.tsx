import type { IndexVisibilitat } from '@talaia/shared';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/core/theme/tokens';

import { AppText } from './AppText';

type IndexIndicatorProps = {
  index: IndexVisibilitat | null;
  /** `md`: xifra amb la franja a sota (llistes). `lg`: només la xifra (detall del punt). */
  size?: 'sm' | 'md' | 'lg';
  /**
   * Afegeix «/100» petit al costat de la xifra, perquè no sembli un percentatge ni una nota sense
   * escala (troballes 20 i 21 de les proves del Sprint 2, TG-298).
   */
  withScale?: boolean;
  /** Mostra l'escala i la franja en columna a la dreta de la xifra. */
  layout?: 'stacked' | 'side';
};

/**
 * Xifra de l'índex amb el color de la seva franja. La franja arriba de l'API i és el nom del token
 * de color: l'app no calcula cap llindar (P12, TG-98).
 */
export function IndexIndicator({
  index,
  size = 'md',
  withScale = false,
  layout = 'stacked',
}: IndexIndicatorProps) {
  const { t } = useTranslation();
  if (!index)
    return (
      <AppText variant="heading" color="boira">
        {t('index.unavailable')}
      </AppText>
    );
  const value = Math.round(Math.min(100, Math.max(0, index.valor)));
  const level = t(`index.level.${index.franja}`);

  if (layout === 'side')
    return (
      <View accessible accessibilityLabel={t('index.a11y', { value, level })} style={styles.side}>
        <AppText variant="indexMd" color={index.franja}>
          {value}
        </AppText>
        <View>
          {withScale && (
            <AppText variant="small" color="boira">
              {t('index.scale')}
            </AppText>
          )}
          <AppText variant="overline" color={index.franja}>
            {level}
          </AppText>
        </View>
      </View>
    );

  return (
    <View
      accessible
      accessibilityLabel={t('index.a11y', { value, level })}
      style={size !== 'lg' && styles.md}
    >
      <View style={styles.value}>
        <AppText
          variant={size === 'lg' ? 'indexLg' : size === 'sm' ? 'title' : 'indexMd'}
          color={index.franja}
        >
          {value}
        </AppText>
        {withScale ? (
          <AppText variant="small" color="boira">
            {t('index.scale')}
          </AppText>
        ) : null}
      </View>
      {size !== 'lg' ? (
        <AppText variant="overline" color={index.franja}>
          {level}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  side: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  md: { alignItems: 'center', gap: spacing.xs / 2 },
  value: { flexDirection: 'row', alignItems: 'baseline' },
});
