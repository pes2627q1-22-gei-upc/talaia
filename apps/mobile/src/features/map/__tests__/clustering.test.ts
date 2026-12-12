import type { Map as MapLibreMap, MapLayerMouseEvent } from 'maplibre-gl';

import { colors } from '@/core/theme/tokens';

import {
  bindClusterInteraction,
  CLUSTERS_LAYER,
  EMPTY_MAP_POINTS,
  POINTS_SOURCE,
  syncMapPoints,
  visiblePinIds,
} from '../pointMarkers';

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

function setup(above: string[] = []) {
  const source = {
    getClusterExpansionZoom: jest.fn().mockResolvedValue(10),
    getClusterChildren: jest
      .fn()
      .mockResolvedValue([{ properties: { id: 'punt-1' } }, { properties: { id: 'punt-2' } }]),
  };
  const canvas = { style: { cursor: '' } };
  const map = {
    getSource: jest.fn(() => source),
    getCanvas: jest.fn(() => canvas),
    getMaxZoom: jest.fn(() => 17),
    getZoom: jest.fn(() => 7),
    easeTo: jest.fn(),
    setFeatureState: jest.fn(),
    removeFeatureState: jest.fn(),
    once: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
    getLayer: jest.fn(() => ({})),
    queryRenderedFeatures: jest.fn((): unknown[] => []),
  };
  const removeLoading = jest.fn();
  const showLoading = jest.fn(() => removeLoading);
  const dispose = bindClusterInteraction(map as unknown as MapLibreMap, above, showLoading);
  disposers.push(dispose);
  const click = map.on.mock.calls.find(([event]) => event === 'click')?.[2] as (
    event: MapLayerMouseEvent,
  ) => Promise<void>;
  const invalidate = map.on.mock.calls.find(
    ([event]) => event === 'sourcedataloading',
  )?.[1] as (event: { sourceId: string }) => void;
  const event = {
    point: { x: 5, y: 5 },
    features: [
      {
        geometry: { type: 'Point', coordinates: [1.05, 41.31] },
        properties: { cluster_id: 12, point_count: 2 },
      },
    ],
  } as unknown as MapLayerMouseEvent;
  return { source, map, click, event, dispose, invalidate, showLoading, removeLoading };
}

describe('clustering', () => {
  it('amb un rànquing, la font no agrupa els punts', () => {
    const map = {
      getSource: jest.fn(),
      hasImage: jest.fn(() => true),
      addSource: jest.fn(),
      addLayer: jest.fn(),
    };
    syncMapPoints(
      map as unknown as MapLibreMap,
      EMPTY_MAP_POINTS,
      {
        background: colors.nit,
        clusterBackground: colors.crep,
        clusterBorder: colors.vora,
        text: colors.lluna,
        unknown: colors.boira,
        ras: colors.ras,
        jus: colors.jus,
        tap: colors.tap,
      },
      false,
    );
    expect(map.addSource).toHaveBeenCalledWith(POINTS_SOURCE, {
      type: 'geojson',
      data: EMPTY_MAP_POINTS,
    });
  });

  it('crea una font amb clustering local i capes diferents per a grups i punts', () => {
    const map = {
      getSource: jest.fn(),
      hasImage: jest.fn(() => true),
      addSource: jest.fn(),
      addLayer: jest.fn(),
    };
    syncMapPoints(map as unknown as MapLibreMap, EMPTY_MAP_POINTS, {
      background: colors.nit,
      clusterBackground: colors.crep,
      clusterBorder: colors.vora,
      text: colors.lluna,
      unknown: colors.boira,
      ras: colors.ras,
      jus: colors.jus,
      tap: colors.tap,
    });
    expect(map.addSource).toHaveBeenCalledWith(
      POINTS_SOURCE,
      expect.objectContaining({
        type: 'geojson',
        cluster: true,
        clusterMaxZoom: 14,
        data: EMPTY_MAP_POINTS,
      }),
    );
    expect(map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({
        id: CLUSTERS_LAYER,
        filter: ['has', 'point_count'],
      }),
    );
    expect(map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'talaia-point-markers',
        filter: ['!', ['has', 'point_count']],
      }),
    );
    expect(map.addLayer).toHaveBeenCalledWith(
      expect.objectContaining({
        id: CLUSTERS_LAYER,
        type: 'symbol',
        layout: expect.objectContaining({
          'text-field': ['to-string', ['get', 'point_count']],
          'icon-image': 'talaia-cluster-disc',
        }),
      }),
    );
  });

  it('amplia fins al zoom de divisió del grup, també si encara queden subgrups', async () => {
    const { source, map, click, event } = setup();
    await click(event);
    expect(source.getClusterExpansionZoom).toHaveBeenCalledWith(12);
    expect(map.easeTo).toHaveBeenCalledWith({ center: [1.05, 41.31], zoom: 10.5 });
    source.getClusterExpansionZoom.mockResolvedValue(12);
    await click(event);
    expect(map.easeTo).toHaveBeenLastCalledWith({ center: [1.05, 41.31], zoom: 12.5 });
  });

  it('manté l’espera si el mapa està inactiu però els punts encara no són visibles', async () => {
    const { map, click, event, showLoading, removeLoading } = setup();
    const pending = click(event);
    expect(showLoading).toHaveBeenCalledWith([1.05, 41.31]);
    await pending;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(removeLoading).not.toHaveBeenCalled();
    const idle = map.once.mock.calls.find(([name]) => name === 'idle')?.[1] as () => void;
    idle();
    expect(removeLoading).not.toHaveBeenCalled();
    const render = map.on.mock.calls.find(([name]) => name === 'render')?.[1] as () => void;
    map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'punt-1' } }]);
    render();
    expect(removeLoading).toHaveBeenCalledTimes(1);
  });

  it('retira la càrrega quan apareix un punt del grup, sense esperar tot el mapa', async () => {
    const { map, click, event, removeLoading } = setup();
    await click(event);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const render = map.on.mock.calls.find(([name]) => name === 'render')?.[1] as () => void;
    map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'altre-punt' } }]);
    render();
    expect(removeLoading).not.toHaveBeenCalled();
    map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'punt-1' } }]);
    render();
    expect(removeLoading).toHaveBeenCalledTimes(1);
    expect(map.off).toHaveBeenCalledWith('render', render);
  });

  it('troba els punts si el zoom salta un subgrup intermedi', async () => {
    const { source, map, click, event, removeLoading } = setup();
    source.getClusterChildren.mockResolvedValueOnce([{ properties: { cluster_id: 13 } }]);
    await click(event);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(source.getClusterChildren).toHaveBeenCalledWith(13);
    const render = map.on.mock.calls.find(([name]) => name === 'render')?.[1] as () => void;
    map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'punt-1' } }]);
    render();
    expect(removeLoading).toHaveBeenCalledTimes(1);
  });

  it('no espera els fills per ampliar i manté la càrrega mentre no es mostren', async () => {
    const { source, map, click, event, removeLoading } = setup();
    let resolveChildren!: (value: unknown[]) => void;
    source.getClusterChildren.mockReturnValue(
      new Promise((resolve) => {
        resolveChildren = resolve;
      }),
    );
    await click(event);
    expect(map.easeTo).toHaveBeenCalled();
    const render = map.on.mock.calls.find(([name]) => name === 'render')?.[1] as () => void;
    render();
    expect(removeLoading).not.toHaveBeenCalled();
    resolveChildren([{ properties: { id: 'punt-1' } }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(removeLoading).not.toHaveBeenCalled();
    map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'punt-1' } }]);
    render();
    expect(removeLoading).toHaveBeenCalledTimes(1);
  });

  it('un mirador o un cor damunt del grup ja té la seva acció: el toc no amplia el mapa (TG-311)', async () => {
    const above = ['talaia-viewpoint-markers', 'talaia-favorite-markers'];
    const { map, click, event } = setup(above);
    map.queryRenderedFeatures.mockReturnValueOnce([{ properties: { id: 'm1' } }]);
    await click(event);
    expect(map.queryRenderedFeatures).toHaveBeenCalledWith(event.point, { layers: above });
    expect(map.easeTo).not.toHaveBeenCalled();
    // Sense res a sobre, el grup amplia com sempre.
    await click(event);
    expect(map.easeTo).toHaveBeenCalledTimes(1);
  });

  it('continua ampliant si el grup encara es veu per sobre del seu llindar de divisió', async () => {
    const { map, click, event } = setup();
    map.getZoom.mockReturnValue(10.7);
    await click(event);
    expect(map.easeTo).toHaveBeenCalledWith({ center: [1.05, 41.31], zoom: 11.7 });
  });

  it('respecta el zoom màxim del mapa', async () => {
    const { source, map, click, event } = setup();
    source.getClusterExpansionZoom.mockResolvedValue(20);
    await click(event);
    expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 17 }));
  });

  it('no mou el mapa si el grup ha desaparegut del worker', async () => {
    const { source, map, click, event } = setup();
    source.getClusterExpansionZoom.mockRejectedValue(new Error('cluster removed'));
    await expect(click(event)).resolves.toBeUndefined();
    expect(map.easeTo).not.toHaveBeenCalled();
  });

  it('ignora respostes pendents quan es renoven els punts', async () => {
    const { map, click, event, invalidate, removeLoading } = setup();
    const pending = click(event);
    invalidate({ sourceId: POINTS_SOURCE });
    await pending;
    expect(map.easeTo).not.toHaveBeenCalled();
    expect(removeLoading).toHaveBeenCalledTimes(1);
  });

  it('retira els listeners i no anima un mapa desmuntat', async () => {
    const { map, click, event, dispose } = setup();
    const pending = click(event);
    dispose();
    await pending;
    expect(map.easeTo).not.toHaveBeenCalled();
    expect(map.off).toHaveBeenCalledWith('click', CLUSTERS_LAYER, click);
  });

  it('els pins a la vista són els punts sense grup de la font; sense font, cap (TG-311)', () => {
    const map = {
      getSource: jest.fn((): object | undefined => ({})),
      querySourceFeatures: jest.fn(() => [
        { properties: { id: 'montsec' } },
        { properties: { cluster_id: 3, point_count: 4 } },
      ]),
    };
    expect(visiblePinIds(map as unknown as MapLibreMap)).toEqual(new Set(['montsec']));
    expect(map.querySourceFeatures).toHaveBeenCalledWith(POINTS_SOURCE, {
      filter: ['!', ['has', 'point_count']],
    });
    map.getSource.mockReturnValue(undefined);
    expect(visiblePinIds(map as unknown as MapLibreMap)).toEqual(new Set());
  });
});
