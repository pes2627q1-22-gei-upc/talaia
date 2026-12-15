import { Image } from 'expo-image';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Skeleton } from '@/shared/ui/Skeleton';

import { svgIcon } from '@/shared/ui/svgIcon';

import { IndexBreakdown } from '../point/IndexBreakdown';

import type { SpotSave, SpotState } from './useMapSpot';

/** Una acció de segon nivell de la targeta, pintada com a enllaç (p. ex. «Proposa'l com a punt»). */
export type SpotCardAction = { label: string; onPress: () => void };

export type SpotCardModel = {
  title: string;
  notCatalog: string;
  coords: string;
  travel: string | null;
  closeLabel: string;
  onClose: () => void;
  state: SpotState;
  /**
   * «Desa com a mirador» (TG-311), al costat de l'acció de l'estat. `null` fora de Catalunya i quan
   * el lloc ja és un mirador.
   */
  save: SpotSave | null;
  /** Sota l'acció principal, en tots els estats (p. ex. «Proposa'l com a punt»). */
  actions: SpotCardAction[];
};

// El color el posa `tintColor`, perquè canvia amb el tema (mode nit).
const pinIcon = svgIcon(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/>
      <path d="M12 6.6l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9Z"/>
    </svg>
  `);

const closeIcon = svgIcon(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round">
      <path d="M7 7L17 17M17 7L7 17"/>
    </svg>
  `);

/**
 * «Lloc triat» (full 10): on s'ha tocat, a quant és d'on ets i, en prémer el botó, l'índex d'aquell
 * lloc a l'hora en curs, la millor franja i la previsió hora a hora amb els factors (HU52).
 */
export function SpotCard({ card }: { card: SpotCardModel }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const { state, save } = card;
  // L'acció de l'estat («Calcula l'índex aquí», «Torna-ho a provar») és la principal; el mirador hi
  // va al costat, i és el principal quan no n'hi ha cap altre.
  const stateAction = state.kind === 'idle' || state.kind === 'problem' ? state.action : null;
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.header}>
        <View style={styles.text}>
          <AppText variant="heading" accessibilityRole="header">
            {card.title}
          </AppText>
          <AppText variant="small" color="boira">
            {card.notCatalog}
          </AppText>
          <AppText variant="small" color="boira">
            {card.coords}
          </AppText>
          {card.travel && (
            <AppText variant="small" color="boira">
              {card.travel}
            </AppText>
          )}
        </View>
        <Image source={pinIcon} tintColor={colors.far} style={styles.pin} accessible={false} />
        <PressableScale
          onPress={card.onClose}
          accessibilityLabel={card.closeLabel}
          hitSlop={spacing.ms}
          style={styles.close}
        >
          <Image
            source={closeIcon}
            tintColor={colors.boira}
            style={styles.closeIcon}
            accessible={false}
          />
        </PressableScale>
      </View>

      {state.kind === 'loading' && (
        <View
          style={styles.row}
          accessible
          accessibilityLabel={state.label}
          accessibilityState={{ busy: true }}
          testID="spot-loading"
        >
          <Skeleton height={sizes.button} radius="md" />
        </View>
      )}

      {state.kind === 'result' && (
        // La previsió i els factors no hi caben sempre: el full es desplaça i el mapa es veu a sobre.
        <ScrollView style={{ maxHeight: height * 0.45 }} contentContainerStyle={styles.forecast}>
          <View style={styles.result}>
            {state.index && <IndexIndicator index={state.index} withScale />}
            <View style={styles.text}>
              <AppText variant="label">{state.at}</AppText>
              {state.best && (
                <AppText variant="label" color={state.best.level}>
                  {state.best.label}
                </AppText>
              )}
              {state.notes.map((note) => (
                <AppText key={note} variant="small" color="boira">
                  {note}
                </AppText>
              ))}
            </View>
          </View>
          <IndexBreakdown {...state.breakdown} />
        </ScrollView>
      )}

      {state.kind === 'problem' && (
        <View style={styles.text}>
          <AppText variant="label">{state.title}</AppText>
          <AppText variant="small" color="boira">
            {state.description}
          </AppText>
        </View>
      )}

      {(stateAction || save) && (
        <View style={styles.buttons}>
          {stateAction && (
            <Button
              label={stateAction.label}
              onPress={stateAction.onPress}
              haptic
              style={styles.button}
            />
          )}
          {save && (
            <Button
              label={save.label}
              onPress={save.onPress}
              variant={save.primary ? 'primary' : 'secondary'}
              disabled={save.disabled}
              haptic
              style={styles.button}
            />
          )}
        </View>
      )}
      {save?.hint && (
        <AppText variant="small" color="boira">
          {save.hint}
        </AppText>
      )}

      {card.actions.length > 0 && (
        <View style={styles.actions}>
          {card.actions.map((action) => (
            <PressableScale
              key={action.label}
              onPress={action.onPress}
              accessibilityRole="link"
              hitSlop={spacing.ms}
              style={styles.action}
            >
              <AppText variant="link" color="far">
                {action.label}
              </AppText>
            </PressableScale>
          ))}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
    shadowColor: colors.nit,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 8,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1, gap: spacing.xs },
  pin: { width: sizes.icon, height: sizes.icon },
  close: {
    width: sizes.iconSmall + spacing.sm,
    height: sizes.iconSmall + spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms, minHeight: sizes.button },
  result: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  forecast: { gap: spacing.lg },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Amb text gran, els dos botons passen un sota l'altre.
  button: { flexGrow: 1, flexBasis: '40%' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  action: { minHeight: sizes.touch, justifyContent: 'center' },
}));
