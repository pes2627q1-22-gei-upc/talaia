import { View } from 'react-native';

import { choosePhotoSource } from '@/core/photos/photos';
import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';

import { PointGallery } from './PointGallery';
import { useAddPointPhotoViewModel } from './useAddPointPhotoViewModel';

/**
 * Secció «Fotos» de la fitxa, després dels factors (docs/redisseny/05-fitxa-i-pla.md): «Afegeix
 * una foto» (TG-217), sota la galeria de les aprovades (TG-219).
 */
export function PointPhotos({ pointId }: { pointId: string }) {
  const vm = useAddPointPhotoViewModel(pointId);
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <AppText variant="heading" accessibilityRole="header">
        {vm.title}
      </AppText>
      <PointGallery pointId={pointId} />
      <Button
        variant="secondary"
        label={vm.sending ? vm.sendingLabel : vm.addLabel}
        disabled={vm.disabled}
        onPress={() => choosePhotoSource(vm.sourceLabels, (camera) => void vm.add(camera))}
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
    </View>
  );
}

const useStyles = makeStyles(() => ({
  section: { gap: spacing.md },
  add: { alignSelf: 'flex-start' },
  status: { gap: spacing.sm },
}));
