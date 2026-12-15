import { Image, type ImageSource } from 'expo-image';
import { Children, Fragment, isValidElement, type PropsWithChildren } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';

import { AppText } from './AppText';
import { PressableScale } from './PressableScale';
import { Toggle } from './Toggle';

const chevronIcon = require('@/assets/images/calendar/chevron-down.svg');

export type ListRowProps = {
  icon: ImageSource | number;
  title: string;
  /** El valor a la dreta («2 propers», «Català»). Sense, la fila no en porta. */
  detail?: string;
  onPress?: () => void;
  /** Un interruptor en lloc de la fletxa (Mode nit): la fila no es prem. */
  toggle?: { value: boolean; onValueChange: (value: boolean) => void };
  /** Una acció que no torna (Tanca la sessió): títol i icona en `perill`, sense fletxa. */
  danger?: boolean;
  disabled?: boolean;
};

/**
 * Una fila d'una llista dins d'una targeta (`ListCard`): icona `pedra`, títol, el valor a la dreta i
 * la fletxa (docs/redisseny/01-marc-de-navegacio.md, pantalla 18).
 */
export function ListRow({ icon, title, detail, onPress, toggle, danger, disabled }: ListRowProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const content = (
    <>
      <Image
        source={icon}
        tintColor={danger ? colors.perill : colors.pedra}
        style={styles.icon}
        accessible={false}
      />
      <AppText
        variant="label"
        color={danger ? 'perill' : 'lluna'}
        numberOfLines={2}
        style={styles.title}
      >
        {title}
      </AppText>
      {detail ? (
        <AppText variant="small" color="boira" numberOfLines={1} style={styles.detail}>
          {detail}
        </AppText>
      ) : null}
      {toggle ? (
        <Toggle
          value={toggle.value}
          onValueChange={toggle.onValueChange}
          accessibilityLabel={title}
        />
      ) : onPress && !danger ? (
        <Image
          source={chevronIcon}
          tintColor={colors.boira}
          style={styles.chevron}
          accessible={false}
        />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.row, disabled && styles.disabled]}
    >
      {content}
    </PressableScale>
  );
}

/** La targeta de les files: `card` amb la vora `linia`, i una línia `linia` entre fila i fila. */
export function ListCard({ children }: PropsWithChildren) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, index) => (
        <Fragment key={isValidElement(child) ? child.key : index}>
          {index > 0 ? <View style={styles.separator} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  separator: { height: 1, backgroundColor: colors.linia },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: sizes.button,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  title: { flex: 1 },
  detail: { flexShrink: 1, maxWidth: '50%', textAlign: 'right' },
  chevron: { width: sizes.iconSmall, height: sizes.iconSmall, transform: [{ rotate: '-90deg' }] },
  disabled: { opacity: 0.4 },
}));
