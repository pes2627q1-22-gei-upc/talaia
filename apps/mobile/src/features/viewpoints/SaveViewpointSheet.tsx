import { View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { TextField } from '@/shared/ui/TextField';

import type { SaveViewpointSheetModel } from './useSaveViewpointViewModel';

/** El full de «Desa com a mirador» (HU51, TG-311): un nom i «Desa». */
export function SaveViewpointSheet({ sheet }: { sheet: SaveViewpointSheetModel }) {
  const styles = useStyles();
  return (
    <Sheet
      visible={sheet.visible}
      onClose={sheet.onClose}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      scrollable
    >
      <View style={styles.content}>
        <AppText variant="small" color="boira">
          {sheet.description}
        </AppText>
        <View style={styles.field}>
          <TextField
            label={sheet.name.label}
            placeholder={sheet.name.placeholder}
            value={sheet.name.value}
            onChangeText={sheet.name.onChange}
            maxLength={sheet.name.maxLength}
            error={sheet.name.error}
            autoFocus
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={sheet.submit.onPress}
          />
          <AppText variant="small" color="boira" style={styles.counter}>
            {sheet.name.counter}
          </AppText>
        </View>
        {sheet.error && (
          <AppText variant="small" color="perill" accessibilityLiveRegion="polite">
            {sheet.error}
          </AppText>
        )}
        <Button
          label={sheet.submit.label}
          onPress={sheet.submit.onPress}
          disabled={sheet.submit.disabled}
          haptic
        />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  content: { gap: spacing.md },
  field: { gap: spacing.xxs },
  counter: { alignSelf: 'flex-end' },
}));
