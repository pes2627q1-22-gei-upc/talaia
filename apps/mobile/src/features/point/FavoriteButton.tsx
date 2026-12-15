import { Image } from 'expo-image';
import { useEffect } from 'react';
import { View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';

import { useFavoriteViewModel } from './useFavoriteViewModel';

const outline = require('@/assets/images/point/heart-outline.svg');
const filled = require('@/assets/images/point/heart-filled.svg');

export function FavoriteButton({
  pointId,
  onErrorChange,
}: {
  pointId: string;
  onErrorChange?: (error: string | undefined) => void;
}) {
  const vm = useFavoriteViewModel(pointId);
  const styles = useStyles();
  const { colors } = useTheme();
  useEffect(() => {
    onErrorChange?.(vm.error);
  }, [onErrorChange, vm.error]);
  return (
    <View style={styles.container}>
      <PressableScale
        testID="favorite-button"
        accessibilityLabel={vm.label}
        accessibilityHint={vm.hint}
        accessibilityState={{ selected: vm.saved, disabled: vm.disabled }}
        disabled={vm.disabled}
        onPress={vm.press}
        haptic="selection"
        style={styles.button}
      >
        <Image
          source={vm.saved ? filled : outline}
          tintColor={vm.saved ? colors.far : colors.lluna}
          style={styles.icon}
          accessible={false}
        />
      </PressableScale>
      {vm.error && !onErrorChange ? (
        <AppText variant="small" color="tap" accessibilityRole="alert" style={styles.error}>
          {vm.error}
        </AppText>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: { alignItems: 'flex-end', gap: spacing.xs },
  button: {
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
  error: { backgroundColor: colors.nit, paddingHorizontal: spacing.sm },
}));
