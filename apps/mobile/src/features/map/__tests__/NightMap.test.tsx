/** @jest-environment jsdom */
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as maplibregl from 'maplibre-gl';

import NightMap from '../NightMap';
import { syncPersonalMarkers } from '../personalMarkers';
import { bindClusterInteraction, syncMapPoints } from '../pointMarkers';

jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
// MapLibre 6 només s'exporta com a ESM (`import`): Jest no el resol, i aquí sempre és un mock.
jest.mock('maplibre-gl', () => ({ Map: jest.fn(), Marker: jest.fn() }), { virtual: true });
jest.mock('@/core/map/maplibreWorker', () => ({}));
jest.mock('../pointMarkers', () => ({
  bindClusterInteraction: jest.fn(),
  CLUSTERS_LAYER: 'talaia-point-clusters',
  MARKERS_LAYER: 'talaia-point-markers',
  syncMapPoints: jest.fn(),
}));
// Les capes dels miradors i dels favorits es proven a personalMarkers.test.ts.
jest.mock('../personalMarkers', () => ({
  EMPTY_PERSONAL_MARKERS: { viewpoints: [], favorites: [] },
  FAVORITES_LAYER: 'talaia-favorite-markers',
  VIEWPOINTS_LAYER: 'talaia-viewpoint-markers',
  syncPersonalMarkers: jest.fn(),
}));

const props: ComponentProps<typeof NightMap> = {
  mapStyle: { version: 8, sources: {}, layers: [] },
  camera: {
    center: [2, 41],
    zoom: 7,
    pitch: 50,
    minZoom: 6,
    maxZoom: 17,
    maxBounds: [0, 40, 4, 43],
  },
  chrome: { background: '#000', surface: '#111', border: '#333', text: '#aaa', link: '#fff' },
  accessibilityLabel: 'Mapa nocturn',
  attributionCloseLabel: 'Tanca',
  userLocation: null,
  userHeading: null,
  locationActive: false,
  userLocationLabel: 'La teva ubicació',
  userLocationColor: '#4B9FFF',
  points: { type: 'FeatureCollection', features: [] },
  markerPalette: {
    background: '#000',
    clusterBackground: '#111',
    clusterBorder: '#222',
    text: '#fff',
    unknown: '#aaa',
    ras: '#0f0',
    jus: '#ff0',
    tap: '#f00',
  },
  onPointPress: jest.fn(),
  personalPalette: { background: '#000', text: '#fff', viewpoint: '#fff', favorite: '#f0f' },
};

let root: Root;
let host: HTMLDivElement;
let load: () => void;
let clickMap: (event: {
  point: { x: number; y: number };
  lngLat: { lat: number; lng: number };
}) => void;
let map: {
  on: jest.Mock;
  off: jest.Mock;
  getLayer: jest.Mock;
  queryRenderedFeatures: jest.Mock;
  getCanvas: jest.Mock;
  remove: jest.Mock;
  fitBounds: jest.Mock;
  getPitch: jest.Mock;
};
let unbind: jest.Mock;
let markers: {
  element: HTMLElement;
  setLngLat: jest.Mock;
  addTo: jest.Mock;
  remove: jest.Mock;
  setRotation: jest.Mock;
  getElement(): HTMLElement;
}[];

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  unbind = jest.fn();
  jest.mocked(bindClusterInteraction).mockReturnValue(unbind);
  map = {
    on: jest.fn((event, layerOrCallback) => {
      if (event === 'load') load = layerOrCallback;
      // `map.on('click', callback)`: el toc a qualsevol lloc (amb capa, és el dels marcadors).
      if (event === 'click' && typeof layerOrCallback === 'function') clickMap = layerOrCallback;
    }),
    off: jest.fn(),
    getLayer: jest.fn(() => ({})),
    queryRenderedFeatures: jest.fn(() => []),
    getCanvas: jest.fn(() => ({ style: {} })),
    remove: jest.fn(),
    fitBounds: jest.fn(),
    getPitch: jest.fn(() => 50),
  };
  jest.mocked(maplibregl.Map).mockImplementation(() => map as unknown as maplibregl.Map);
  markers = [];
  jest.mocked(maplibregl.Marker).mockImplementation((options) => {
    const marker = {
      element: options!.element!,
      setLngLat: jest.fn().mockReturnThis(),
      addTo: jest.fn().mockReturnThis(),
      remove: jest.fn(),
      setRotation: jest.fn(),
      getElement() {
        return this.element;
      },
    };
    markers.push(marker);
    return marker as unknown as maplibregl.Marker;
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

it('espera l’estil, utilitza les últimes dades i conserva el mapa en actualitzar punts', async () => {
  await act(async () => root.render(<NightMap {...props} />));
  expect(host.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe('Mapa nocturn');
  expect(syncMapPoints).not.toHaveBeenCalled();
  const points: typeof props.points = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [2, 41] },
        properties: { id: 'test', nom: 'Lloc', municipi: '', index: null },
      },
    ],
  };
  await act(async () => root.render(<NightMap {...props} points={points} />));
  await act(async () => load());
  expect(syncMapPoints).toHaveBeenLastCalledWith(
    map,
    points,
    props.markerPalette,
    true,
    'index',
    new Set(),
    props.personalPalette.favorite,
  );
  // Canviar què diuen els marcadors (TG-319) els torna a pintar amb les mateixes dades.
  await act(async () => root.render(<NightMap {...props} points={points} markers="conditions" />));
  expect(syncMapPoints).toHaveBeenLastCalledWith(
    map,
    points,
    props.markerPalette,
    true,
    'conditions',
    new Set(),
    props.personalPalette.favorite,
  );
  const pointClick = map.on.mock.calls.find(
    ([event, layer]) => event === 'click' && layer === 'talaia-point-markers',
  )?.[2];
  pointClick?.({ features: [{ properties: { id: 'test' } }] });
  expect(props.onPointPress).toHaveBeenCalledWith('test');
  await act(async () => root.render(<NightMap {...props} />));
  expect(syncMapPoints).toHaveBeenLastCalledWith(
    map,
    props.points,
    props.markerPalette,
    true,
    'index',
    new Set(),
    props.personalPalette.favorite,
  );
  expect(maplibregl.Map).toHaveBeenCalledTimes(1);
  expect(maplibregl.Marker).not.toHaveBeenCalled();
  await act(async () => root.unmount());
  expect(unbind).toHaveBeenCalledTimes(1);
  expect(map.remove).toHaveBeenCalledTimes(1);
});

it('mostra ubicació i direcció, amaga la fletxa inactiva i retira els marcadors sense ubicació', async () => {
  const located = {
    ...props,
    userLocation: { lat: 41, lon: 2 },
    userHeading: 45,
    locationActive: true,
  };
  await act(async () => root.render(<NightMap {...located} />));
  const [dot, arrow] = markers;
  expect(dot!.setLngLat).toHaveBeenCalledWith([2, 41]);
  expect(dot!.addTo).toHaveBeenCalledWith(map);
  expect(dot!.element.getAttribute('aria-label')).toBe(props.userLocationLabel);
  expect(dot!.element.querySelector('.talaia-location-pulse')).not.toBeNull();
  expect(arrow!.setRotation).toHaveBeenLastCalledWith(45);
  expect(arrow!.element.style.visibility).toBe('visible');
  await act(async () => root.render(<NightMap {...located} locationActive={false} />));
  expect(arrow!.element.style.visibility).toBe('hidden');
  await act(async () => root.render(<NightMap {...located} userHeading={null} />));
  expect(arrow!.element.style.visibility).toBe('hidden');
  await act(async () => root.render(<NightMap {...located} userHeading={90} />));
  expect(arrow!.setRotation).toHaveBeenLastCalledWith(90);
  expect(markers).toHaveLength(2);
  await act(async () => root.render(<NightMap {...located} userLocation={{ lat: 42, lon: 3 }} />));
  expect(markers).toHaveLength(2);
  expect(dot!.setLngLat).toHaveBeenLastCalledWith([3, 42]);
  expect(arrow!.setLngLat).toHaveBeenLastCalledWith([3, 42]);
  expect(dot!.remove).not.toHaveBeenCalled();
  expect(arrow!.remove).not.toHaveBeenCalled();
  await act(async () => root.render(<NightMap {...props} />));
  expect(dot!.remove).toHaveBeenCalledTimes(1);
  expect(arrow!.remove).toHaveBeenCalledTimes(1);
});

it.each([
  { lat: NaN, lon: 2 },
  { lat: 41, lon: Infinity },
])('no crea marcadors amb coordenades invàlides (%s)', async (userLocation) => {
  await act(async () => root.render(<NightMap {...props} userLocation={userLocation} />));
  expect(maplibregl.Marker).not.toHaveBeenCalled();
});

it('amb un rànquing, no agrupa els punts i enquadra la càmera un sol cop per zona', async () => {
  const fit = {
    bounds: [
      [2.8, 41.9],
      [3.3, 42.4],
    ] as [[number, number], [number, number]],
    padding: { top: 209, bottom: 380, left: 32, right: 32 },
  };
  await act(async () => root.render(<NightMap {...props} cluster={false} fit={fit} />));
  // Fins que l'estil no ha carregat, la càmera no es mou.
  expect(map.fitBounds).not.toHaveBeenCalled();
  await act(async () => load());
  expect(syncMapPoints).toHaveBeenLastCalledWith(
    map,
    props.points,
    props.markerPalette,
    false,
    'index',
    new Set(),
    props.personalPalette.favorite,
  );
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  expect(map.fitBounds).toHaveBeenCalledWith(
    fit.bounds,
    // Un rànquing es mira des de dalt: amb inclinació, l'enquadrament de MapLibre no és exacte.
    expect.objectContaining({ padding: fit.padding, pitch: 0 }),
  );

  // El pont torna a enviar les props a cada render: la mateixa zona no torna a moure la càmera.
  await act(async () => root.render(<NightMap {...props} cluster={false} fit={{ ...fit }} />));
  expect(map.fitBounds).toHaveBeenCalledTimes(1);

  const other = {
    ...fit,
    bounds: [
      [1, 41],
      [2, 42],
    ] as typeof fit.bounds,
  };
  await act(async () => root.render(<NightMap {...props} cluster={false} fit={other} />));
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
  await act(async () => root.unmount());
});

it('un toc al terreny diu on ha caigut; sobre un marcador, o sense acció, no', async () => {
  const onMapPress = jest.fn(async () => {});
  await act(async () => root.render(<NightMap {...props} onMapPress={onMapPress} />));
  const tap = { point: { x: 10, y: 20 }, lngLat: { lat: 41.5, lng: 1.9 } };
  clickMap(tap);
  expect(map.queryRenderedFeatures).toHaveBeenCalledWith(tap.point, {
    layers: [
      'talaia-point-markers',
      'talaia-point-clusters',
      'talaia-viewpoint-markers',
      'talaia-favorite-markers',
    ],
  });
  expect(onMapPress).toHaveBeenCalledWith(41.5, 1.9);
  map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'montsec' } }]);
  clickMap(tap);
  expect(onMapPress).toHaveBeenCalledTimes(1);
  await act(async () => root.render(<NightMap {...props} />));
  clickMap(tap);
  expect(onMapPress).toHaveBeenCalledTimes(1);
});

it('marca el punt de sortida triat i el treu quan ja no n’hi ha', async () => {
  const origin = { lat: 41.5, lon: 1.9, label: 'Punt de sortida', color: '#FFB547' };
  await act(async () => root.render(<NightMap {...props} origin={origin} />));
  const [marker] = markers;
  expect(marker!.setLngLat).toHaveBeenCalledWith([1.9, 41.5]);
  expect(marker!.addTo).toHaveBeenCalledWith(map);
  expect(marker!.element.getAttribute('aria-label')).toBe('Punt de sortida');
  // L'entrada s'anima en un fill: MapLibre mou el marcador amb el seu propi `transform`.
  expect(marker!.element.querySelector('.talaia-origin')).not.toBeNull();
  await act(async () => root.render(<NightMap {...props} origin={null} />));
  expect(marker!.remove).toHaveBeenCalledTimes(1);
});

it('manté el marcador de sortida quan les dades personals no canvien', async () => {
  const origin = { lat: 41.5, lon: 1.9, label: 'Sortida', color: '#fff' };
  for (let i = 0; i < 3; i++) {
    await act(async () =>
      root.render(
        <NightMap {...props} origin={origin} personal={{ viewpoints: [], favorites: [] }} />,
      ),
    );
  }
  expect(markers).toHaveLength(1);
  expect(markers[0]!.remove).not.toHaveBeenCalled();
});

it('no posa un marcador de lloc damunt d’un mirador personal', async () => {
  const origin = {
    lat: 42,
    lon: 1.3,
    label: 'La Collada',
    color: '#FFB547',
    kind: 'spot' as const,
  };
  const personal = {
    viewpoints: [{ id: 'm1', nom: 'La Collada', lat: 42, lon: 1.3 }],
    favorites: [],
  };
  await act(async () => root.render(<NightMap {...props} origin={origin} personal={personal} />));
  expect(markers).toHaveLength(0);
  await act(async () => root.render(<NightMap {...props} origin={origin} />));
  expect(markers).toHaveLength(1);
});

it('en mode nit, només passa a grisos el canvas i hi posa la capa vermella a sobre', async () => {
  const canvasRule = '.maplibregl-canvas { filter: grayscale(1); }';
  await act(async () => root.render(<NightMap {...props} />));
  expect(host.querySelector('style')?.textContent).not.toContain(canvasRule);
  expect(host.querySelector('[aria-hidden]')).toBeNull();

  await act(async () => root.render(<NightMap {...props} night />));
  // Els marcadors HTML, l'atribució i els controls ja van amb la paleta vermella: el gris els
  // apagaria. El filtre només és per al canvas, i cap contenidor no en porta.
  expect(host.querySelector('style')?.textContent).toContain(canvasRule);
  const region = host.querySelector<HTMLDivElement>('[role="region"]');
  expect(region?.style.filter).toBe('');
  const tint = host.querySelector<HTMLDivElement>('[aria-hidden]');
  expect(tint?.style.mixBlendMode).toBe('multiply');
  expect(tint?.style.pointerEvents).toBe('none');
});

/** El gestor de `map.on('click', capa, …)` d'una capa. */
const layerClick = (layer: string) =>
  map.on.mock.calls.find(([event, id]) => event === 'click' && id === layer)?.[2] as (event: {
    point: { x: number; y: number };
    features: { properties: { id: string } }[];
  }) => void;

it('miradors i favorits (TG-311): es dibuixen després dels punts i es tornen a posar a dalt', async () => {
  const personal = {
    viewpoints: [{ id: 'm1', nom: 'La Collada', lat: 42, lon: 1.3 }],
    favorites: [{ id: 'montsec', lat: 42.05, lon: 0.75 }],
  };
  await act(async () => root.render(<NightMap {...props} personal={personal} />));
  expect(syncPersonalMarkers).not.toHaveBeenCalled();
  await act(async () => load());
  expect(syncPersonalMarkers).toHaveBeenLastCalledWith(
    map,
    personal,
    props.personalPalette,
    new Set(),
  );
  // Els punts nous poden tornar a crear les seves capes: les personals hi tornen a sobre.
  jest.mocked(syncPersonalMarkers).mockClear();
  await act(async () =>
    root.render(<NightMap {...props} personal={personal} points={{ ...props.points }} />),
  );
  expect(jest.mocked(syncMapPoints).mock.invocationCallOrder.at(-1)!).toBeLessThan(
    jest.mocked(syncPersonalMarkers).mock.invocationCallOrder.at(-1)!,
  );
  const changed = { ...personal, favorites: [] };
  await act(async () => root.render(<NightMap {...props} personal={changed} />));
  expect(syncPersonalMarkers).toHaveBeenLastCalledWith(
    map,
    changed,
    props.personalPalette,
    new Set(),
  );
});

it('actualitza el marcador en afegir un favorit sense moure el mapa', async () => {
  await act(async () => root.render(<NightMap {...props} />));
  await act(async () => load());
  const personal = { viewpoints: [], favorites: [{ id: 'montsec', lat: 42.05, lon: 0.75 }] };
  await act(async () => root.render(<NightMap {...props} personal={personal} />));
  expect(syncMapPoints).toHaveBeenLastCalledWith(
    map,
    props.points,
    props.markerPalette,
    true,
    'index',
    new Set(['montsec']),
    props.personalPalette.favorite,
  );
});

it('un mirador o un cor damunt d’un grup no amplia el mapa: ho diu a bindClusterInteraction', async () => {
  await act(async () => root.render(<NightMap {...props} />));
  expect(bindClusterInteraction).toHaveBeenCalledWith(
    map,
    ['talaia-viewpoint-markers', 'talaia-favorite-markers'],
    expect.any(Function),
  );
});

it('mostra un indicador animat al clúster mentre espera', async () => {
  await act(async () => root.render(<NightMap {...props} />));
  const showLoading = jest.mocked(bindClusterInteraction).mock.calls[0]?.[2];
  expect(showLoading).toBeDefined();
  const remove = showLoading!([1.05, 41.31]);
  const marker = markers.at(-1)!;
  expect(marker.element.className).toBe('talaia-cluster-loading');
  expect(marker.element.querySelector('.talaia-cluster-spinner')).not.toBeNull();
  expect(marker.setLngLat).toHaveBeenCalledWith([1.05, 41.31]);
  remove();
  expect(marker.remove).toHaveBeenCalled();
});

it('en un rànquing (sense acció per als miradors), un mirador damunt d’un pin no el tapa', async () => {
  const onPointPress = jest.fn(async () => {});
  await act(async () => root.render(<NightMap {...props} onPointPress={onPointPress} />));
  const point = { x: 5, y: 5 };
  map.queryRenderedFeatures.mockImplementation((_p, { layers }: { layers: string[] }) =>
    layers.includes('talaia-viewpoint-markers') ? [{}] : [],
  );
  layerClick('talaia-viewpoint-markers')({ point, features: [{ properties: { id: 'm1' } }] });
  layerClick('talaia-point-markers')({ point, features: [{ properties: { id: 'montsec' } }] });
  expect(onPointPress).toHaveBeenCalledTimes(1);
  expect(onPointPress).toHaveBeenCalledWith('montsec');
  // El cor d'un favorit sol, també: el toc passa al punt.
  layerClick('talaia-favorite-markers')({ point, features: [{ properties: { id: 'montsec' } }] });
  expect(onPointPress).toHaveBeenCalledTimes(2);
});

it('tocar un mirador obre el seu full; un cor fa el mateix que el punt, un sol cop', async () => {
  const onViewpointPress = jest.fn(async () => {});
  const onPointPress = jest.fn(async () => {});
  await act(async () =>
    root.render(
      <NightMap {...props} onPointPress={onPointPress} onViewpointPress={onViewpointPress} />,
    ),
  );
  const point = { x: 5, y: 5 };
  layerClick('talaia-viewpoint-markers')({ point, features: [{ properties: { id: 'm1' } }] });
  expect(onViewpointPress).toHaveBeenCalledWith('m1');

  // Sol, sense el pin a sota (és dins d'un grup): obre el punt.
  layerClick('talaia-favorite-markers')({ point, features: [{ properties: { id: 'montsec' } }] });
  expect(onPointPress).toHaveBeenCalledTimes(1);
  expect(onPointPress).toHaveBeenCalledWith('montsec');

  // Damunt del pin: el pin ja l'obre, i el cor no ho repeteix.
  map.queryRenderedFeatures.mockImplementation((_p, { layers }: { layers: string[] }) =>
    layers.includes('talaia-point-markers') ? [{}] : [],
  );
  layerClick('talaia-favorite-markers')({ point, features: [{ properties: { id: 'montsec' } }] });
  expect(onPointPress).toHaveBeenCalledTimes(1);

  // Un mirador damunt d'un pin: mana el mirador.
  map.queryRenderedFeatures.mockImplementation((_p, { layers }: { layers: string[] }) =>
    layers.includes('talaia-viewpoint-markers') ? [{}] : [],
  );
  layerClick('talaia-point-markers')({ point, features: [{ properties: { id: 'montsec' } }] });
  expect(onPointPress).toHaveBeenCalledTimes(1);
});
