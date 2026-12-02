import { Image } from 'expo-image';
import { useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { StateMessage } from '@/shared/ui/StateMessage';
import { TextField, type TextFieldInput } from '@/shared/ui/TextField';

import {
  type ProposePointParams,
  type ProposePointViewModel,
  useProposePointViewModel,
} from './useProposePointViewModel';

const pinIcon = require('@/assets/images/explora/ubicacio.svg');

/** «Proposa un punt» (HU28, TG-215), des de la targeta d'un lloc tocat al mapa. */
export function ProposePointScreen(params: ProposePointParams) {
  return <ProposePointView vm={useProposePointViewModel(params)} />;
}

export function ProposePointView({ vm }: { vm: ProposePointViewModel }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { form } = vm;
  const insets = useSafeAreaInsets();
  // «Següent» del teclat passa al camp següent sense tancar-lo.
  const municipalityInput = useRef<TextFieldInput>(null);
  const descriptionInput = useRef<TextFieldInput>(null);

  return (
    // A baix, l'inset va dins del contingut: el formulari arriba a la vora i el botó no queda tallat.
    <SafeAreaView edges={['top']} style={styles.root}>
      {/* Fora del ScrollView: com la capçalera nativa, l'enrere no marxa en baixar pel formulari. */}
      <View style={styles.topBar}>
        <BackButton label={vm.back.label} onPress={vm.back.onPress} disabled={vm.back.disabled} />
        <AppText variant="label" color="boira">
          {vm.header}
        </AppText>
      </View>

      {vm.invalid ? (
        <StateMessage
          fill
          title={vm.invalid.title}
          message={vm.invalid.message}
          action={vm.invalid.action}
        />
      ) : form ? (
        <ScrollView
          testID="propose-point-scroll"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.lg }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          pointerEvents={form.busy ? 'none' : 'auto'}
        >
          <AppText variant="display" accessibilityRole="header">
            {form.title}
          </AppText>

          <View style={styles.section}>
            <AppText variant="label" color="boira">
              {form.location.label}
            </AppText>
            <View style={styles.location}>
              <Image
                source={pinIcon}
                tintColor={colors.lluna}
                style={styles.icon}
                accessible={false}
              />
              <AppText variant="body" style={styles.flex}>
                {form.location.coords}
              </AppText>
            </View>
            <PressableScale
              onPress={form.location.change.onPress}
              accessibilityRole="link"
              style={styles.link}
            >
              <AppText variant="link" color="far">
                {form.location.change.label}
              </AppText>
            </PressableScale>
          </View>

          <TextField
            label={form.name.label}
            placeholder={form.name.placeholder}
            value={form.name.value}
            onChangeText={form.name.onChange}
            onBlur={form.name.onBlur}
            maxLength={form.name.maxLength}
            error={form.name.error}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => municipalityInput.current?.focus()}
          />
          <TextField
            ref={municipalityInput}
            label={form.municipality.label}
            placeholder={form.municipality.placeholder}
            value={form.municipality.value}
            onChangeText={form.municipality.onChange}
            onBlur={form.municipality.onBlur}
            maxLength={form.municipality.maxLength}
            error={form.municipality.error}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => descriptionInput.current?.focus()}
          />
          <View style={styles.description}>
            <TextField
              ref={descriptionInput}
              label={form.description.label}
              placeholder={form.description.placeholder}
              value={form.description.value}
              onChangeText={form.description.onChange}
              onBlur={form.description.onBlur}
              maxLength={form.description.maxLength}
              error={form.description.error}
              multiline
            />
            <AppText variant="small" color="boira" style={styles.counter}>
              {form.description.counter}
            </AppText>
          </View>

          <AppText variant="small" color="boira">
            {form.moderation}
          </AppText>

          {form.error ? (
            <View style={styles.error}>
              <AppText variant="small" color="tap" accessibilityRole="alert">
                {form.error.message}
              </AppText>
              {form.error.action ? (
                <PressableScale
                  onPress={form.error.action.onPress}
                  accessibilityRole="button"
                  style={styles.link}
                >
                  <AppText variant="link" color="far">
                    {form.error.action.label}
                  </AppText>
                </PressableScale>
              ) : null}
            </View>
          ) : null}

          <Button
            label={form.submit.label}
            onPress={form.submit.onPress}
            disabled={form.submit.disabled}
            haptic
          />
        </ScrollView>
      ) : null}
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    paddingHorizontal: spacing.ml,
    paddingTop: spacing.sm,
  },
  content: { padding: spacing.ml, gap: spacing.lg },
  section: { gap: spacing.sm },
  location: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  flex: { flex: 1 },
  link: { minHeight: sizes.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  description: { gap: spacing.xs },
  counter: { alignSelf: 'flex-end' },
  error: { gap: spacing.xs },
}));
