import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';

import { Button, type ButtonVariant } from './Button';

export type ActionBarButton = {
  label: string;
  onPress: () => void;
  variant?: Extract<ButtonVariant, 'primary' | 'secondary'>;
  disabled?: boolean;
};

/**
 * A partir d'aquesta mida de lletra del sistema, dos botons no hi caben de costat amb l'etiqueta
 * sencera (`Button` no la talla): un sota l'altre.
 */
export const ACTION_BAR_STACK_FONT_SCALE = 1.3;

/**
 * Les accions fixes a sota d'una fitxa (fenomen, constel·lació), fora del scroll i per sobre de la
 * barra: el secundari a l'esquerra i el principal a la dreta, a parts iguals. Amb un sol botó,
 * ocupa tota l'amplada. `children` va a sota dels botons (un avís, per exemple).
 */
export function ActionBar({
  actions,
  children,
}: {
  actions: readonly ActionBarButton[];
  children?: ReactNode;
}) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  const stacked = actions.length > 1 && fontScale >= ACTION_BAR_STACK_FONT_SCALE;
  return (
    <View style={styles.bar}>
      {actions.length ? (
        <View style={[styles.row, stacked && styles.column]} testID="action-bar-row">
          {actions.map((action) => (
            <Button
              key={action.label}
              {...action}
              haptic
              style={stacked ? undefined : styles.button}
            />
          ))}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bar: {
    backgroundColor: colors.nit,
    paddingHorizontal: spacing.ml,
    paddingVertical: spacing.ms,
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', gap: spacing.sm },
  column: { flexDirection: 'column' },
  button: { flex: 1, minWidth: 0, paddingHorizontal: spacing.sm },
}));
