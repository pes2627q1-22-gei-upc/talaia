import { makeStyles } from '@/core/theme/theme';
import { sizes } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';

/** Enllaç de la capçalera d'un full (`Sheet` `headerAction`): «Cancel·la», «Restableix». */
export function SheetLink({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} accessibilityLabel={label} style={styles.link}>
      <AppText variant="label" color="far">
        {label}
      </AppText>
    </PressableScale>
  );
}

const useStyles = makeStyles(() => ({
  // Àrea de tacte de 44 pt, encara que el text sigui més petit.
  link: { minHeight: sizes.touch, justifyContent: 'center' },
}));
