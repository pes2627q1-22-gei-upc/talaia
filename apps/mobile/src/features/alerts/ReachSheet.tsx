import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { makeStyles } from '@/core/theme/theme';
import { motion, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';

type Props = {
  visible: boolean;
  title: string;
  /** `null` mentre es consulta: un esquelet ocupa el lloc del text. */
  message: string | null;
  note: string;
  doneLabel: string;
  onClose: () => void;
};

/** «Ja es compleix?» (HU48): quants punts ja arriben a l'alerta. Vegeu `useReachSheet`. */
export function ReachSheet({ visible, title, message, note, doneLabel, onClose }: Props) {
  const styles = useStyles();
  return (
    <Sheet visible={visible} title={title} closeLabel={doneLabel} onClose={onClose}>
      {message ? (
        <Animated.View entering={FadeIn.duration(motion.fast)}>
          <AppText variant="body" accessibilityLiveRegion="polite">
            {message}
          </AppText>
        </Animated.View>
      ) : (
        <View testID="reach-skeleton">
          <Skeleton height={sizes.button} />
        </View>
      )}
      <AppText variant="small" color="boira" style={styles.note}>
        {note}
      </AppText>
      <Button label={doneLabel} onPress={onClose} style={styles.done} />
    </Sheet>
  );
}

const useStyles = makeStyles(() => ({
  note: { marginTop: spacing.sm },
  done: { marginTop: spacing.ml },
}));
