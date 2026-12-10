import { type ComponentRef, type ReactElement, type Ref, useState } from 'react';
import { TextInput, type TextInputProps, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing, typography } from '@/core/theme/tokens';

import { AppText } from './AppText';

/** La instància del camp, per a `ref` (p. ex. `focus()`). */
export type TextFieldInput = ComponentRef<typeof TextInput>;

/** Alçada mínima d'un camp de diverses línies. */
const MULTILINE_MIN_HEIGHT = 96;

type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  hideLabel?: boolean;
  leadingIcon?: ReactElement;
  /** Text d'error sota el camp; també pinta la vora. */
  error?: string | null;
  /** Per passar el focus d'un camp al següent amb «Següent» del teclat. */
  ref?: Ref<TextFieldInput>;
};

/**
 * Camp de text del design system (radi de formulari, 54 d'alçada). El focus i l'error canvien la
 * vora de cop: no és una animació, és un estat.
 */
export function TextField({
  label,
  hideLabel,
  leadingIcon,
  error,
  onFocus,
  onBlur,
  ref,
  ...rest
}: TextFieldProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.root}>
      {!hideLabel && (
        <AppText variant="small" color="boira">
          {label}
        </AppText>
      )}
      <View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={colors.boira}
          selectionColor={colors.far}
          keyboardAppearance="dark"
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            leadingIcon && styles.inputWithIcon,
            rest.multiline && styles.multiline,
            focused && styles.focused,
            error ? styles.invalid : null,
          ]}
          {...rest}
        />
        {leadingIcon && (
          <View pointerEvents="none" style={styles.leadingIcon}>
            {leadingIcon}
          </View>
        )}
      </View>
      {error ? (
        <AppText variant="small" color="tap" accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { gap: spacing.sm },
  input: {
    ...typography.body,
    color: colors.lluna,
    minHeight: sizes.button,
    paddingHorizontal: spacing.md,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  inputWithIcon: { paddingLeft: spacing.md + sizes.icon + spacing.sm },
  leadingIcon: {
    position: 'absolute',
    left: spacing.md,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  /** Diverses línies (les notes d'un pla): unes tres de fondària i el text comença a dalt. */
  multiline: {
    minHeight: MULTILINE_MIN_HEIGHT,
    paddingTop: spacing.ms,
    paddingBottom: spacing.ms,
    textAlignVertical: 'top',
  },
  focused: { borderColor: colors.far },
  invalid: { borderColor: colors.tap },
}));
