import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, themes, useTheme } from '@/core/theme/theme';
import { linkHitSlop, motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { BackButton } from '@/shared/ui/BackButton';
import { Screen } from '@/shared/ui/Screen';
import { TextField } from '@/shared/ui/TextField';
import { StateMessage } from '@/shared/ui/StateMessage';
import { PressableScale } from '@/shared/ui/PressableScale';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';
import { svgIcon } from '@/shared/ui/svgIcon';

import { MapHintCard } from '../onboarding/MapHintCard';
import { RecommendationsFilters } from '../recommendations/RecommendationsFilters';
import {
  IndexLegend,
  IndexScaleHint,
  RecommendationsSummary,
} from '../recommendations/RecommendationsHeader';
import { RecommendationsSheet } from '../recommendations/RecommendationsSheet';

import { SaveViewpointSheet } from '../viewpoints/SaveViewpointSheet';

import NightMap from './NightMap';
import { PhenomenonSheet } from './PhenomenonSheet';
import { PointCard } from './PointCard';
import { SpotCard } from './SpotCard';
import { useMapViewModel } from './useMapViewModel';

/**
 * Marges de l'enquadrament (mockup 03): la capçalera i la llegenda a dalt, i el full a baix (obert
 * o plegat). A dalt i als costats, també l'espai del marcador, que es dibuixa per sobre del punt.
 */
const searchIcon = require('@/assets/images/explora/cerca.svg');
const favoriteIcon = require('@/assets/images/point/heart-filled.svg');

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
/** Miradors (agulla amb estrella) i favorits (cor) visibles al mapa (HU51, TG-311). */
const personalPalette = {
  background: normal.nit,
  text: normal.lluna,
  viewpoint: normal.far,
  favorite: normal.far,
};

/** En mode nit, en el color més clar, com els pins: el filtre el passa al vermell més viu. */
const nightPersonalPalette = {
  ...personalPalette,
  viewpoint: normal.lluna,
  favorite: normal.lluna,
};

const nightMarkerPalette = {
  ...markerPalette,
  ras: normal.lluna,
  jus: normal.lluna,
  tap: normal.lluna,
  shapes: true,
};

// Les icones porten el traç negre: el color el posa `tintColor`, perquè canvia amb el tema.
const retryIcon = svgIcon(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 19.7A7.7 7.7 0 1 1 18.7 12V14.7"/>
      <path d="M16.6 12.6L18.7 14.7L20.8 12.6"/>
    </svg>
  `);

const tapIcon = svgIcon(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8a4 4 0 1 1 6-4M7 16l-2-2a1.5 1.5 0 0 1 2-2l3 2V7a1.5 1.5 0 0 1 3 0v5l5 1a2 2 0 0 1 1.5 2l-.5 3a3 3 0 0 1-3 3h-3a4 4 0 0 1-3-1.5Z"/></svg>',
);

/** La fletxa de navegació de «Des d'on surts» (mockup 02), del color de la ubicació (`ubicacio`). */
const nearbyIcon = svgIcon(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 22"
      fill="none" stroke="#000" stroke-width="1.83"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M2.75 10.08L19.25 2.75L11.92 19.25L10.08 11.92L2.75 10.08Z"/>
    </svg>
  `);

/** L'agulla de «Toca el mapa» (mockup 03): el punt de sortida que es tria. */
const pinIcon = svgIcon(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8"
      stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/>
      <circle cx="12" cy="10" r="2.3"/>
    </svg>
  `);

const menuIcon = (paths: string) =>
  svgIcon(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      paths +
      '</svg>',
  );
const chevronIcon = menuIcon('<path d="m9 5 7 7-7 7"/>');
const viewpointIcon = menuIcon(
  '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><path d="m12 6 .8 2.2 2.2.8-2.2.8L12 12l-.8-2.2L9 9l2.2-.8Z"/>',
);
const compareIcon = menuIcon('<path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4"/>');
const listIcon = menuIcon('<path d="M8 6h12M8 12h12M8 18h12M3 6h.1M3 12h.1M3 18h.1"/>');
/** Un ull ratllat: el fenomen triat ara no passa enlloc. */
const nothingIcon = menuIcon(
  '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8"/><path d="M4 20 20 4"/>',
);

const closeIcon = svgIcon(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round">
      <path d="M7 7L17 17M17 7L7 17"/>
    </svg>
  `);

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
  const [legendVisible, setLegendVisible] = useState(false);
  const [legendHeight, setLegendHeight] = useState(0);
  const styles = useStyles();
  const { name, colors: theme } = useTheme();
  const night = name === 'vermell';
  // Els controls i els marcadors HTML queden fora del filtre del mode nit: van amb el tema.
  const chrome = useMemo(
    () => ({
      background: theme.nit,
      surface: theme.sheet,
      text: theme.boira,
      link: theme.lluna,
      border: theme.vora,
    }),
    [theme],
  );
  const origin = vm.origin && { ...vm.origin, color: theme.far };
  const insets = useSafeAreaInsets();
  const canRetry = vm.notice?.kind === 'error' || vm.notice?.kind === 'empty';
  const recommendations = vm.recommendations;
  const showMapActions =
    !recommendations && !vm.spot && !vm.picker && !vm.selectedPoint && !vm.viewpointMode;
  const viewpointLat = vm.viewpointLocation?.lat;
  const viewpointLon = vm.viewpointLocation?.lon;
  const bounds = useMemo(() => {
    if (recommendations?.bounds) return recommendations.bounds;
    if (viewpointLat === undefined || viewpointLon === undefined) return null;
    return [
      [viewpointLon, viewpointLat],
      [viewpointLon, viewpointLat],
    ] as [[number, number], [number, number]];
  }, [recommendations?.bounds, viewpointLat, viewpointLon]);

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
    return (
      <Screen title={vm.listTitle} back={vm.listBack} edges={['top']}>
        {vm.notice && (
          <View style={styles.noticeRow}>
            <AppText variant="small">{vm.notice.title}</AppText>
            {canRetry && (
              <PressableScale onPress={vm.retry} hitSlop={linkHitSlop}>
                <AppText variant="link" color="far">
                  {vm.retryLabel}
                </AppText>
              </PressableScale>
            )}
          </View>
        )}
        <TextField
          label={vm.listSearchLabel}
          hideLabel
          placeholder={vm.listSearchLabel}
          leadingIcon={
            <Image
              source={searchIcon}
              tintColor={theme.boira}
              style={styles.searchIcon}
              accessible={false}
            />
          }
          value={vm.listSearch}
          onChangeText={vm.setListSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        <ScrollView
          contentContainerStyle={styles.catalogList}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {vm.notice?.kind !== 'loading' &&
            vm.notice?.kind !== 'error' &&
            vm.listSearch.trim().length > 0 &&
            vm.catalogEntries.length === 0 &&
            vm.viewpoints.length === 0 &&
            !vm.viewpointsLoading &&
            !vm.viewpointsError && <StateMessage title={vm.listNoMatches} />}
          {vm.viewpointsError && (
            <StateMessage
              title={vm.viewpointsErrorLabel}
              action={{ label: vm.retryLabel, onPress: vm.retryViewpoints }}
            />
          )}
          {vm.viewpointsLoading && <ActivityIndicator />}
          {vm.viewpoints.length > 0 && (
            <View style={styles.sectionHeading}>
              <AppText variant="heading" accessibilityRole="header">
                {vm.viewpointsLabel}
              </AppText>
              <AppText variant="small" color="boira">
                {vm.viewpointHint}
              </AppText>
            </View>
          )}
          {vm.viewpoints.map((viewpoint) => (
            <PressableScale
              key={viewpoint.id}
              onPress={() =>
                vm.openViewpoint(viewpoint.lat, viewpoint.lon, viewpoint.nom, viewpoint.id)
              }
              style={styles.catalogRow}
            >
              <Image
                source={viewpointIcon}
                tintColor={theme.far}
                style={styles.catalogIcon}
                accessible={false}
              />
              <AppText variant="label" style={styles.noticeText}>
                {viewpoint.nom}
              </AppText>
              <Image
                source={chevronIcon}
                tintColor={theme.boira}
                style={styles.catalogIcon}
                accessible={false}
              />
            </PressableScale>
          ))}
          <View style={styles.pointsSection}>
            <View style={styles.sectionTitleRow}>
              <AppText variant="heading" accessibilityRole="header" style={styles.sectionTitle}>
                {vm.pointsTitle}
              </AppText>
              {vm.compare && (
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={vm.compare.label}
                  onPress={vm.compare.onPress}
                  style={styles.compareAction}
                >
                  <Image
                    source={compareIcon}
                    tintColor={theme.far}
                    style={styles.catalogIcon}
                    accessible={false}
                  />
                  <AppText variant="link" color="far">
                    {vm.compare.label}
                  </AppText>
                </PressableScale>
              )}
            </View>
            <AppText variant="small" color="boira">
              {vm.listOrder}
            </AppText>
            <AppText variant="small" color="boira">
              {vm.pointHint}
            </AppText>
          </View>
          {vm.catalogEntries.map(({ properties, index, clouds, cloudBand, favorite }, position) => {
            return (
              <PressableScale
                key={properties.id}
                onPress={() => void vm.openPoint(properties.id)}
                style={styles.catalogRow}
              >
                <View style={styles.noticeText}>
                  <View style={styles.pointName}>
                    <AppText variant="label" style={styles.pointNameText}>
                      {position + 1}. {properties.nom}
                    </AppText>
                    {favorite && (
                      <Image
                        source={favoriteIcon}
                        tintColor={theme.far}
                        style={styles.favoriteIcon}
                        accessibilityLabel={vm.favoriteLabel}
                      />
                    )}
                  </View>
                  <AppText variant="small" color="boira">
                    {properties.municipi}
                  </AppText>
                </View>
                {index && <IndexIndicator index={index} />}
                {clouds && (
                  <View style={styles.cloudStatus}>
                    {cloudBand && (
                      <View style={[styles.cloudDot, { backgroundColor: theme[cloudBand] }]} />
                    )}
                    <AppText variant="small" color="boira">
                      {clouds}
                    </AppText>
                  </View>
                )}
                <Image
                  source={chevronIcon}
                  tintColor={theme.boira}
                  style={styles.catalogIcon}
                  accessible={false}
                />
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
        attributionCloseLabel={vm.attributionCloseLabel}
        expandedAttributionClearance={showMapActions ? legendHeight + spacing.md : 0}
        accessibilityLabel={vm.accessibilityLabel}
        userLocation={vm.userLocation}
        userHeading={vm.userHeading}
        locationActive={vm.locationActive}
        userLocationLabel={vm.userLocationLabel}
        userLocationColor={theme.ubicacio}
        points={vm.points}
        markerPalette={night ? nightMarkerPalette : markerPalette}
        markers={vm.markers}
        onPointPress={vm.openPoint}
        personal={vm.personal}
        personalPalette={night ? nightPersonalPalette : personalPalette}
        onViewpointPress={vm.onViewpointPress}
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
      <View style={[styles.top, { top: insets.top + spacing.ms }]} pointerEvents="box-none">
        {(!showMapActions || vm.notice?.kind !== 'inactive') && noticeCard}
        <View style={styles.topRow}>
          {vm.back && <BackButton {...vm.back} />}
          {recommendations && <RecommendationsSummary header={recommendations.header} />}
          {recommendations && <RecommendationsFilters />}
          {showMapActions && (
            // Una sola línia: si amb el text gran no hi caben, la fila es desplaça de costat.
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.mapButtonsScroll}
              contentContainerStyle={styles.mapButtons}
            >
              <PressableScale
                haptic
                onPress={vm.phenomenonSheet.onOpen}
                accessibilityRole="button"
                accessibilityLabel={vm.phenomenonLabel}
                accessibilityHint={vm.phenomenonHint}
                accessibilityState={{ expanded: vm.phenomenonSheet.open }}
                style={styles.dockButton}
              >
                <AppText variant="label" numberOfLines={1} style={styles.dockLabel}>
                  {vm.phenomenonLabel}
                </AppText>
                <Image
                  source={require('@/assets/images/alerts/enrere.svg')}
                  tintColor={theme.boira}
                  style={styles.legendChevron}
                  accessible={false}
                />
              </PressableScale>
              {vm.nearby && (
                <PressableScale
                  haptic
                  onPress={vm.nearby.onPress}
                  accessibilityLabel={vm.nearby.label}
                  accessibilityHint={vm.nearby.hint}
                  accessibilityState={{ busy: vm.nearby.loading }}
                  style={styles.dockButton}
                >
                  {vm.nearby.loading ? (
                    <ActivityIndicator
                      testID="nearby-loading"
                      size="small"
                      color={theme.ubicacio}
                      style={styles.actionIcon}
                    />
                  ) : (
                    <Image
                      source={nearbyIcon}
                      tintColor={theme.ubicacio}
                      style={styles.actionIcon}
                      accessible={false}
                    />
                  )}
                  <AppText variant="label" numberOfLines={1} style={styles.dockLabel}>
                    {vm.nearby.label}
                  </AppText>
                </PressableScale>
              )}
            </ScrollView>
          )}
        </View>
        {showMapActions && vm.notice?.kind === 'inactive' && (
          <View style={styles.statusChip} accessibilityLiveRegion="polite">
            <Image
              source={nothingIcon}
              tintColor={theme.far}
              style={styles.mapHintIcon}
              accessible={false}
            />
            <AppText variant="small" color="boira" style={styles.mapHintText}>
              <AppText variant="label">{vm.notice.title}.</AppText> {vm.notice.description}
            </AppText>
          </View>
        )}
        {recommendations && <IndexScaleHint text={recommendations.header.indexScale} />}
        {recommendations && <IndexLegend items={recommendations.header.legend} />}
      </View>
      {recommendations && !vm.selectedPoint && (
        // La barra de pestanyes queda sota la pantalla (ADR-0037): el full no ha de deixar-ne marge.
        <View testID="ranking-safe-area" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <View style={styles.rankingViewport} pointerEvents="box-none">
            <RecommendationsSheet sheet={recommendations.sheet} />
          </View>
        </View>
      )}
      {showMapActions && (
        <View
          style={styles.legendDock}
          pointerEvents="box-none"
          onLayout={(event) => setLegendHeight(event.nativeEvent.layout.height)}
        >
          {legendVisible && (
            <View style={styles.legendPanel} pointerEvents="none">
              <IndexLegend items={vm.legend} vertical />
            </View>
          )}
          {vm.tutorialHint ? (
            <MapHintCard onDismiss={vm.tutorialHint.onDismiss} />
          ) : (
            vm.hint &&
            (!vm.notice || vm.notice.kind === 'inactive') && (
              <View style={styles.mapHint} pointerEvents="none">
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
            )
          )}
          <View style={styles.bottomRow} pointerEvents="box-none">
            <PressableScale
              onPress={() => setLegendVisible((visible) => !visible)}
              accessibilityState={{ expanded: legendVisible }}
              style={[styles.dockButton, legendVisible && styles.legendButtonActive]}
            >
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
              <AppText variant="label">{vm.legendLabel}</AppText>
              <Image
                source={require('@/assets/images/alerts/enrere.svg')}
                tintColor={theme.boira}
                style={[styles.legendChevron, legendVisible && styles.legendChevronOpen]}
                accessible={false}
              />
            </PressableScale>

            <PressableScale
              onPress={vm.openList}
              accessibilityLabel={vm.listLabel}
              style={styles.dockButton}
            >
              <Image
                source={listIcon}
                tintColor={theme.lluna}
                style={styles.mapHintIcon}
                accessible={false}
              />
              <AppText variant="label" style={styles.dockLabel}>
                {vm.listLabel}
              </AppText>
            </PressableScale>
          </View>
        </View>
      )}
      <PhenomenonSheet sheet={vm.phenomenonSheet} />
      {vm.selectedPoint && (
        <Animated.View
          entering={enterUp}
          exiting={exitDown}
          style={[styles.spot, { bottom: spacing.md }]}
        >
          <PointCard key={vm.selectedPoint.point.properties.id} card={vm.selectedPoint} />
        </Animated.View>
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
              <PressableScale onPress={vm.picker.action.onPress} style={styles.pickerAction}>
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
      <SaveViewpointSheet sheet={vm.saveViewpoint} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: { flex: 1, backgroundColor: colors.nit, overflow: 'hidden' },
  searchIcon: { width: sizes.icon, height: sizes.icon },
  catalogIcon: { width: sizes.icon, height: sizes.icon },
  pointName: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  pointNameText: { flexShrink: 1 },
  favoriteIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  sectionHeading: { gap: spacing.xs, marginTop: spacing.sm },
  pointsSection: { gap: spacing.xs, marginTop: spacing.md },
  sectionTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sectionTitle: { flexShrink: 1 },
  compareAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touch,
  },
  cloudStatus: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  cloudDot: { width: spacing.xs, height: spacing.xs, borderRadius: radii.pill },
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
  legendDock: {
    position: 'absolute',
    bottom: spacing.md,
    left: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingRight: sizes.touch + spacing.sm,
  },
  legendPanel: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    padding: spacing.ms,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  legendButtonActive: { backgroundColor: colors.crep },
  legendSymbol: { alignItems: 'center', gap: spacing.xxs },
  legendDotRow: { flexDirection: 'row', gap: spacing.xxs },
  legendDot: { width: spacing.xs, height: spacing.xs, borderRadius: radii.pill },
  legendChevron: {
    width: sizes.iconSmall,
    height: sizes.iconSmall,
    transform: [{ rotate: '-90deg' }],
  },
  legendChevronOpen: { transform: [{ rotate: '90deg' }] },
  rankingViewport: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', left: spacing.md, right: spacing.md, gap: spacing.ms },
  statusChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
    borderRadius: radii.pill,
  },
  mapHint: {
    alignSelf: 'center',
    marginBottom: spacing.sm,
    backgroundColor: colors.sheet,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.vora,
  },
  mapHintText: { flexShrink: 1 },
  mapHintIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
  dockLabel: { flexShrink: 1 },
  dockButton: {
    flexShrink: 1,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.touch + spacing.xs,
    paddingHorizontal: spacing.md,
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
  mapButtonsScroll: { flexGrow: 0, flexShrink: 1 },
  mapButtons: { flexDirection: 'row', gap: spacing.sm },
  actionIcon: { width: sizes.icon, height: sizes.icon },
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
  // Alçada i no `hitSlop`: n'hi ha dos de seguits i les zones de tacte s'encavalcarien.
  pickerAction: { alignSelf: 'flex-start', minHeight: sizes.touch, justifyContent: 'center' },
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
