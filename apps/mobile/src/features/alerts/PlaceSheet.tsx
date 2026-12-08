import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, spacing } from '@/core/theme/tokens';
import { FieldRow } from '@/features/explore/FieldRow';
import { camera } from '@/features/map/useMapViewModel';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Sheet } from '@/shared/ui/Sheet';

import type { useNewAlertViewModel } from './useNewAlertViewModel';
import ZonePickerMap from './ZonePickerMap';

type PlaceSheetProps = ReturnType<typeof useNewAlertViewModel>['placeSheet'];

const locationIcon = require('@/assets/images/explora/ubicacio.svg');

const MAP_HEIGHT = 360;
/** L'agulla: un anell `far` amb un punt al mig, just al centre del mapa. */
const PIN = 22;
const PIN_DOT = 6;

/**
 * Full del buit «lloc» (TG-318): la ubicació actual o «Una zona concreta», que es tria movent el mapa
 * sota l'agulla. Tot en un sol full: dos `Modal` a la vegada no es presenten bé a iOS.
 */
export function PlaceSheet({
  visible,
  title,
  modes,
  mode,
  current,
  doneLabel,
  hint,
  mapLabel,
  mapStyle,
  center,
  zoom,
  onCenterChange,
  confirm,
  onClose,
  closeLabel,
}: PlaceSheetProps) {
  const styles = useStyles();
  const { name: theme, colors } = useTheme();
  const chrome = useMemo(
    () => ({ background: colors.nit, text: colors.boira, link: colors.lluna }),
    [colors],
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={closeLabel}>
      <SegmentedControl
        options={modes.options}
        selectedIndex={modes.selectedIndex}
        onChange={modes.onChange}
        onReselect={modes.onChange}
      />
      {mode === 'current' ? (
        <>
          <FieldRow
            icon={locationIcon}
            label={current.label}
            hint={current.hint}
            loading={current.state === 'loading'}
            onPress={current.onPress}
          />
          <Button label={doneLabel} onPress={onClose} />
        </>
      ) : (
        <>
          <AppText variant="small" color="boira">
            {hint}
          </AppText>
          <View style={styles.map}>
            {visible ? (
              <ZonePickerMap
                night={theme === 'vermell'}
                mapStyle={mapStyle}
                center={center}
                zoom={zoom}
                maxBounds={camera.maxBounds}
                chrome={chrome}
                accessibilityLabel={mapLabel}
                onCenterChange={onCenterChange}
                dom={{
                  // Transparent per evitar el flaix blanc del WebView (com a MapScreen).
                  style: styles.webView,
                  scrollEnabled: false,
                  bounces: false,
                  overScrollMode: 'never',
                  contentInsetAdjustmentBehavior: 'never',
                  automaticallyAdjustContentInsets: false,
                }}
              />
            ) : null}
            <View pointerEvents="none" style={styles.pinLayer}>
              <View style={styles.pin}>
                <View style={styles.pinDot} />
              </View>
            </View>
          </View>
          <Button
            label={confirm.label}
            onPress={confirm.onPress}
            disabled={confirm.disabled}
            haptic
          />
        </>
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  map: {
    height: MAP_HEIGHT,
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.nit,
    marginVertical: spacing.sm,
  },
  webView: { flex: 1, backgroundColor: 'transparent' },
  pinLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  pin: {
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    borderWidth: 3,
    borderColor: colors.far,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDot: {
    width: PIN_DOT,
    height: PIN_DOT,
    borderRadius: PIN_DOT / 2,
    backgroundColor: colors.far,
  },
}));
