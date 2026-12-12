'use dom';

import 'maplibre-gl/dist/maplibre-gl.css';

import type { DOMProps } from 'expo/dom';
import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import { useEffect, useRef } from 'react';

import '@/core/map/maplibreWorker';
import { NIGHT_MAP_CSS, NIGHT_MAP_TINT } from '@/core/theme/nightMap';

import {
  bindClusterInteraction,
  CLUSTERS_LAYER,
  MARKERS_LAYER,
  type MapPoints,
  type MarkerMode,
  type MarkerPalette,
  syncMapPoints,
} from './pointMarkers';
import {
  EMPTY_PERSONAL_MARKERS,
  FAVORITES_LAYER,
  type PersonalMarkers,
  type PersonalPalette,
  syncPersonalMarkers,
  VIEWPOINTS_LAYER,
} from './personalMarkers';

export type MapCamera = {
  center: [number, number];
  zoom: number;
  pitch: number;
  minZoom: number;
  maxZoom: number;
  maxBounds: [number, number, number, number];
};

/** Colors dels controls de MapLibre: dins del WebView no hi ha tokens, arriben com a props. */
export type MapChrome = {
  background: string;
  surface: string;
  border: string;
  text: string;
  link: string;
};

/** Zona que ha d'omplir la càmera (`[[oest, sud], [est, nord]]`) i els marges que tapa la interfície. */
export type MapFit = {
  bounds: [[number, number], [number, number]];
  padding: { top: number; bottom: number; left: number; right: number };
};

/** Prou a prop per veure el relleu al voltant dels punts, sense acostar-s'hi massa si n'hi ha un. */
const FIT_MAX_ZOOM = 10.5;
/**
 * Un rànquing es mira des de dalt, com al mockup 03: MapLibre enquadra com si el mapa fos pla, i
 * amb la càmera inclinada els punts del sud quedaven sota el full.
 */
const FIT_PITCH = 0;
const pointIds = (points: MapPoints) =>
  new Set(points.features.map(({ properties }) => properties.id));

type NightMapProps = {
  mapStyle: StyleSpecification;
  camera: MapCamera;
  chrome: MapChrome;
  expandedAttributionClearance?: number;
  attributionCloseLabel: string;
  /** Mode nit (ADR-0032): el mapa passa a vermell amb un filtre. */
  night?: boolean;
  accessibilityLabel: string;
  userLocation: { lat: number; lon: number } | null;
  userHeading: number | null;
  locationActive: boolean;
  userLocationLabel: string;
  userLocationColor: string;
  points: MapPoints;
  markerPalette: MarkerPalette;
  /** Els núvols sense xifra (sense fenomen) o l'índex amb la xifra. Per defecte, l'índex. */
  markers?: MarkerMode;
  onPointPress: (id: string) => Promise<void>;
  /** Els miradors i els favorits de l'usuari, sempre visibles (HU51, TG-311). */
  personal?: PersonalMarkers;
  personalPalette: PersonalPalette;
  /** Tocar un mirador: l'`id` del mirador. Tocar un favorit és `onPointPress`. */
  onViewpointPress?: (id: string) => Promise<void>;
  /** Un toc al mapa fora dels marcadors, amb on ha caigut. Sense, tocar el mapa no fa res. */
  onMapPress?: (lat: number, lon: number) => Promise<void>;
  /** El lloc triat d'on surt un rànquing «A prop meu» (HU02), amb el seu nom accessible. */
  origin?: {
    lat: number;
    lon: number;
    label: string;
    color: string;
    kind?: 'origin' | 'spot';
  } | null;
  /** Agrupa els punts propers (el catàleg). Només compta en crear el mapa. */
  cluster?: boolean;
  /** Si n'hi ha, la càmera hi va (un rànquing); cada zona nova la torna a moure. */
  fit?: MapFit | null;
  dom?: DOMProps;
};

/**
 * Mapa nocturn amb MapLibre GL JS. És una DOM component: corre dins d'un WebView, i per això funciona
 * a Expo Go i té terreny 3D real (ADR-0015). Les props arriben serialitzades pel pont asíncron.
 */
export default function NightMap({
  mapStyle,
  camera,
  chrome,
  expandedAttributionClearance = 0,
  attributionCloseLabel,
  night = false,
  accessibilityLabel,
  points,
  userLocation,
  userHeading,
  locationActive,
  userLocationLabel,
  userLocationColor,
  markerPalette,
  markers = 'index',
  onPointPress,
  personal = EMPTY_PERSONAL_MARKERS,
  personalPalette,
  onViewpointPress,
  onMapPress,
  origin = null,
  cluster = true,
  fit = null,
}: NightMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const ready = useRef(false);
  const locationMarker = useRef<maplibregl.Marker | null>(null);
  const headingMarker = useRef<maplibregl.Marker | null>(null);
  const latestPoints = useRef({ points, markerPalette, markers });
  const latestPersonal = useRef({ personal, personalPalette });
  /** Els punts amb el pin a la vista, on el cor d'un favorit es desplaça damunt de l'anell. */
  const pins = useRef<ReadonlySet<string>>(new Set());
  const onPointPressRef = useRef(onPointPress);
  const onViewpointPressRef = useRef(onViewpointPress);
  const onMapPressRef = useRef(onMapPress);
  // El pont torna a enviar les props a cada render natiu: el mapa es crea un sol cop amb les inicials.
  const initial = useRef({ mapStyle, camera, cluster, attributionCloseLabel });
  const latestFit = useRef(fit);
  const appliedFit = useRef<string | null>(null);

  useEffect(() => {
    onPointPressRef.current = onPointPress;
    onViewpointPressRef.current = onViewpointPress;
    onMapPressRef.current = onMapPress;
  }, [onPointPress, onViewpointPress, onMapPress]);

  useEffect(() => {
    latestPoints.current = { points, markerPalette, markers };
    const map = mapRef.current;
    if (map && ready.current) {
      syncMapPoints(
        map,
        points,
        markerPalette,
        initial.current.cluster,
        markers,
        new Set(latestPersonal.current.personal.favorites.map(({ id }) => id)),
        latestPersonal.current.personalPalette.favorite,
      );
      // Els punts poden haver tornat a crear les seves capes: les personals hi tornen a sobre.
      const { personal: current, personalPalette: palette } = latestPersonal.current;
      syncPersonalMarkers(map, current, palette, pins.current, pointIds(points));
    }
  }, [points, markerPalette, markers]);

  useEffect(() => {
    latestPersonal.current = { personal, personalPalette };
    const map = mapRef.current;
    if (map && ready.current) {
      const current = latestPoints.current;
      syncMapPoints(
        map,
        current.points,
        current.markerPalette,
        initial.current.cluster,
        current.markers,
        new Set(personal.favorites.map(({ id }) => id)),
        personalPalette.favorite,
      );
      syncPersonalMarkers(
        map,
        personal,
        personalPalette,
        pins.current,
        pointIds(latestPoints.current.points),
      );
    }
  }, [personal, personalPalette]);

  // El pont torna a enviar les props a cada render: només es mou la càmera si la zona ha canviat.
  const fitKey = fit ? JSON.stringify(fit) : null;
  useEffect(() => {
    latestFit.current = fit;
    const map = mapRef.current;
    if (map && ready.current) applyFit(map, latestFit.current, appliedFit);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fitKey` ja resumeix `fit`, que arriba com un objecte nou a cada render
  }, [fitKey]);

  useEffect(() => {
    if (!container.current) return;
    const { mapStyle: style, camera: view } = initial.current;
    const map = new maplibregl.Map({
      container: container.current,
      style,
      center: view.center,
      zoom: view.zoom,
      pitch: view.pitch,
      minZoom: view.minZoom,
      maxZoom: view.maxZoom,
      maxBounds: view.maxBounds,
      maxPitch: 75,
      // En dividir un clúster, evita superposar la fosa del pare amb els nous símbols.
      // MapLibre aplica aquesta opció a totes les etiquetes del mapa.
      fadeDuration: 0,
      attributionControl: { compact: true },
    });
    const attribution = container.current?.querySelector('.maplibregl-ctrl-attrib');
    const toggle = attribution?.querySelector<HTMLElement>('.maplibregl-ctrl-attrib-button');
    const credits = attribution?.querySelector('.maplibregl-ctrl-attrib-inner');
    if (attribution && toggle && credits) {
      const panel = document.createElement('div');
      panel.className = 'talaia-attribution-panel';
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'talaia-attribution-close';
      close.textContent = '×';
      close.setAttribute('aria-label', initial.current.attributionCloseLabel);
      close.addEventListener('click', () => {
        toggle.click();
        toggle.focus();
      });
      panel.append(credits, close);
      attribution.append(panel);
      attribution.classList.add('maplibregl-compact');
      attribution.classList.remove('maplibregl-compact-show');
    }
    mapRef.current = map;
    // Un mirador o un cor damunt d'un grup ja té la seva acció: el grup no amplia el mapa.
    const unbindClusters = bindClusterInteraction(
      map,
      [VIEWPOINTS_LAYER, FAVORITES_LAYER],
      (at) => {
        const palette = latestPoints.current.markerPalette;
        const disc = document.createElement('div');
        disc.className = 'talaia-cluster-loading';
        disc.style.backgroundColor = palette.clusterBackground;
        disc.style.borderColor = palette.clusterBorder;
        disc.style.color = palette.text;
        const spinner = document.createElement('div');
        spinner.className = 'talaia-cluster-spinner';
        disc.append(spinner);
        const marker = new maplibregl.Marker({ element: disc }).setLngLat(at).addTo(map);
        return () => marker.remove();
      },
    );
    /** Hi ha alguna cosa d'aquestes capes on s'ha tocat. */
    const hit = (event: maplibregl.MapMouseEvent, ids: string[]) => {
      const layers = ids.filter((id) => map.getLayer(id));
      return layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0;
    };
    /** Un mirador va per sobre: si s'ha tocat i té acció (no en un rànquing), mana ell. */
    const viewpointTakes = (event: maplibregl.MapMouseEvent) =>
      onViewpointPressRef.current !== undefined && hit(event, [VIEWPOINTS_LAYER]);
    const clickPoint = (event: maplibregl.MapLayerMouseEvent) => {
      if (viewpointTakes(event)) return;
      const id = event.features?.[0]?.properties?.id;
      if (typeof id === 'string') void onPointPressRef.current(id);
    };
    const clickViewpoint = (event: maplibregl.MapLayerMouseEvent) => {
      const id = event.features?.[0]?.properties?.id;
      const press = onViewpointPressRef.current;
      if (typeof id === 'string' && press) void press(id);
    };
    // El cor és una marca damunt del pin: fa el mateix que el punt, però només un cop.
    const clickFavorite = (event: maplibregl.MapLayerMouseEvent) => {
      if (hit(event, [MARKERS_LAYER]) || viewpointTakes(event)) return;
      const id = event.features?.[0]?.properties?.id;
      if (typeof id === 'string') void onPointPressRef.current(id);
    };
    // Un toc sobre un marcador o un grup ja té la seva acció: només compta el que cau al terreny.
    const clickMap = (event: maplibregl.MapMouseEvent) => {
      const press = onMapPressRef.current;
      if (!press) return;
      if (hit(event, [MARKERS_LAYER, CLUSTERS_LAYER, VIEWPOINTS_LAYER, FAVORITES_LAYER])) return;
      void press(event.lngLat.lat, event.lngLat.lng);
    };
    const enterPoint = () => {
      map.getCanvas().style.cursor = 'pointer';
    };
    const leavePoint = () => {
      map.getCanvas().style.cursor = '';
    };
    map.on('click', MARKERS_LAYER, clickPoint);
    map.on('click', VIEWPOINTS_LAYER, clickViewpoint);
    map.on('click', FAVORITES_LAYER, clickFavorite);
    map.on('click', clickMap);
    for (const layer of [MARKERS_LAYER, VIEWPOINTS_LAYER, FAVORITES_LAYER]) {
      map.on('mouseenter', layer, enterPoint);
      map.on('mouseleave', layer, leavePoint);
    }
    // Les dades poden arribar abans o després que l'estil s'hagi carregat.
    map.on('load', () => {
      ready.current = true;
      syncMapPoints(
        map,
        latestPoints.current.points,
        latestPoints.current.markerPalette,
        initial.current.cluster,
        latestPoints.current.markers,
        new Set(latestPersonal.current.personal.favorites.map(({ id }) => id)),
        latestPersonal.current.personalPalette.favorite,
      );
      syncPersonalMarkers(
        map,
        latestPersonal.current.personal,
        latestPersonal.current.personalPalette,
        pins.current,
        pointIds(latestPoints.current.points),
      );
      applyFit(map, latestFit.current, appliedFit);
    });
    return () => {
      unbindClusters();
      map.off('click', MARKERS_LAYER, clickPoint);
      map.off('click', VIEWPOINTS_LAYER, clickViewpoint);
      map.off('click', FAVORITES_LAYER, clickFavorite);
      map.off('click', clickMap);
      for (const layer of [MARKERS_LAYER, VIEWPOINTS_LAYER, FAVORITES_LAYER]) {
        map.off('mouseenter', layer, enterPoint);
        map.off('mouseleave', layer, leavePoint);
      }
      ready.current = false;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  const originLat = origin?.lat;
  const originLon = origin?.lon;
  const originLabel = origin?.label;
  const originColor = origin?.color;
  const originKind = origin?.kind;
  useEffect(() => {
    const map = mapRef.current;
    const savedViewpoint =
      originKind === 'spot' &&
      personal.viewpoints.some(({ lat, lon }) => lat === originLat && lon === originLon);
    if (
      !map ||
      savedViewpoint ||
      originLat === undefined ||
      originLon === undefined ||
      !Number.isFinite(originLat) ||
      !Number.isFinite(originLon)
    ) {
      return;
    }
    // El punt de sortida, amb un halo quiet perquè no es confongui amb la ubicació (que batega).
    // MapLibre col·loca el marcador amb `transform`: l'entrada s'anima en un fill.
    const element = document.createElement('div');
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', originLabel ?? '');
    Object.assign(element.style, { width: '14px', height: '14px', pointerEvents: 'none' });
    const dot = document.createElement('span');
    dot.className = 'talaia-origin';
    Object.assign(dot.style, {
      display: 'block',
      width: '100%',
      height: '100%',
      borderRadius: '50%',
      boxSizing: 'border-box',
      backgroundColor: originColor ?? '',
      border: `2px solid ${markerPalette.background}`,
      boxShadow: `0 0 0 5px ${originColor}38, 0 0 18px 4px ${originColor}55`,
    });
    const isSpot = originKind === 'spot';
    if (isSpot) {
      Object.assign(element.style, { width: '44px', height: '58px' });
      Object.assign(dot.style, {
        border: 'none',
        backgroundColor: 'transparent',
        boxShadow: 'none',
        color: originColor,
      });
      dot.innerHTML = `<svg viewBox="0 0 44 58" width="100%" height="100%" aria-hidden="true">
        <path d="M22 39v16" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="22" cy="55" r="2.5" fill="currentColor"/>
        <circle cx="22" cy="22" r="17" fill="${markerPalette.background}" stroke="currentColor"
          stroke-width="2" stroke-dasharray="3 3"/>
        <path d="M22 29s-6-4.9-6-9a6 6 0 0 1 12 0c0 4.1-6 9-6 9Z"
          fill="none" stroke="currentColor" stroke-width="1.5"/>
        <circle cx="22" cy="20" r="1.7" fill="none" stroke="currentColor" stroke-width="1.5"/>
      </svg>`;
    }
    element.appendChild(dot);
    const marker = new maplibregl.Marker({
      element,
      pitchAlignment: 'viewport',
      ...(isSpot ? { anchor: 'bottom', offset: [0, 3] } : {}),
    })
      .setLngLat([originLon, originLat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [
    originLat,
    originLon,
    originLabel,
    originColor,
    originKind,
    markerPalette.background,
    personal,
  ]);

  const lat = userLocation?.lat;
  const lon = userLocation?.lon;
  const hasLocation =
    lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasLocation) return;
    const dot = document.createElement('div');
    dot.className = 'talaia-location';
    const pulse = document.createElement('span');
    pulse.className = 'talaia-location-pulse';
    pulse.setAttribute('aria-hidden', 'true');
    dot.appendChild(pulse);
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', userLocationLabel);
    Object.assign(dot.style, {
      width: '16px',
      height: '16px',
      borderRadius: '50%',
      boxSizing: 'border-box',
      backgroundColor: userLocationColor,
      border: `2px solid ${markerPalette.text}`,
      pointerEvents: 'none',
      color: userLocationColor,
      zIndex: '2',
    });
    // Marcador independent dels punts d'observació: mai entra en un clúster.
    const marker = new maplibregl.Marker({ element: dot, pitchAlignment: 'viewport' })
      .setLngLat([0, 0])
      .addTo(map);
    locationMarker.current = marker;
    return () => {
      locationMarker.current = null;
      marker.remove();
    };
  }, [hasLocation, userLocationLabel, userLocationColor, markerPalette.text]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasLocation) return;
    const cone = document.createElement('div');
    cone.setAttribute('aria-hidden', 'true');
    Object.assign(cone.style, {
      width: '80px',
      height: '80px',
      pointerEvents: 'none',
      color: userLocationColor,
    });
    // Fletxeta per apuntar la direcció
    cone.innerHTML =
      '<svg width="80" height="80" viewBox="0 0 80 80"><path d="M40 20 L45 29 Q40 26 35 29 Z" fill="currentColor"/></svg>';
    cone.style.visibility = 'hidden';
    const marker = new maplibregl.Marker({
      element: cone,
      rotationAlignment: 'map',
      pitchAlignment: 'viewport',
    })
      .setLngLat([0, 0])
      .addTo(map);
    headingMarker.current = marker;
    return () => {
      headingMarker.current = null;
      marker.remove();
    };
  }, [hasLocation, userLocationColor]);

  useEffect(() => {
    if (!hasLocation || lat === undefined || lon === undefined) return;
    locationMarker.current?.setLngLat([lon, lat]);
    headingMarker.current?.setLngLat([lon, lat]);
  }, [lat, lon, hasLocation, userLocationLabel, userLocationColor, markerPalette.text]);

  useEffect(() => {
    const marker = headingMarker.current;
    if (!marker) return;
    const visible = userHeading !== null && Number.isFinite(userHeading) && locationActive;
    marker.getElement().style.visibility = visible ? 'visible' : 'hidden';
    if (visible) marker.setRotation(userHeading);
  }, [userHeading, locationActive, lat, lon, userLocationColor]);

  return (
    <>
      <style>{`
        .talaia-cluster-loading {
          width: 46px; height: 46px; box-sizing: border-box; border: 1px solid;
          border-radius: 50%; display: grid; place-items: center; pointer-events: none;
        }
        .talaia-cluster-spinner {
          width: 19px; height: 19px; box-sizing: border-box; border: 2px solid currentColor;
          border-right-color: transparent; border-radius: 50%;
          animation: talaia-cluster-spin 800ms linear infinite;
        }
        @keyframes talaia-cluster-spin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .talaia-cluster-spinner { animation: none; }
        }
        .talaia-location-pulse {
          position: absolute; inset: -7px; border-radius: 50%;
          background: currentColor; pointer-events: none;
          animation: talaia-location-pulse 2200ms ease-out infinite;
          animation-play-state: ${locationActive ? 'running' : 'paused'};
          z-index: -1;
        }
        @keyframes talaia-location-pulse {
          0% { transform: scale(0.65); opacity: 0.3; }
          75%, 100% { transform: scale(1.65); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .talaia-location-pulse { animation: none; opacity: 0.12; }
        }

        .talaia-origin { animation: talaia-origin-drop 420ms cubic-bezier(0.2, 0.9, 0.3, 1.25) both; }
        @keyframes talaia-origin-drop {
          from { transform: translateY(-10px) scale(0.4); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .talaia-origin { animation: none; }
        }

        .maplibregl-ctrl-attrib { background-color: ${chrome.background} !important; color: ${chrome.text}; }
        .maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib.maplibregl-compact {
          box-sizing: border-box;
          width: 48px;
          height: 48px;
          margin: 0 16px 16px 0;
          padding: 0;
          border: 1px solid ${chrome.border};
          border-radius: 50%;
          background-color: ${chrome.surface} !important;
        }
        .maplibregl-ctrl-attrib.maplibregl-compact::after { display: none; }
        .maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button {
          display: grid;
          place-items: center;
          inset: 0;
          width: 100%;
          height: 100%;
          border-radius: inherit;
          background-image: none;
          color: ${chrome.link};
          filter: none;
        }
        .maplibregl-ctrl-attrib-button::before {
          content: 'i';
          font: 700 18px/1 system-ui, sans-serif;
        }
        .talaia-attribution-panel { display: none; }
        .maplibregl-compact-show .talaia-attribution-panel {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          position: absolute;
          right: -17px;
          bottom: max(calc(100% + 8px), ${expandedAttributionClearance}px);
          box-sizing: border-box;
          width: 100vw;
          padding: 12px;
          white-space: normal;
          overflow-wrap: anywhere;
          color: ${chrome.link};
          background-color: ${chrome.background};
        }
        .maplibregl-compact-show .talaia-attribution-panel .maplibregl-ctrl-attrib-inner {
          flex: 1;
          min-width: 0;
          align-self: center;
        }
        .talaia-attribution-close {
          flex: none;
          width: 44px;
          height: 44px;
          padding: 0;
          border: 0;
          border-radius: 50%;
          color: ${chrome.link};
          background: transparent;
          font: 400 24px/1 system-ui, sans-serif;
          cursor: pointer;
        }
        .maplibregl-ctrl-attrib a { color: ${chrome.link}; }
        .maplibregl-ctrl-attrib-button { background-color: transparent !important; filter: invert(1); }
        ${night ? NIGHT_MAP_CSS : ''}
      `}</style>
      <div
        ref={container}
        role="region"
        aria-label={accessibilityLabel}
        style={{
          position: 'fixed',
          inset: 0,
          background: chrome.background,
        }}
      />
      {night && <div aria-hidden style={{ position: 'fixed', ...NIGHT_MAP_TINT }} />}
    </>
  );
}

function applyFit(map: maplibregl.Map, fit: MapFit | null, applied: { current: string | null }) {
  const key = fit ? JSON.stringify(fit) : null;
  if (!fit || key === applied.current) return;
  applied.current = key;
  map.fitBounds(fit.bounds, {
    padding: fit.padding,
    maxZoom: FIT_MAX_ZOOM,
    pitch: FIT_PITCH,
    // Amb «reduir moviment», la càmera hi salta sense animació.
    duration: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1600,
  });
}
