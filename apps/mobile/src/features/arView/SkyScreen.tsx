import { CameraView } from 'expo-camera';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';

import { type SkyGoal, type SkyLabel, useSkyViewModel } from './useSkyViewModel';

const closeIcon = require('@/assets/images/profile/close.svg');
const arrowIcon = require('@/assets/images/sky/arrow.svg');
const checkIcon = require('@/assets/images/profile/check.svg');

function Label({ label }: { label: SkyLabel }) {
  const styles = useStyles();
  const ring = label.selected
    ? sizes.skyTargetRing
    : label.kind === 'moon'
      ? sizes.skyMoon
      : sizes.skyDot;
  return (
    <View
      pointerEvents="none"
      style={[styles.label, { left: label.x - ring / 2, top: label.y - ring / 2 }]}
      accessible
      accessibilityLabel={label.name}
    >
      {label.kind === 'constellation' && !label.selected ? null : (
        <View
          style={[label.selected ? styles.ring : label.kind === 'moon' ? styles.moon : styles.dot]}
        />
      )}
      <AppText
        variant="tag"
        color={label.selected ? 'far' : label.kind === 'constellation' ? 'boira' : 'lluna'}
        style={[
          styles.name,
          { width: sizes.skyLabelWidth, marginLeft: ring / 2 - sizes.skyLabelWidth / 2 },
          label.selected && styles.selectedName,
        ]}
        numberOfLines={1}
      >
        {label.name}
      </AppText>
    </View>
  );
}

/** «Apunta al cel» (`/apunta-al-cel`, pantalla 24, TG-246). */
export function SkyScreen({ goal }: { goal?: SkyGoal }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useSkyViewModel(goal);
  return (
    <View
      style={styles.root}
      testID="sky-root"
      onLayout={({ nativeEvent }) =>
        vm.onLayout({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })
      }
    >
      {vm.cameraOn ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" testID="sky-camera" />
      ) : null}
      {vm.cameraOn && vm.dimCamera ? <View style={styles.dim} pointerEvents="none" /> : null}
      {vm.labels.map((label) => (
        <Label key={label.key} label={label} />
      ))}
      <SafeAreaView style={styles.chrome} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.top}>
          <PressableScale
            onPress={vm.close.onPress}
            accessibilityLabel={vm.close.label}
            style={styles.close}
          >
            <Image source={closeIcon} tintColor={colors.lluna} style={styles.icon} />
          </PressableScale>
          <View style={styles.goal}>
            <AppText variant="label" accessibilityRole="header">
              {vm.goal?.name ?? vm.title}
            </AppText>
            {vm.goal ? (
              <AppText variant="caption" color="boira">
                {vm.goal.hint}
              </AppText>
            ) : null}
          </View>
        </View>
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View style={styles.status} accessibilityLiveRegion="polite">
              {vm.status.kind === 'found' ? (
                <Image source={checkIcon} tintColor={colors.ras} style={styles.icon} />
              ) : vm.status.kind === 'turn' ? (
                <Image
                  source={arrowIcon}
                  tintColor={colors.far}
                  style={[styles.icon, { transform: [{ rotate: `${vm.status.arrow}deg` }] }]}
                  testID="sky-arrow"
                />
              ) : null}
              <AppText
                variant="label"
                color={vm.status.kind === 'found' ? 'ras' : 'lluna'}
                style={styles.statusText}
              >
                {vm.status.text}
              </AppText>
            </View>
            {vm.calibration?.onPress ? (
              <Button
                label={vm.calibration.label}
                onPress={vm.calibration.onPress}
                variant="secondary"
                disabled={vm.calibration.disabled}
              />
            ) : null}
          </View>
          {vm.status.kind === 'message' && 'action' in vm.status && vm.status.action ? (
            <Button label={vm.status.action.label} onPress={vm.status.action.onPress} />
          ) : null}
          {vm.accuracyWarning ? (
            <AppText variant="caption" color="lluna" accessibilityLiveRegion="polite">
              {vm.accuracyWarning}
            </AppText>
          ) : null}
          {vm.calibration ? (
            <View style={styles.camera}>
              <AppText variant="caption" color="boira">
                {vm.calibration.hint}
              </AppText>
              {vm.calibration.undo ? (
                <Button
                  label={vm.calibration.undo.label}
                  onPress={vm.calibration.undo.onPress}
                  variant="text"
                />
              ) : null}
            </View>
          ) : null}
          {vm.cameraDenied ? (
            <View style={styles.camera}>
              <AppText variant="caption" color="boira">
                {vm.cameraDenied.text}
              </AppText>
              <Button
                label={vm.cameraDenied.action.label}
                onPress={vm.cameraDenied.action.onPress}
                variant="text"
              />
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // Sense càmera, el cel sobre el fons de nit (ADR-0040).
  root: { flex: 1, backgroundColor: colors.nit },
  // ponytail: opacitat fixa, prou per no enlluernar i deixar veure l'horitzó; es comprova al mòbil.
  dim: { ...StyleSheet.absoluteFill, backgroundColor: colors.nit, opacity: 0.6 },
  chrome: { flex: 1, justifyContent: 'space-between', padding: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  close: {
    width: sizes.touch,
    height: sizes.touch,
    borderRadius: sizes.touch / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.vora,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  goal: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.vora,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.vora,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  status: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  statusText: { flexShrink: 1 },
  camera: { gap: spacing.xs },
  label: { position: 'absolute', alignItems: 'flex-start' },
  dot: {
    width: sizes.skyDot,
    height: sizes.skyDot,
    borderRadius: sizes.skyDot / 2,
    backgroundColor: colors.lluna,
  },
  moon: {
    width: sizes.skyMoon,
    height: sizes.skyMoon,
    borderRadius: sizes.skyMoon / 2,
    backgroundColor: colors.lluna,
  },
  ring: {
    width: sizes.skyTargetRing,
    height: sizes.skyTargetRing,
    borderRadius: sizes.skyTargetRing / 2,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.far,
  },
  name: { textAlign: 'center', marginTop: spacing.xs },
  selectedName: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.far,
    backgroundColor: colors.nit,
    overflow: 'hidden',
  },
}));
