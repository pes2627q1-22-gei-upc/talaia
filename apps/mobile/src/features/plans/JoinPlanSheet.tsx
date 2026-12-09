import { View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { TextField } from '@/shared/ui/TextField';

import type { useJoinPlanViewModel } from './useJoinPlanViewModel';

/** El full per unir-se a un pla amb el codi (TG-303). */
export function JoinPlanSheet({
  sheet,
}: {
  sheet: ReturnType<typeof useJoinPlanViewModel>['sheet'];
}) {
  const styles = useStyles();
  return (
    <Sheet
      visible={sheet.visible}
      onClose={sheet.onClose}
      onClosed={sheet.onClosed}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      swipeToClose
    >
      <View style={styles.body}>
        <AppText variant="small" color="boira">
          {sheet.message}
        </AppText>
        <TextField
          label={sheet.label}
          value={sheet.code}
          onChangeText={sheet.onChangeCode}
          error={sheet.error}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={16}
          returnKeyType="go"
          onSubmitEditing={sheet.onSubmit}
        />
        <Button label={sheet.submitLabel} onPress={sheet.onSubmit} disabled={sheet.joining} />
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  body: { gap: spacing.md },
}));
