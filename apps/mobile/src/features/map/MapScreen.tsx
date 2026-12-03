import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, themes, useTheme } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Screen } from '@/shared/ui/Screen';
import { PressableScale } from '@/shared/ui/PressableScale';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';

import { IndexLegend, RecommendationsSummary } from '../recommendations/RecommendationsHeader';
import { RecommendationsSheet } from '../recommendations/RecommendationsSheet';

import NightMap from './NightMap';
import { SpotCard } from './SpotCard';
import { useMapViewModel } from './useMapViewModel';

/**
 * Marges de l'enquadrament (mockup 03): la capçalera i la llegenda a dalt, i el full a baix (obert
 * o plegat). A dalt i als costats, també l'espai del marcador, que es dibuixa per sobre del punt.
 */
const FIT_TOP = 210;
const FIT_BOTTOM = 390;
const FIT_BOTTOM_COLLAPSED = 170;
const FIT_SIDE = 44;

// Les capes del canvas van amb la paleta normal: en mode nit, el filtre les passa a vermell (ADR-0032).
const { colors: normal } = themes.normal;
const markerPalette = {
  background: normal.nit,
  clusterBackground: normal.crep,
  clusterBorder: normal.vora,
  text: normal.lluna,
  unknown: normal.boira,
  ras: normal.ras,
  jus: normal.jus,
  tap: normal.tap,
};

/** En mode nit, cada franja amb una forma, en el color més clar: el filtre la passa al vermell més viu. */
const nightMarkerPalette = {
  ...markerPalette,
  ras: normal.lluna,
  jus: normal.lluna,
  tap: normal.lluna,
  shapes: true,
};

// Les icones porten el traç negre: el color el posa `tintColor`, perquè canvia amb el tema.
const retryIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 19.7A7.7 7.7 0 1 1 18.7 12V14.7"/>
      <path d="M16.6 12.6L18.7 14.7L20.8 12.6"/>
    </svg>
  `)}`,
};

const tapIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8a4 4 0 1 1 6-4M7 16l-2-2a1.5 1.5 0 0 1 2-2l3 2V7a1.5 1.5 0 0 1 3 0v5l5 1a2 2 0 0 1 1.5 2l-.5 3a3 3 0 0 1-3 3h-3a4 4 0 0 1-3-1.5Z"/></svg>',
  )}`,
};

const backIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M14.5 6L8.5 12L14.5 18"/>
    </svg>
  `)}`,
};

/** La fletxa de navegació de «Des d'on surts» (mockup 02), del color de la ubicació (`ubicacio`). */
const nearbyIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22"
      fill="none" stroke="#000" stroke-width="1.83"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M2.75 10.08L19.25 2.75L11.92 19.25L10.08 11.92L2.75 10.08Z"/>
    </svg>
  `)}`,
};

/** L'agulla de «Toca el mapa» (mockup 03): el punt de sortida que es tria. */
const pinIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/>
      <circle cx="12" cy="10" r="2.3"/>
    </svg>
  `)}`,
};

const closeIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round">
      <path d="M7 7L17 17M17 7L7 17"/>
    </svg>
  `)}`,
};

/** Entra pujant 6 pt i fos, com els blocs de «Què vols veure?»; surt avall, més de pressa. */
const enterUp = FadeInDown.duration(motion.base)
  .easing(motion.enter)
  .withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] });
const exitDown = FadeOutDown.duration(motion.fast).easing(motion.exit);

/**
 * Mapa nocturn amb relleu 3D i punts d'observació segons el seu índex. Amb una cerca de «Què vols
 * veure?», només els punts del rànquing, amb la cerca a dalt i els millors punts a baix (mockup 03).
 */
export function MapScreen() {
  const vm = useMapViewModel();
  const [legendVisible, setLegendVisible] = useState(true);
  const [mapActionsHeight, setMapActionsHeight] = useState(0);
  const styles = useStyles();
  const { name, colors: theme } = useTheme();
  const night = name === 'vermell';
  // Els controls i els marcadors HTML queden fora del filtre del mode nit: van amb el tema.
  const chrome = useMemo(
    () => ({ background: theme.nit, text: theme.boira, link: theme.lluna }),
    [theme],
  );
  const origin = vm.origin && { ...vm.origin, color: theme.far };
  const insets = useSafeAreaInsets();
  const canRetry = vm.notice?.kind === 'error' || vm.notice?.kind === 'empty';
  const recommendations = vm.recommendations;
  const showMapActions = !recommendations && !vm.spot && !vm.picker;
  const bounds = recommendations?.bounds ?? null;
  const collapsed = recommendations?.sheet.collapsed ?? false;
  // Amb un rànquing, la càmera s'enquadra als punts i a l'origen, sense que els tapin la capçalera
  // ni el full dels millors punts.
  const fit = useMemo(
    () =>
      bounds
        ? {
            bounds,
            padding: {
              top: insets.top + FIT_TOP,
              bottom: collapsed ? FIT_BOTTOM_COLLAPSED : FIT_BOTTOM,
              left: FIT_SIDE,
              right: FIT_SIDE,
            },
          }
        : null,
    [bounds, insets.top, collapsed],
  );

  if (vm.catalogList) {
    const entries = vm.points.features
      .map(({ properties }) => ({
        properties,
        index: properties.index?.deDia ? null : properties.index,
      }))
      .sort(
        (a, b) =>
          (b.index?.valor ?? -1) - (a.index?.valor ?? -1) ||
          a.properties.nom.localeCompare(b.properties.nom),
      );
    return (
      <Screen
        title={vm.listTitle}
        subtitle={vm.listOrder}
        back={{ label: vm.listBack, onPress: vm.closeList }}
        edges={['top']}
      >
        {vm.notice && vm.notice.kind !== 'daytime' && (
          <View style={styles.noticeRow}>
            <AppText variant="small">{vm.notice.title}</AppText>
            {canRetry && (
              <PressableScale onPress={vm.retry}>
                <AppText variant="link" color="far">
                  {vm.retryLabel}
                </AppText>
              </PressableScale>
            )}
          </View>
        )}
        <ScrollView contentContainerStyle={styles.catalogList} showsVerticalScrollIndicator={false}>
          {entries.map(({ properties, index }, position) => {
            return (
              <PressableScale
                key={properties.id}
                onPress={() => void vm.openPoint(properties.id)}
                style={styles.catalogRow}
              >
                <View style={styles.noticeText}>
                  <AppText variant="label">
                    {position + 1}. {properties.nom}
                  </AppText>
                  <AppText variant="small" color="boira">
                    {properties.municipi}
                  </AppText>
                </View>
                {index && <IndexIndicator index={index} />}
              </PressableScale>
            );
          })}
        </ScrollView>
      </Screen>
    );
  }

  const noticeCard = vm.notice && (
    <View
      style={styles.notice}
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: vm.notice.kind === 'loading' }}
    >
      {canRetry ? (
        <View style={styles.retryContainer}>
          <View style={styles.noticeText}>
            <AppText variant="label">{vm.notice.title}</AppText>
            {vm.notice.description && (
              <AppText variant="small" color="boira">
                {vm.notice.description}
              </AppText>
            )}
          </View>

          <PressableScale
            onPress={vm.retry}
            accessibilityLabel={vm.retryLabel}
            accessibilityRole="button"
            style={styles.retryActionRow}
            hitSlop={spacing.ms}
          >
            <AppText variant="label" style={styles.retryText}>
              {vm.retryLabel}
            </AppText>
            <Image
              source={retryIcon}
              tintColor={theme.far}
              style={styles.retryIcon}
              accessible={false}
            />
          </PressableScale>
        </View>
      ) : (
        <View style={styles.noticeRow}>
          {vm.notice.kind === 'loading' && (
            <ActivityIndicator
              testID="map-loading-indicator"
              size="small"
              color={theme.far}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          )}
          <View style={styles.noticeText}>
            <AppText variant="label">{vm.notice.title}</AppText>
            {vm.notice.description && (
              <AppText variant="small" color="boira">
                {vm.notice.description}
              </AppText>
            )}
          </View>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <NightMap
        night={night}
        mapStyle={vm.mapStyle}
        camera={vm.camera}
        chrome={chrome}
        expandedAttributionClearance={showMapActions ? mapActionsHeight + spacing.md : 0}
        accessibilityLabel={vm.accessibilityLabel}
        userLocation={vm.userLocation}
        userHeading={vm.userHeading}
        locationActive={vm.locationActive}
        userLocationLabel={vm.userLocationLabel}
        userLocationColor={theme.ubicacio}
        points={vm.points}
        markerPalette={night ? nightMarkerPalette : markerPalette}
        onPointPress={vm.openPoint}
        cluster={!recommendations}
        fit={fit}
        onMapPress={vm.onMapPress}
        origin={origin}
        dom={{
          // Transparent: un WKWebView opac pinta blanc fins que la pàgina fa el primer dibuix.
          // Mentrestant es veu el fons nit del contenidor.
          style: { flex: 1, backgroundColor: 'transparent' },
          scrollEnabled: false,
          bounces: false,
          overScrollMode: 'never',
          contentInsetAdjustmentBehavior: 'never',
          automaticallyAdjustContentInsets: false,
        }}
      />
      <View style={[styles.top, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        {vm.notice?.kind === 'daytime' && noticeCard}
        <View style={styles.topRow}>
          {vm.back && (
            <PressableScale
              onPress={vm.back.onPress}
              accessibilityLabel={vm.back.label}
              style={styles.back}
            >
              <Image
                source={backIcon}
                tintColor={theme.lluna}
                style={styles.backIcon}
                accessible={false}
              />
            </PressableScale>
          )}
          {recommendations && <RecommendationsSummary header={recommendations.header} />}
          {vm.hint && (
            <View style={[styles.notice, styles.mapHint]}>
              <Image
                source={tapIcon}
                tintColor={theme.boira}
                style={styles.mapHintIcon}
                accessible={false}
              />
              <AppText variant="small" style={styles.mapHintText}>
                {vm.hint.title}
              </AppText>
            </View>
          )}
          {vm.nearby && (
            <Animated.View
              entering={enterUp}
              exiting={exitDown}
              style={styles.nearbyDock}
              pointerEvents="box-none"
            >
              <PressableScale
                haptic
                onPress={vm.nearby.onPress}
                accessibilityLabel={vm.nearby.label}
                accessibilityHint={vm.nearby.hint}
                accessibilityState={{ busy: vm.nearby.loading }}
                style={styles.nearby}
              >
                {vm.nearby.loading ? (
                  <ActivityIndicator
                    testID="nearby-loading"
                    size="small"
                    color={theme.ubicacio}
                    style={styles.nearbyIcon}
                  />
                ) : (
                  <Image
                    source={nearbyIcon}
                    tintColor={theme.ubicacio}
                    style={styles.nearbyIcon}
                    accessible={false}
                  />
                )}
                <AppText variant="label">{vm.nearby.label}</AppText>
              </PressableScale>
            </Animated.View>
          )}
        </View>
        {recommendations && <IndexLegend items={recommendations.header.legend} />}
        {vm.notice?.kind !== 'daytime' && noticeCard}
      </View>
      {recommendations && (
        // La barra de pestanyes queda sota la pantalla (ADR-0037): el full no ha de deixar-ne marge.
        <View testID="ranking-safe-area" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <View style={styles.rankingViewport} pointerEvents="box-none">
            <RecommendationsSheet sheet={recommendations.sheet} />
          </View>
        </View>
      )}
      {showMapActions && (
        <View
          style={styles.mapActions}
          pointerEvents="box-none"
          onLayout={(event) => setMapActionsHeight(event.nativeEvent.layout.height)}
        >
          <View style={styles.mapLegend}>
            <PressableScale
              onPress={() => setLegendVisible((visible) => !visible)}
              accessibilityState={{ expanded: legendVisible }}
              style={styles.legendHeader}
            >
              <AppText variant="label">{vm.legendLabel}</AppText>
              <View
                style={styles.legendSymbol}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
              >
                <View style={[styles.legendDot, { backgroundColor: theme.ras }]} />
                <View style={styles.legendDotRow}>
                  <View style={[styles.legendDot, { backgroundColor: theme.jus }]} />
                  <View style={[styles.legendDot, { backgroundColor: theme.tap }]} />
                </View>
              </View>
              <Image
                source={require('@/assets/images/alerts/enrere.svg')}
                tintColor={theme.boira}
                style={[styles.legendChevron, legendVisible && styles.legendChevronOpen]}
                accessible={false}
              />
            </PressableScale>
            {legendVisible && <IndexLegend items={vm.legend} vertical />}
          </View>
          <PressableScale
            onPress={vm.openList}
            accessibilityLabel={vm.listLabel}
            style={styles.mapAction}
          >
            <AppText variant="label">☰ {vm.listLabel}</AppText>
          </PressableScale>
        </View>
      )}
      {vm.spot && (
        <Animated.View
          entering={enterUp}
          exiting={exitDown}
          style={[styles.spot, { bottom: spacing.md }]}
        >
          <SpotCard card={vm.spot} />
        </Animated.View>
      )}
      {vm.picker && (
        <Animated.View
          entering={enterUp}
          exiting={exitDown}
          style={[styles.picker, { bottom: spacing.md }]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.pickerRow}>
            <View style={styles.pickerBadge}>
              <Image
                source={pinIcon}
                tintColor={theme.far}
                style={styles.pickerIcon}
                accessible={false}
              />
            </View>
            <View style={styles.noticeText}>
              <AppText variant="label" accessibilityRole="header">
                {vm.picker.title}
              </AppText>
              <AppText variant="small" color="boira">
                {vm.picker.description}
              </AppText>
              {vm.picker.confirm && (
                <PressableScale onPress={vm.picker.confirm.onPress} style={styles.pickerAction}>
                  <AppText variant="link" color="far">
                    {vm.picker.confirm.label}
                  </AppText>
                </PressableScale>
              )}
              <PressableScale
                onPress={vm.picker.action.onPress}
                hitSlop={spacing.ms}
                style={styles.pickerAction}
              >
                <AppText variant="link" color="far">
                  {vm.picker.action.label}
                </AppText>
              </PressableScale>
            </View>
            <PressableScale
              onPress={vm.picker.onClose}
              accessibilityLabel={vm.picker.closeLabel}
              hitSlop={spacing.ms}
              style={styles.pickerClose}
            >
              <Image
                source={closeIcon}
                tintColor={theme.boira}
                style={styles.closeIcon}
                accessible={false}
              />
            </PressableScale>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: { flex: 1, backgroundColor: colors.nit, overflow: 'hidden' },
  catalogList: { gap: spacing.ms, paddingBottom: spacing.xl },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  mapActions: {
    position: 'absolute',
    bottom: spacing.md,
    left: spacing.md,
    right: sizes.touch + spacing.md,
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  mapLegend: {
    maxWidth: '60%',
    paddingHorizontal: spacing.ms,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  legendHeader: {
    minHeight: sizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  legendSymbol: { alignItems: 'center', gap: spacing.xxs },
  legendDotRow: { flexDirection: 'row', gap: spacing.xxs },
  legendDot: { width: spacing.xs, height: spacing.xs, borderRadius: radii.pill },
  legendChevron: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
    transform: [{ rotate: '-90deg' }],
  },
  legendChevronOpen: { transform: [{ rotate: '90deg' }] },
  mapAction: {
    minHeight: sizes.touch + 2,
    justifyContent: 'center',
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.vora,
    borderRadius: radii.md,
    paddingHorizontal: spacing.ms,
  },
  rankingViewport: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', left: spacing.md, right: spacing.md, gap: spacing.ms },
  mapHint: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  mapHintText: { flexShrink: 1 },
  mapHintIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  back: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  backIcon: { width: sizes.icon, height: sizes.icon },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  noticeText: { flex: 1, gap: spacing.xs },
  retryContainer: {
    gap: spacing.sm,
  },
  retryActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    gap: spacing.xs,
  },
  retryText: {
    color: colors.far,
  },
  retryIcon: { width: sizes.icon, height: sizes.icon },
  // El botó flota sobre el mapa, centrat a baix, on arriba el polze.
  nearbyDock: { marginLeft: 'auto', maxWidth: '50%' },
  nearby: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.touch + spacing.xs,
    paddingLeft: spacing.md,
    paddingRight: spacing.ml,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
    shadowColor: colors.nit,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    elevation: 8,
  },
  nearbyIcon: { width: sizes.icon, height: sizes.icon },
  picker: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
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
  spot: { position: 'absolute', left: spacing.md, right: spacing.md },
  pickerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.ms },
  pickerBadge: {
    width: sizes.chip,
    height: sizes.chip,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.vel,
  },
  pickerIcon: { width: sizes.iconSmall + spacing.xs, height: sizes.iconSmall + spacing.xs },
  pickerAction: { alignSelf: 'flex-start', marginTop: spacing.xs },
  pickerClose: {
    width: sizes.iconSmall + spacing.sm,
    height: sizes.iconSmall + spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  // Dins de la columna de dalt: queda sota la capçalera, sigui quina sigui la seva alçada.
  notice: {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
}));
