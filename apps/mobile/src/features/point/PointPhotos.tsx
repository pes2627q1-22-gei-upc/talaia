import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';

import { PhotoSourceSheet } from '@/core/photos/PhotoSourceSheet';
import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';

import { useAddPointPhotoViewModel } from './useAddPointPhotoViewModel';

/**
 * Secció «Fotos» de la fitxa, després dels factors (docs/redisseny/05-fitxa-i-pla.md): «Afegeix
 * una foto» (TG-217). La galeria de les aprovades hi anirà a sobre (TG-219).
 */
export function PointPhotos({ pointId }: { pointId: string }) {
  const vm = useAddPointPhotoViewModel(pointId);
  const styles = useStyles();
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
      <Button
        variant="secondary"
        label={vm.sending ? vm.sendingLabel : vm.addLabel}
        disabled={vm.disabled}
        onPress={() => setChoosing(true)}
        style={styles.add}
      />
      <View accessibilityLiveRegion="polite" style={styles.status}>
        {vm.error ? (
          <AppText variant="small" color="tap" accessibilityRole="alert">
            {vm.error}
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

const useStyles = makeStyles(() => ({
  section: { gap: spacing.md },
  add: { alignSelf: 'flex-start' },
  status: { gap: spacing.sm },
}));
