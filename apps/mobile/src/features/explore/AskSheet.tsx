import type { ObjectiuObservacio } from '@talaia/shared';
import { Image, type ImageSource } from 'expo-image';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Sheet } from '@/shared/ui/Sheet';

import { SheetLink } from './SheetLink';
import type { ExploreViewModel } from './useExploreViewModel';

/** Icones de la graella, les mateixes del mockup 02. */
export const GOAL_ICONS: Partial<Record<ObjectiuObservacio, number>> = {
  pluja_estels: require('@/assets/images/explora/pluja-estels.svg'),
  via_lactia: require('@/assets/images/explora/via-lactia.svg'),
  cel_estrellat: require('@/assets/images/explora/cel-estrellat.svg'),
};
const placeIcon = require('@/assets/images/explora/ubicacio.svg');

/** El full ocupa gairebé tota la pantalla (pantalla 06): deixa veure una mica d'Explora a dalt. */
const MAX_HEIGHT = 0.8;

/** Una fila del full: icona en una caixa, nom i detall. */
function SheetRow({
  icon,
  title,
  detail,
  onPress,
}: {
  icon: ImageSource | number;
  title: string;
  detail?: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const tint = useNightTint();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      style={styles.row}
    >
      <View style={styles.iconBox}>
        <Image source={icon} tintColor={tint} style={styles.icon} accessible={false} />
      </View>
      <View style={styles.rowText}>
        <AppText variant="label" numberOfLines={1}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="small" color="boira" numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

/** «Què vols veure?» (pantalla 06): el que passa aquesta setmana, els objectius i els teus llocs. */
export function AskSheet({ sheet }: { sheet: ExploreViewModel['askSheet'] }) {
  const styles = useStyles();
  const tint = useNightTint();
  const { height } = useWindowDimensions();
  return (
    <Sheet
      visible={sheet.visible}
      onClose={sheet.onClose}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      headerAction={<SheetLink label={sheet.cancelLabel} onPress={sheet.onClose} />}
    >
      <ScrollView
        style={{ maxHeight: height * MAX_HEIGHT }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {sheet.week.length > 0 && (
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              {sheet.weekTitle}
            </AppText>
            {sheet.week.map((event) => (
              <SheetRow
                key={event.id}
                icon={event.icon}
                title={event.name}
                detail={event.detail}
                onPress={event.onPress}
              />
            ))}
          </View>
        )}
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            {sheet.goalsTitle}
          </AppText>
          <View style={styles.grid}>
            {sheet.goals.map((goal) => (
              <PressableScale
                key={goal.id}
                haptic
                onPress={goal.onPress}
                accessibilityLabel={goal.label}
                style={styles.goal}
              >
                <Image
                  source={GOAL_ICONS[goal.id]}
                  tintColor={tint}
                  style={styles.icon}
                  accessible={false}
                />
                <AppText variant="label" numberOfLines={2} style={styles.rowText}>
                  {goal.label}
                </AppText>
              </PressableScale>
            ))}
          </View>
        </View>
        {sheet.places.length > 0 && (
          <View style={styles.section}>
            <AppText variant="heading" accessibilityRole="header">
              {sheet.placesTitle}
            </AppText>
            {sheet.places.map((place) => (
              <SheetRow
                key={place.id}
                icon={placeIcon}
                title={place.name}
                detail={place.detail}
                onPress={place.onPress}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { gap: spacing.lg, paddingBottom: spacing.md },
  section: { gap: spacing.ms },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms, minHeight: sizes.touch },
  iconBox: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.card,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  rowText: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  goal: {
    // Dues columnes: la meitat menys la meitat del buit.
    flexBasis: '47%',
    flexGrow: 1,
    height: sizes.field + spacing.ms,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    paddingHorizontal: spacing.md,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.card,
  },
}));
