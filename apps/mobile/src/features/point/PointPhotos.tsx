import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { PhotoSourceSheet } from '@/core/photos/PhotoSourceSheet';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';

import { PointGallery } from './PointGallery';
import { useAddPointPhotoViewModel } from './useAddPointPhotoViewModel';

const addIcon = require('@/assets/images/observations/add.svg');

/**
 * Secció «Fotos» de la fitxa, després dels factors (docs/redisseny/05-fitxa-i-pla.md): la galeria
 * de les aprovades (TG-219) i, al final de la fila, el quadrat «+» d'«Afegeix una foto» (TG-217).
 */
export function PointPhotos({ pointId }: { pointId: string }) {
  const vm = useAddPointPhotoViewModel(pointId);
  const styles = useStyles();
  const { colors } = useTheme();
  const [choosing, setChoosing] = useState(false);
  // A iOS, VoiceOver no llegeix sol el missatge que apareix (com a `useMapViewModel`).
  const announcement = vm.error || (vm.sent ? vm.sentMessage : '');
  useEffect(() => {
    if (announcement && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(announcement);
    }
  }, [announcement]);
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {vm.title}
      </AppText>
      <PointGallery
        pointId={pointId}
        addTile={
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={vm.sending ? vm.sendingLabel : vm.addLabel}
            accessibilityState={{ disabled: vm.disabled, busy: vm.sending }}
            disabled={vm.disabled}
            onPress={() => setChoosing(true)}
            style={[styles.add, vm.disabled && styles.disabled]}
          >
            <Image
              source={addIcon}
              tintColor={colors.far}
              style={styles.addIcon}
              accessible={false}
            />
          </PressableScale>
        }
      />
      <View accessibilityLiveRegion="polite" style={styles.status}>
        {vm.error ? (
          <AppText variant="small" color="tap" accessibilityRole="alert">
            {vm.error}
          </AppText>
        ) : vm.sending ? (
          <AppText variant="small" color="boira">
            {vm.sendingLabel}
          </AppText>
        ) : vm.sent ? (
          <AppText variant="small" color="ras">
            {vm.sentMessage}
          </AppText>
        ) : (
          <AppText variant="small" color="boira">
            {vm.hint}
          </AppText>
        )}
        {vm.canRetry ? (
          <Button variant="text" label={vm.retryLabel} onPress={() => void vm.retry()} />
        ) : null}
      </View>
      <PhotoSourceSheet
        visible={choosing}
        labels={vm.sourceLabels}
        onClose={() => setChoosing(false)}
        onPick={(camera) => void vm.add(camera)}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  section: { gap: spacing.md },
  // El mateix quadrat que «Afegeix fotos» de les observacions, de la mida de les miniatures.
  add: {
    width: sizes.pointPhoto,
    height: sizes.pointPhoto,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  addIcon: { width: sizes.icon, height: sizes.icon },
  disabled: { opacity: 0.4 },
  status: { gap: spacing.sm },
}));
