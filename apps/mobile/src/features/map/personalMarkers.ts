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
const VIEWPOINT_WIDTH = 44;
const VIEWPOINT_HEIGHT = 60;
const HEART_SIZE = 18;
/**
 * On cau el cor, damunt de l'anell del pin del catàleg (`pointMarkers.ts`: el centre de l'anell és
 * 33 px per sobre del punt i el radi és de 17): a dalt a la dreta. Només si el pin es veu: si el
 * punt no és al rànquing o encara no ha carregat, el cor va sobre el lloc.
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

/** Anell del mapa amb la icona de mirador personal de la llista. */
export function drawViewpointPin(color: string, background: string, pixelRatio = 2): ImageData {
  const { element, ctx } = canvas(VIEWPOINT_WIDTH, VIEWPOINT_HEIGHT, pixelRatio);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 39);
  ctx.lineTo(22, 55);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(22, 55, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(22, 22, 17, 0, Math.PI * 2);
  ctx.fillStyle = background;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Mateixa agulla amb + que viewpointIcon (viewBox de 24, escalat a 18).
  ctx.beginPath();
  ctx.moveTo(22, 28.75);
  ctx.bezierCurveTo(22, 28.75, 17.5, 24.775, 17.5, 21.25);
  ctx.bezierCurveTo(17.5, 15.25, 24.7, 15.25, 26.2, 19.75);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(22, 20.5, 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(26.5, 21.25);
  ctx.lineTo(26.5, 26.5);
  ctx.moveTo(23.875, 23.875);
  ctx.lineTo(29.125, 23.875);
  ctx.stroke();
  return ctx.getImageData(0, 0, element.width, element.height);
}

/** El cor ple dels favorits, adaptat a la mida del mapa. */
export function drawFavoriteHeart(color: string, pixelRatio = 2): ImageData {
  const { element, ctx } = canvas(HEART_SIZE, HEART_SIZE, pixelRatio);
  paintFavoriteHeart(ctx, color);
  return ctx.getImageData(0, 0, element.width, element.height);
}

export function paintFavoriteHeart(ctx: CanvasRenderingContext2D, color: string) {
  // La mateixa silueta que assets/images/point/heart-filled.svg, en un quadre de 18 px.
  ctx.scale(HEART_SIZE / 24, HEART_SIZE / 24);
  ctx.beginPath();
  ctx.moveTo(20.84, 4.61);
  ctx.bezierCurveTo(18.69, 2.46, 15.21, 2.46, 13.06, 4.61);
  ctx.lineTo(12, 5.67);
  ctx.lineTo(10.94, 4.61);
  ctx.bezierCurveTo(8.79, 2.46, 5.31, 2.46, 3.16, 4.61);
  ctx.bezierCurveTo(1.01, 6.76, 1.01, 10.24, 3.16, 12.39);
  ctx.lineTo(12, 21.23);
  ctx.lineTo(20.84, 12.39);
  ctx.bezierCurveTo(22.99, 10.24, 22.99, 6.76, 20.84, 4.61);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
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
export function personalData(
  markers: PersonalMarkers,
  pins: ReadonlySet<string> = NO_PINS,
  points: ReadonlySet<string> = NO_PINS,
) {
  return {
    viewpoints: collection(markers.viewpoints),
    favorites: collection(
      markers.favorites
        .filter(({ id }) => !points.has(id))
        .map((item) => ({ ...item, pin: pins.has(item.id) })),
    ),
  };
}

/**
 * Fonts pròpies sense grups, per sobre dels punts del catàleg. El favorit d'un punt agrupat
 * s'exclou de la font fins que el seu pin torna a ser visible.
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
        'text-offset': [2.2, -3.4],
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
  points: ReadonlySet<string> = NO_PINS,
) {
  const data = personalData(markers, pins, points);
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
    map.addImage(FAVORITE_IMAGE, drawFavoriteHeart(palette.favorite, pixelRatio), { pixelRatio });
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
