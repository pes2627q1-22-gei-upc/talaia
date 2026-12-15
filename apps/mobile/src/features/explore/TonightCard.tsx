import { Image } from 'expo-image';
import { View } from 'react-native';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import type { ExploreViewModel } from './useExploreViewModel';

const clockIcon = require('@/assets/images/explora/rellotge.svg');

/** «Aquesta nit, a prop teu» (pantalla 05A): el primer punt de la cerca per defecte. */
export function TonightCard({ card }: { card: ExploreViewModel['tonight']['card'] }) {
  const styles = useStyles();
  const tint = useNightTint();

  if (card.state === 'loading')
    return (
      <View style={styles.card} testID="tonight-skeleton" accessibilityState={{ busy: true }}>
        <Skeleton height={24} width="60%" />
        <Skeleton height={16} width="45%" />
        <Skeleton height={sizes.button} radius="md" />
      </View>
    );
  if (card.state === 'noOrigin')
    return (
      <View style={styles.card}>
        <Button label={card.label} onPress={card.onPress} variant="secondary" />
      </View>
    );
  if (card.state === 'error')
    return (
      <View style={styles.card}>
        <StateMessage
          title={card.title}
          action={{ label: card.retryLabel, onPress: card.onRetry }}
        />
      </View>
    );
  if (card.state === 'empty')
    return (
      <View style={styles.card}>
        <StateMessage title={card.title} />
      </View>
    );

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <AppText variant="title" numberOfLines={2}>
            {card.name}
          </AppText>
          <AppText variant="small" color="boira" numberOfLines={1}>
            {card.detail}
          </AppText>
        </View>
        <IndexIndicator index={card.index} withScale />
      </View>
      <View style={styles.divider} />
      <View style={styles.line}>
        <Image source={clockIcon} tintColor={tint} style={styles.icon} accessible={false} />
        <AppText variant="small" style={styles.flex}>
          {card.bestMoment}
        </AppText>
      </View>
      <Button label={card.openLabel} onPress={card.onOpen} variant="secondary" />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.ms,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.ms },
  flex: { flex: 1 },
  divider: { height: 1, backgroundColor: colors.linia },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: sizes.iconSmall, height: sizes.iconSmall },
}));
