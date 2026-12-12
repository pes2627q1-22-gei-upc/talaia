import type { FeatureCollection, Point } from 'geojson';
import type { GeoJSONSource, LayerSpecification, Map } from 'maplibre-gl';

/**
 * El que l'usuari té desat i surt sempre al mapa (HU51, TG-311): els seus miradors i els seus
 * favorits, en qualsevol fenomen i també amb un rànquing.
 */
export type PersonalMarkers = {
  viewpoints: { id: string; nom: string; lat: number; lon: number }[];
  /** `id` és el del punt: tocar-lo fa el mateix que tocar el punt. */
  favorites: { id: string; lat: number; lon: number }[];
};

export type PersonalPalette = {
  /** El fons del mapa: el contorn de les icones i el halo dels noms. */
  background: string;
  text: string;
  viewpoint: string;
  favorite: string;
};

export const EMPTY_PERSONAL_MARKERS: PersonalMarkers = { viewpoints: [], favorites: [] };
export const VIEWPOINTS_SOURCE = 'talaia-viewpoints';
export const VIEWPOINTS_LAYER = 'talaia-viewpoint-markers';
export const FAVORITES_SOURCE = 'talaia-favorites';
export const FAVORITES_LAYER = 'talaia-favorite-markers';
const VIEWPOINT_IMAGE = 'talaia-viewpoint-pin';
const FAVORITE_IMAGE = 'talaia-favorite-heart';
const VIEWPOINT_WIDTH = 30;
const VIEWPOINT_HEIGHT = 40;
const HEART_SIZE = 18;
/**
 * On cau el cor, damunt de l'anell del pin del catàleg (`pointMarkers.ts`: el centre de l'anell és
 * 33 px per sobre del punt i el radi és de 17): a dalt a la dreta. Només si el pin es veu: si el
 * punt és dins d'un grup, no és al rànquing o encara no ha carregat, el cor va sobre el lloc.
 */
const HEART_OFFSET: [number, number] = [14, -48];
const NO_OFFSET: [number, number] = [0, 0];
const NO_PINS: ReadonlySet<string> = new Set();

const sourceData = new WeakMap<GeoJSONSource, string>();
const paletteKeys = new WeakMap<Map, string>();

function canvas(width: number, height: number, pixelRatio: number) {
  const element = document.createElement('canvas');
  element.width = width * pixelRatio;
  element.height = height * pixelRatio;
  const ctx = element.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(pixelRatio, pixelRatio);
  return { element, ctx };
}

/** Una agulla plena amb una estrella: no es confon amb l'anell d'un punt ni amb el lloc tocat. */
export function drawViewpointPin(color: string, background: string, pixelRatio = 2): ImageData {
  const { element, ctx } = canvas(VIEWPOINT_WIDTH, VIEWPOINT_HEIGHT, pixelRatio);
  const cx = VIEWPOINT_WIDTH / 2;
  const cy = 14;
  ctx.beginPath();
  ctx.moveTo(cx, VIEWPOINT_HEIGHT - 1);
  ctx.bezierCurveTo(cx - 4, 30, 2, 22, 2, cy);
  ctx.arc(cx, cy, cx - 2, Math.PI, 0);
  ctx.bezierCurveTo(VIEWPOINT_WIDTH - 2, 22, cx + 4, 30, cx, VIEWPOINT_HEIGHT - 1);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = background;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 7 : 3;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    ctx.lineTo(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
  }
  ctx.closePath();
  ctx.fillStyle = background;
  ctx.fill();
  return ctx.getImageData(0, 0, element.width, element.height);
}

/** Un cor petit, amb contorn del fons perquè es vegi damunt de l'anell. */
export function drawFavoriteHeart(color: string, background: string, pixelRatio = 2): ImageData {
  const { element, ctx } = canvas(HEART_SIZE, HEART_SIZE, pixelRatio);
  ctx.beginPath();
  ctx.moveTo(9, 15.5);
  ctx.bezierCurveTo(2, 11, 1.5, 7, 3, 4.5);
  ctx.bezierCurveTo(5, 1.5, 8, 2.5, 9, 5);
  ctx.bezierCurveTo(10, 2.5, 13, 1.5, 15, 4.5);
  ctx.bezierCurveTo(16.5, 7, 16, 11, 9, 15.5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = background;
  ctx.stroke();
  return ctx.getImageData(0, 0, element.width, element.height);
}

function collection(
  items: { id: string; lat: number; lon: number; nom?: string; pin?: boolean }[],
): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: items
      .filter(({ lat, lon }) => Number.isFinite(lat) && Number.isFinite(lon))
      .map(({ id, lat, lon, ...rest }) => ({
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [lon, lat] },
        properties: { id, ...rest },
      })),
  };
}

/**
 * Les dues fonts, planes per al worker de MapLibre. `pins` són els punts que tenen el pin a la vista
 * (`visiblePinIds`): només el cor d'aquests es desplaça damunt de l'anell.
 */
export function personalData(markers: PersonalMarkers, pins: ReadonlySet<string> = NO_PINS) {
  return {
    viewpoints: collection(markers.viewpoints),
    favorites: collection(markers.favorites.map((item) => ({ ...item, pin: pins.has(item.id) }))),
  };
}

/**
 * Fonts pròpies i sense grups: un mirador o un favorit no desapareix dins d'un grup en allunyar el
 * mapa. Es veuen sempre (cap símbol els amaga) i van per sobre dels punts del catàleg.
 */
export function personalLayers(palette: PersonalPalette): LayerSpecification[] {
  return [
    {
      id: VIEWPOINTS_LAYER,
      type: 'symbol',
      source: VIEWPOINTS_SOURCE,
      layout: {
        'icon-image': VIEWPOINT_IMAGE,
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-pitch-alignment': 'viewport',
        'icon-rotation-alignment': 'viewport',
        'text-field': ['get', 'nom'],
        'text-font': ['FiraSans-Bold'],
        'text-size': 11,
        'text-anchor': 'left',
        'text-offset': [1.6, -1.8],
        'text-max-width': 12,
        'text-optional': true,
        'text-pitch-alignment': 'viewport',
        'text-rotation-alignment': 'viewport',
      },
      paint: {
        'text-color': palette.text,
        'text-halo-color': palette.background,
        'text-halo-width': 1.5,
      },
    },
    {
      id: FAVORITES_LAYER,
      type: 'symbol',
      source: FAVORITES_SOURCE,
      layout: {
        'icon-image': FAVORITE_IMAGE,
        'icon-offset': ['case', ['get', 'pin'], ['literal', HEART_OFFSET], ['literal', NO_OFFSET]],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-pitch-alignment': 'viewport',
        'icon-rotation-alignment': 'viewport',
      },
    },
  ];
}

/**
 * Crea o actualitza les capes dels miradors i dels favorits. Es crida després de `syncMapPoints`:
 * si aquell ha tornat a crear les capes dels punts (canvi de mode nit), aquestes tornen a dalt.
 */
export function syncPersonalMarkers(
  map: Map,
  markers: PersonalMarkers,
  palette: PersonalPalette,
  pins: ReadonlySet<string> = NO_PINS,
) {
  const data = personalData(markers, pins);
  const paletteKey = JSON.stringify(palette);
  const previousKey = paletteKeys.get(map);
  if (previousKey !== undefined && previousKey !== paletteKey) {
    for (const layer of personalLayers(palette)) {
      if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    }
    for (const id of [VIEWPOINTS_SOURCE, FAVORITES_SOURCE]) {
      if (map.getSource(id)) map.removeSource(id);
    }
    for (const id of [VIEWPOINT_IMAGE, FAVORITE_IMAGE]) {
      if (map.hasImage(id)) map.removeImage(id);
    }
  }
  const pixelRatio = Math.max(1, Math.ceil(globalThis.devicePixelRatio || 1));
  if (!map.hasImage(VIEWPOINT_IMAGE)) {
    map.addImage(
      VIEWPOINT_IMAGE,
      drawViewpointPin(palette.viewpoint, palette.background, pixelRatio),
      { pixelRatio },
    );
  }
  if (!map.hasImage(FAVORITE_IMAGE)) {
    map.addImage(
      FAVORITE_IMAGE,
      drawFavoriteHeart(palette.favorite, palette.background, pixelRatio),
      { pixelRatio },
    );
  }
  paletteKeys.set(map, paletteKey);
  for (const [id, collectionData] of [
    [VIEWPOINTS_SOURCE, data.viewpoints],
    [FAVORITES_SOURCE, data.favorites],
  ] as const) {
    const serialized = JSON.stringify(collectionData);
    const source = map.getSource(id) as GeoJSONSource | undefined;
    if (source) {
      if (sourceData.get(source) !== serialized) {
        void source.setData(collectionData);
        sourceData.set(source, serialized);
      }
      continue;
    }
    map.addSource(id, { type: 'geojson', data: collectionData });
    const created = map.getSource(id) as GeoJSONSource | undefined;
    if (created) sourceData.set(created, serialized);
  }
  for (const layer of personalLayers(palette)) {
    if (!map.getLayer(layer.id)) map.addLayer(layer);
    // Sempre a dalt de tot, també si els punts s'acaben de tornar a crear.
    else map.moveLayer(layer.id);
  }
}
