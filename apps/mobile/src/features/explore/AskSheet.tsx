import type { ObjectiuObservacio } from '@talaia/shared';
import { Image, type ImageSource } from 'expo-image';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Sheet } from '@/shared/ui/Sheet';

import { FieldRow } from './FieldRow';
import { SheetLink } from './SheetLink';
import type { ExploreViewModel } from './useExploreViewModel';

/** Icones de la graella, les mateixes del mockup 02. */
export const GOAL_ICONS: Partial<Record<ObjectiuObservacio, number>> = {
  pluja_estels: require('@/assets/images/explora/pluja-estels.svg'),
  via_lactia: require('@/assets/images/explora/via-lactia.svg'),
  cel_estrellat: require('@/assets/images/explora/cel-estrellat.svg'),
  posta_sol: require('@/assets/images/explora/posta-sol.svg'),
  sortida_sol: require('@/assets/images/explora/sortida-sol.svg'),
  eclipsi: require('@/assets/images/explora/eclipsi.svg'),
};
const placeIcon = require('@/assets/images/explora/ubicacio.svg');
const chevronIcon = require('@/assets/images/calendar/chevron-down.svg');

/**
 * El que ocupen la nansa, el títol, la frase d'ajuda i els marges del full: la resta és per al contingut, perquè el
 * full arribi gairebé a dalt de tot, com la pantalla 06.
 */
const SHEET_CHROME = sizes.button * 2 + spacing.xl;

/** La caixa de la icona d'una fila (mockup 06), amb la icona en `far`. */
function IconBox({ icon }: { icon: ImageSource | number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.iconBox}>
      <Image source={icon} tintColor={colors.far} style={styles.icon} accessible={false} />
    </View>
  );
}

/** Fletxa a la dreta: cada opció porta directament a algun lloc, no es marca per buscar després. */
function Chevron() {
  const styles = useStyles();
  const tint = useNightTint();
  return <Image source={chevronIcon} tintColor={tint} style={styles.chevron} accessible={false} />;
}

/** Nom d'un apartat: petit i en gris, perquè es distingeixi del títol del full. */
function SectionTitle({ children }: { children: string }) {
  return (
    <AppText variant="link" color="boira" accessibilityRole="header">
      {children}
    </AppText>
  );
}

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
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      style={styles.row}
    >
      <IconBox icon={icon} />
      <View style={styles.flex}>
        <AppText variant="label" numberOfLines={1}>
          {title}
        </AppText>
        {detail ? (
          <AppText variant="small" color="boira" numberOfLines={1}>
            {detail}
          </AppText>
        ) : null}
      </View>
      <Chevron />
    </PressableScale>
  );
}

/** «Què vols veure?» (pantalla 06): el que passa aquesta setmana, els objectius i els teus llocs. */
export function AskSheet({ sheet }: { sheet: ExploreViewModel['askSheet'] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const contentHeight = height - insets.top - insets.bottom - SHEET_CHROME;
  return (
    <Sheet
      visible={sheet.visible}
      onClose={sheet.onClose}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      headerAction={<SheetLink label={sheet.cancelLabel} onPress={sheet.onClose} />}
      titleVariant="title"
    >
      <AppText variant="small" color="boira">
        {sheet.hint}
      </AppText>
      <ScrollView
        style={{ height: contentHeight }}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {sheet.origin && (
          <View style={styles.section} accessibilityLiveRegion="polite">
            <AppText variant="heading" accessibilityRole="header">
              {sheet.origin.title}
            </AppText>
            <FieldRow
              icon={placeIcon}
              label={sheet.origin.label}
              hint={sheet.origin.hint}
              loading={sheet.origin.loading}
              onPress={sheet.origin.onPress}
            />
          </View>
        )}
        {sheet.week.length > 0 && (
          <View style={styles.section}>
            <SectionTitle>{sheet.weekTitle}</SectionTitle>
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
          <SectionTitle>{sheet.goalsTitle}</SectionTitle>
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
                  tintColor={colors.far}
                  style={styles.icon}
                  accessible={false}
                />
                <AppText variant="label" numberOfLines={2} style={styles.flex}>
                  {goal.label}
                </AppText>
                <Chevron />
              </PressableScale>
            ))}
          </View>
        </View>
        {sheet.places.length > 0 && (
          <View style={styles.section}>
            <SectionTitle>{sheet.placesTitle}</SectionTitle>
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
  // Cada apartat, separat de l'anterior per una línia: són coses diferents, no un formulari.
  section: {
    gap: spacing.ms,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.linia,
  },
  chevron: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
    transform: [{ rotate: '-90deg' }],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms, minHeight: sizes.touch },
  iconBox: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.card,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  flex: { flex: 1 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  goal: {
    // Dues columnes, com al mockup 06: l'últim objectiu no s'estira si n'hi ha un nombre senar.
    flexBasis: '48%',
    height: sizes.field + spacing.ms,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.card,
  },
}));
