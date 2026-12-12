import type {
  CondicionsPunt,
  FranjaIndex,
  IndexVisibilitat,
  PuntMapaFeature,
} from '@talaia/shared';
import type { FeatureCollection, Point } from 'geojson';
import type { GeoJSONSource, LayerSpecification, Map, MapLayerMouseEvent } from 'maplibre-gl';
import { paintFavoriteHeart } from './personalMarkers';

/** El mapa també pot representar un punt abans que el worker n'hagi calculat l'índex. */
export type MapPoints = {
  type: 'FeatureCollection';
  features: (Omit<PuntMapaFeature, 'properties'> & {
    properties: Omit<PuntMapaFeature['properties'], 'index' | 'condicions'> & {
      // `actiu` només el porta `/punts?objectiu=` (ADR-0041); el rànquing no en porta.
      index?: (IndexVisibilitat & { deDia?: boolean; actiu?: boolean }) | null;
      condicions?: CondicionsPunt | null;
    };
  })[];
};

export type MarkerPalette = {
  background: string;
  clusterBackground: string;
  clusterBorder: string;
  text: string;
  unknown: string;
  ras: string;
  jus: string;
  tap: string;
  /**
   * Mode nit: el filtre passa el mapa a vermell, i les franges no es distingirien pel color. Llavors
   * cadascuna té una forma, com a la llegenda: cel ras, ple; justet, anell; tapat, anell discontinu.
   */
  shapes?: boolean;
};

type PinShape = 'ring' | 'filled' | 'dashed';
const NIGHT_SHAPES = { ras: 'filled', jus: 'ring', tap: 'dashed', unknown: 'ring' } as const;
const PIN_BANDS = ['ras', 'jus', 'tap', 'unknown'] as const;

/**
 * Què diuen els marcadors: `conditions`, els núvols de l'hora en curs sense xifra (el mapa sense
 * fenomen, TG-319); `index`, l'índex del fenomen triat o del rànquing, amb la xifra (TG-274).
 */
export type MarkerMode = 'conditions' | 'index';

/** Els llindars de les franges de l'índex, sobre el factor de núvols (1 = cel ras, ADR-0041). */
export function cloudBand(nuvols: number): FranjaIndex {
  if (nuvols >= 0.7) return 'ras';
  if (nuvols >= 0.4) return 'jus';
  return 'tap';
}

export const EMPTY_MAP_POINTS: MapPoints = { type: 'FeatureCollection', features: [] };
export const POINTS_SOURCE = 'talaia-points';
export const CLUSTERS_LAYER = 'talaia-point-clusters';
export const CLUSTER_OPTIONS = { cluster: true, clusterRadius: 55, clusterMaxZoom: 14 };
export const MARKERS_LAYER = 'talaia-point-markers';
const NAMES_LAYER = 'talaia-point-names';
const PIN_WIDTH = 44;
const PIN_HEIGHT = 60;
const PIN_CENTER = 22;
const PIN_RADIUS = 17;
const PIN_FOOT = 55;
const INDEX_SIZE = 18;
const CLUSTER_IMAGE = 'talaia-cluster-disc';
// El pont DOM pot enviar una còpia nova del mateix GeoJSON a cada render natiu.
const sourceData = new WeakMap<GeoJSONSource, string>();
const paletteKeys = new WeakMap<Map, string>();

function drawClusterDisc(palette: MarkerPalette, pixelRatio: number): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 46 * pixelRatio;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(pixelRatio, pixelRatio);
  ctx.beginPath();
  ctx.arc(23, 23, 22, 0, Math.PI * 2);
  ctx.fillStyle = palette.clusterBackground;
  ctx.fill();
  ctx.strokeStyle = palette.clusterBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Propietats planes per al worker de MapLibre; l'índex absent no es converteix en zero. */
export function markerData(
  points: MapPoints,
  mode: MarkerMode = 'index',
  favorites: ReadonlySet<string> = new Set(),
): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: points.features.map(({ geometry, properties }) => {
      const marker = mode === 'conditions' ? cloudMarker(properties) : indexMarker(properties);
      return {
        type: 'Feature',
        id: properties.id,
        geometry,
        properties: {
          id: properties.id,
          nom: properties.nom,
          ...marker,
          ...(favorites.has(properties.id) ? { favorite: true } : {}),
        },
      };
    }),
  };
}

type Marker = { label: string; band: (typeof PIN_BANDS)[number]; rank: number };

/** La franja de núvols d'unes condicions, o `null` si no n'hi ha o el factor no és vàlid. */
export function conditionsBand(condicions?: CondicionsPunt | null): FranjaIndex | null {
  const nuvols = condicions?.nuvols;
  if (typeof nuvols !== 'number' || !Number.isFinite(nuvols) || nuvols < 0 || nuvols > 1) {
    return null;
  }
  return cloudBand(nuvols);
}

/** Sense fenomen, el color diu com està el cel; de dia també, perquè els núvols no depenen del Sol. */
function cloudMarker({ condicions }: MapPoints['features'][number]['properties']): Marker {
  const band = conditionsBand(condicions);
  if (!band || !condicions) return { label: '', band: 'unknown', rank: -1 };
  // Quan dos marcadors es trepitgen, el més ras queda al damunt.
  return { label: '', band, rank: Math.round(condicions.nuvols * 100) };
}

function indexMarker({ index }: MapPoints['features'][number]['properties']): Marker {
  // Si el fenomen no passa ara (`actiu: false`), no hi ha res a veure: gris, no vermell. El
  // rànquing no porta `actiu`, i de dia el seu 0 és per l'hora, no pel cel.
  const active = index != null && (index.actiu ?? !index.deDia);
  const hasIndex =
    active &&
    Number.isInteger(index.valor) &&
    index.valor >= 0 &&
    index.valor <= 100 &&
    ['ras', 'jus', 'tap'].includes(index.franja);
  return hasIndex
    ? { label: String(index.valor), band: index.franja, rank: index.valor }
    : { label: '—', band: 'unknown', rank: -1 };
}

/** Anell, tija i peu del mockup. Es rasteritza segons la densitat de la pantalla. */
export function drawMarkerPin(
  color: string,
  background: string,
  pixelRatio = 2,
  shape: PinShape = 'ring',
  favoriteColor?: string,
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = PIN_WIDTH * pixelRatio;
  canvas.height = PIN_HEIGHT * pixelRatio;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.scale(pixelRatio, pixelRatio);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PIN_CENTER, PIN_CENTER + PIN_RADIUS);
  ctx.lineTo(PIN_CENTER, PIN_FOOT);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(PIN_CENTER, PIN_FOOT, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PIN_CENTER, PIN_CENTER, PIN_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = shape === 'filled' ? color : background;
  ctx.fill();
  ctx.lineWidth = 2;
  if (shape === 'dashed') ctx.setLineDash([4, 3]);
  ctx.stroke();
  if (favoriteColor) {
    ctx.save();
    ctx.translate(26, 0);
    paintFavoriteHeart(ctx, favoriteColor);
    ctx.restore();
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Amb grups, els punts solts gairebé no es trepitgen i el de més índex es dibuixa al damunt. Sense
 * grups (rànquing), dos punts a tocar es tapaven: ara no es trepitgen, el de més índex guanya el lloc
 * i l'altre surt en apropar-s'hi.
 */
export function markerLayers(palette: MarkerPalette, cluster = true): LayerSpecification[] {
  return [
    {
      id: CLUSTERS_LAYER,
      type: 'symbol',
      source: POINTS_SOURCE,
      filter: ['has', 'point_count'],
      layout: {
        // Icona i text comparteixen el cicle de col·locació i desaparició del símbol.
        'icon-image': CLUSTER_IMAGE,
        'icon-size': ['step', ['get', 'point_count'], 1, 100, 28 / 22, 1000, 34 / 22],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-pitch-alignment': 'viewport',
        'icon-rotation-alignment': 'viewport',
        'text-field': ['to-string', ['get', 'point_count']],
        'text-font': ['FiraSans-Bold'],
        'text-size': 16,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        'text-pitch-alignment': 'viewport',
        'text-rotation-alignment': 'viewport',
      },
      paint: {
        'text-color': palette.text,
        'text-opacity': ['case', ['boolean', ['feature-state', 'expanding'], false], 0, 1],
        'icon-opacity': ['case', ['boolean', ['feature-state', 'expanding'], false], 0, 1],
        'text-opacity-transition': { duration: 0 },
        'icon-opacity-transition': { duration: 0 },
      },
    },
    // Els noms van per sota: MapLibre col·loca primer la capa de dalt, i amb els noms a sobre
    // amagaven els marcadors del rànquing.
    {
      id: NAMES_LAYER,
      type: 'symbol',
      source: POINTS_SOURCE,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'text-field': ['get', 'nom'],
        'text-font': ['FiraSans-Bold'],
        'text-size': 11,
        'text-anchor': 'left',
        'text-offset': [2.2, -1.3],
        'text-max-width': 12,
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
      id: MARKERS_LAYER,
      type: 'symbol',
      source: POINTS_SOURCE,
      filter: ['!', ['has', 'point_count']],
      layout: {
        'icon-image': [
          'concat',
          'talaia-pin-',
          ['get', 'band'],
          ['case', ['==', ['get', 'favorite'], true], '-favorite', ''],
        ],
        'icon-anchor': 'bottom',
        'icon-offset': [0, PIN_HEIGHT - PIN_FOOT],
        'icon-pitch-alignment': 'viewport',
        'icon-rotation-alignment': 'viewport',
        'icon-allow-overlap': cluster,
        'icon-ignore-placement': cluster,
        // Sense solapament, la clau més baixa té prioritat; amb solapament, es dibuixa a sota.
        'symbol-sort-key': cluster ? ['get', 'rank'] : ['-', 0, ['get', 'rank']],
        'text-field': ['get', 'label'],
        // Font disponible als glyphs de l'ICGC que ja fa servir el mapa.
        'text-font': ['FiraSans-Bold'],
        'text-size': INDEX_SIZE,
        'text-offset': [0, (PIN_CENTER - PIN_FOOT) / INDEX_SIZE],
        'text-pitch-alignment': 'viewport',
        'text-rotation-alignment': 'viewport',
        'text-allow-overlap': cluster,
        'text-ignore-placement': cluster,
      },
      paint: {
        'text-color': [
          'match',
          ['get', 'band'],
          'ras',
          // El pin ple porta la xifra del color del fons.
          palette.shapes ? palette.background : palette.ras,
          'jus',
          palette.jus,
          'tap',
          palette.tap,
          palette.unknown,
        ],
      },
    },
  ];
}

/**
 * Actualitza la font existent: les dades noves no recreen el mapa ni mouen la càmera. `cluster` només
 * compta en crear la font: amb un rànquing, els grups amagarien els millors punts.
 */
export function syncMapPoints(
  map: Map,
  points: MapPoints,
  palette: MarkerPalette,
  cluster = true,
  mode: MarkerMode = 'index',
  favorites: ReadonlySet<string> = new Set(),
  favoriteColor?: string,
) {
  const data = markerData(points, mode, favorites);
  const serialized = JSON.stringify(data);
  let source = map.getSource(POINTS_SOURCE) as GeoJSONSource | undefined;
  const paletteKey = JSON.stringify([palette, favoriteColor]);
  const previousKey = paletteKeys.get(map);
  if (source && previousKey !== undefined && previousKey !== paletteKey) {
    // La paleta (el mode nit) canvia les imatges i els colors dels marcadors: es tornen a crear.
    for (const layer of markerLayers(palette, cluster)) {
      if (map.getLayer(layer.id)) map.removeLayer(layer.id);
    }
    map.removeSource(POINTS_SOURCE);
    for (const id of [
      CLUSTER_IMAGE,
      ...PIN_BANDS.flatMap((band) => [`talaia-pin-${band}`, `talaia-pin-${band}-favorite`]),
    ]) {
      if (map.hasImage(id)) map.removeImage(id);
    }
    source = undefined;
  }
  if (source) {
    if (sourceData.get(source) === serialized) return;
    void source.setData(data);
    sourceData.set(source, serialized);
    return;
  }
  const pixelRatio = Math.max(1, Math.ceil(globalThis.devicePixelRatio || 1));
  if (!map.hasImage(CLUSTER_IMAGE)) {
    map.addImage(CLUSTER_IMAGE, drawClusterDisc(palette, pixelRatio), { pixelRatio });
  }
  for (const band of PIN_BANDS) {
    const id = `talaia-pin-${band}`;
    if (!map.hasImage(id)) {
      const shape = palette.shapes ? NIGHT_SHAPES[band] : 'ring';
      map.addImage(id, drawMarkerPin(palette[band], palette.background, pixelRatio, shape), {
        pixelRatio,
      });
    }
    if (favoriteColor && !map.hasImage(`${id}-favorite`)) {
      const shape = palette.shapes ? NIGHT_SHAPES[band] : 'ring';
      map.addImage(
        `${id}-favorite`,
        drawMarkerPin(palette[band], palette.background, pixelRatio, shape, favoriteColor),
        { pixelRatio },
      );
    }
  }
  paletteKeys.set(map, paletteKey);
  map.addSource(POINTS_SOURCE, { type: 'geojson', data, ...(cluster ? CLUSTER_OPTIONS : {}) });
  const createdSource = map.getSource(POINTS_SOURCE) as GeoJSONSource | undefined;
  if (createdSource) sourceData.set(createdSource, serialized);
  for (const layer of markerLayers(palette, cluster)) map.addLayer(layer);
}

/**
 * Els punts que tenen el pin dibuixat a les tessel·les d'ara: ni dins d'un grup ni fora del
 * rànquing. El cor d'un favorit només es desplaça damunt d'aquests (TG-311).
 */
export function visiblePinIds(map: Map): Set<string> {
  if (!map.getSource(POINTS_SOURCE)) return new Set();
  const features = map.querySourceFeatures(POINTS_SOURCE, {
    filter: ['!', ['has', 'point_count']],
  });
  return new Set(
    features.map(({ properties }) => properties?.id).filter((id) => typeof id === 'string'),
  );
}

/**
 * Cada toc amplia fins a la següent divisió del grup, que pot contenir altres grups. Si a sota hi ha
 * una capa de `above` (un mirador o un cor, que ja tenen la seva acció), el toc no amplia el mapa.
 */
export function bindClusterInteraction(
  map: Map,
  above: readonly string[] = [],
  showLoading: (coordinates: [number, number]) => () => void = () => () => {},
): () => void {
  let active = true;
  let request = 0;
  let waitingForMap = false;
  let removeLoading: (() => void) | undefined;
  let checkChildren: (() => void) | undefined;
  let hiddenCluster: { source: string; id: string | number } | undefined;
  let onIdle: (() => void) | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const clearLoading = () => {
    waitingForMap = false;
    if (onIdle) map.off('idle', onIdle);
    onIdle = undefined;
    if (timeout) clearTimeout(timeout);
    timeout = undefined;
    if (checkChildren) map.off('render', checkChildren);
    checkChildren = undefined;
    if (hiddenCluster && map.getSource(POINTS_SOURCE)) {
      map.removeFeatureState(hiddenCluster, 'expanding');
    }
    hiddenCluster = undefined;
    removeLoading?.();
    removeLoading = undefined;
  };
  const covered = (event: MapLayerMouseEvent) => {
    const layers = above.filter((id) => map.getLayer(id));
    return layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0;
  };
  const click = async (event: MapLayerMouseEvent) => {
    if (covered(event)) return;
    const feature = event.features?.[0];
    const clusterId = feature?.properties?.cluster_id;
    if (feature?.geometry.type !== 'Point' || typeof clusterId !== 'number') return;
    const [lon, lat] = feature.geometry.coordinates;
    if (lon === undefined || lat === undefined) return;
    const source = map.getSource(POINTS_SOURCE) as GeoJSONSource | undefined;
    if (!source) return;
    const currentRequest = ++request;
    clearLoading();
    removeLoading = showLoading([lon, lat]);
    try {
      const expansionChildren = async () => {
        let children = await source.getClusterChildren(clusterId);
        while (children.length === 1 && typeof children[0]?.properties?.cluster_id === 'number') {
          children = await source.getClusterChildren(children[0].properties.cluster_id);
        }
        return children;
      };
      let pointIds = new Set<string>();
      let clusterIds = new Set<number>();
      let childrenReady = false;
      let mapIdle = false;
      const zoomPromise = source.getClusterExpansionZoom(clusterId);
      void expansionChildren()
        .catch(() => [])
        .then((children) => {
          if (!active || currentRequest !== request) return;
          pointIds = new Set(
            children
              .map((child) => child.properties?.id)
              .filter((id): id is string => typeof id === 'string'),
          );
          clusterIds = new Set(
            children
              .map((child) => child.properties?.cluster_id)
              .filter((id): id is number => typeof id === 'number'),
          );
          childrenReady = true;
          checkChildren?.();
          if (mapIdle && pointIds.size === 0 && clusterIds.size === 0) clearLoading();
        });
      const zoom = await zoomPromise;
      if (!active || currentRequest !== request || map.getSource(POINTS_SOURCE) !== source) return;
      // No acabar just al llindar de tessel·la: amb inclinació i relleu encara es pot
      // veure el nivell anterior. Un grup visible ha de permetre continuar apropant.
      const targetZoom = Math.min(Math.max(zoom + 0.5, map.getZoom() + 1), map.getMaxZoom());
      waitingForMap = true;
      hiddenCluster = { source: POINTS_SOURCE, id: feature.id ?? clusterId };
      map.setFeatureState(hiddenCluster, { expanding: true });
      checkChildren = () => {
        const layers = [MARKERS_LAYER, CLUSTERS_LAYER].filter((id) => map.getLayer(id));
        if (!layers.length) return;
        const visible = map.queryRenderedFeatures({ layers });
        if (
          visible.some(
            ({ properties }) =>
              pointIds.has(properties?.id) || clusterIds.has(properties?.cluster_id),
          )
        ) {
          removeLoading?.();
          removeLoading = undefined;
          if (checkChildren) map.off('render', checkChildren);
          checkChildren = undefined;
          if (mapIdle) clearLoading();
        }
      };
      map.on('render', checkChildren);
      onIdle = () => {
        mapIdle = true;
        checkChildren?.();
        if (!removeLoading || (childrenReady && pointIds.size === 0 && clusterIds.size === 0)) {
          clearLoading();
        }
      };
      map.once('idle', onIdle);
      timeout = setTimeout(clearLoading, 15000);
      map.easeTo({ center: [lon, lat], zoom: targetZoom });
    } catch {
      // El worker pot haver substituït el grup mentre es renovaven els punts.
      // L'usuari pot tornar a tocar el grup actual sense interrompre el mapa.
    } finally {
      if (active && currentRequest === request && !waitingForMap) clearLoading();
    }
  };
  const enter = () => {
    map.getCanvas().style.cursor = 'pointer';
  };
  const leave = () => {
    map.getCanvas().style.cursor = '';
  };
  const invalidate = (event: { sourceId?: string }) => {
    if (event.sourceId === POINTS_SOURCE && !waitingForMap) {
      request++;
      clearLoading();
    }
  };
  map.on('click', CLUSTERS_LAYER, click);
  map.on('mouseenter', CLUSTERS_LAYER, enter);
  map.on('mouseleave', CLUSTERS_LAYER, leave);
  map.on('sourcedataloading', invalidate);
  return () => {
    active = false;
    clearLoading();
    map.off('click', CLUSTERS_LAYER, click);
    map.off('mouseenter', CLUSTERS_LAYER, enter);
    map.off('mouseleave', CLUSTERS_LAYER, leave);
    map.off('sourcedataloading', invalidate);
    leave();
  };
}
