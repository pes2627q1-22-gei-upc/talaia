/** @jest-environment jsdom */
import type { Map } from 'maplibre-gl';

import { colors } from '@/core/theme/tokens';

import {
  FAVORITES_LAYER,
  FAVORITES_SOURCE,
  personalData,
  personalLayers,
  syncPersonalMarkers,
  VIEWPOINTS_LAYER,
  VIEWPOINTS_SOURCE,
} from '../personalMarkers';

const palette = {
  background: colors.nit,
  text: colors.lluna,
  viewpoint: colors.lluna,
  favorite: colors.far,
};

const markers = {
  viewpoints: [{ id: 'm1', nom: 'La Collada', lat: 42.01, lon: 1.31 }],
  favorites: [{ id: 'montsec', lat: 42.05, lon: 0.75 }],
};

function fakeContext() {
  const fills: string[] = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    scale: jest.fn(),
    beginPath: jest.fn(),
    closePath: jest.fn(),
    arc: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    bezierCurveTo: jest.fn(),
    fill() {
      fills.push(this.fillStyle);
    },
    stroke: jest.fn(),
    getImageData: jest.fn((_x: number, _y: number, width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    })),
  };
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation((() => context) as unknown as HTMLCanvasElement['getContext']);
  return fills;
}

function fakeMap() {
  const sources: Record<string, { setData: jest.Mock }> = {};
  const layers = new Set<string>();
  const images = new Set<string>();
  const map = {
    getSource: jest.fn((id: string) => sources[id]),
    addSource: jest.fn((id: string) => {
      sources[id] = { setData: jest.fn() };
    }),
    removeSource: jest.fn((id: string) => delete sources[id]),
    getLayer: jest.fn((id: string) => (layers.has(id) ? {} : undefined)),
    addLayer: jest.fn((layer: { id: string }) => layers.add(layer.id)),
    removeLayer: jest.fn((id: string) => layers.delete(id)),
    moveLayer: jest.fn(),
    hasImage: jest.fn((id: string) => images.has(id)),
    addImage: jest.fn((id: string) => images.add(id)),
    removeImage: jest.fn((id: string) => images.delete(id)),
  };
  return { map, sources };
}

afterEach(() => jest.restoreAllMocks());

describe('capes dels miradors i dels favorits (TG-311)', () => {
  it('dona un GeoJSON pla amb l’id (i el nom del mirador) i descarta coordenades invàlides', () => {
    const data = personalData({
      viewpoints: [...markers.viewpoints, { id: 'x', nom: 'X', lat: NaN, lon: 1 }],
      favorites: markers.favorites,
    });
    expect(data.viewpoints.features).toEqual([
      {
        type: 'Feature',
        id: 'm1',
        geometry: { type: 'Point', coordinates: [1.31, 42.01] },
        properties: { id: 'm1', nom: 'La Collada' },
      },
    ]);
    expect(data.favorites.features[0]?.properties).toEqual({ id: 'montsec', pin: false });
  });

  it('el cor només es desplaça damunt de l’anell si el pin del punt es veu', () => {
    // Dins d'un grup, fora del rànquing o sense punts carregats: el cor va sobre el lloc.
    expect(personalData(markers).favorites.features[0]?.properties).toMatchObject({ pin: false });
    expect(
      personalData(markers, new Set(['montsec'])).favorites.features[0]?.properties,
    ).toMatchObject({ pin: true });
    const heart = personalLayers(palette).find(({ id }) => id === FAVORITES_LAYER);
    expect(heart).toMatchObject({
      layout: {
        'icon-offset': ['case', ['get', 'pin'], ['literal', [14, -48]], ['literal', [0, 0]]],
      },
    });
  });

  it('amaga el favorit agrupat i el torna a mostrar quan apareix el pin', () => {
    const points = new Set(['montsec']);
    expect(personalData(markers, new Set(), points).favorites.features).toEqual([]);
    expect(personalData(markers, points, points).favorites.features).toEqual([]);
    expect(personalData(markers, new Set(), new Set()).favorites.features).toHaveLength(1);
  });

  it('quan canvien els pins a la vista, el cor es mou', () => {
    fakeContext();
    const { map, sources } = fakeMap();
    syncPersonalMarkers(map as unknown as Map, markers, palette);
    syncPersonalMarkers(map as unknown as Map, markers, palette, new Set(['montsec']));
    expect(sources[FAVORITES_SOURCE]!.setData).toHaveBeenCalledWith(
      expect.objectContaining({
        features: [expect.objectContaining({ properties: { id: 'montsec', pin: true } })],
      }),
    );
  });

  it('les capes no es poden amagar: es veuen encara que es trepitgin', () => {
    for (const layer of personalLayers(palette)) {
      expect(layer).toMatchObject({
        layout: { 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      });
    }
  });

  it('crea dues fonts sense grups, les imatges i les capes al damunt; després només les actualitza', () => {
    const fills = fakeContext();
    const { map, sources } = fakeMap();
    syncPersonalMarkers(map as unknown as Map, markers, palette);

    // Cap font agrupa: un mirador o un favorit no desapareix en allunyar el mapa.
    expect(map.addSource).toHaveBeenCalledWith(VIEWPOINTS_SOURCE, {
      type: 'geojson',
      data: expect.objectContaining({ type: 'FeatureCollection' }),
    });
    expect(map.addSource).toHaveBeenCalledWith(FAVORITES_SOURCE, {
      type: 'geojson',
      data: expect.objectContaining({ type: 'FeatureCollection' }),
    });
    for (const [, options] of map.addSource.mock.calls as unknown as [string, object][]) {
      expect(options).not.toHaveProperty('cluster');
    }
    expect(map.addLayer.mock.calls.map(([layer]) => layer.id)).toEqual([
      VIEWPOINTS_LAYER,
      FAVORITES_LAYER,
    ]);
    expect(map.addImage).toHaveBeenCalledTimes(2);
    // Els colors surten de la paleta (tokens).
    expect(fills).toEqual(expect.arrayContaining([palette.viewpoint, palette.favorite]));

    // Les mateixes dades no tornen a enviar res; les capes es tornen a posar a dalt.
    syncPersonalMarkers(map as unknown as Map, markers, palette);
    expect(sources[VIEWPOINTS_SOURCE]!.setData).not.toHaveBeenCalled();
    expect(map.addLayer).toHaveBeenCalledTimes(2);
    expect(map.moveLayer.mock.calls.map(([id]) => id)).toEqual([VIEWPOINTS_LAYER, FAVORITES_LAYER]);

    const next = { ...markers, favorites: [] };
    syncPersonalMarkers(map as unknown as Map, next, palette);
    expect(sources[FAVORITES_SOURCE]!.setData).toHaveBeenCalledWith({
      type: 'FeatureCollection',
      features: [],
    });
    expect(sources[VIEWPOINTS_SOURCE]!.setData).not.toHaveBeenCalled();
  });

  it('en canviar la paleta (mode nit), torna a dibuixar les icones', () => {
    fakeContext();
    const { map } = fakeMap();
    syncPersonalMarkers(map as unknown as Map, markers, palette);
    syncPersonalMarkers(map as unknown as Map, markers, { ...palette, favorite: colors.lluna });
    expect(map.removeImage).toHaveBeenCalledTimes(2);
    expect(map.removeSource).toHaveBeenCalledTimes(2);
    expect(map.addImage).toHaveBeenCalledTimes(4);
    expect(map.addLayer).toHaveBeenCalledTimes(4);
  });
});
