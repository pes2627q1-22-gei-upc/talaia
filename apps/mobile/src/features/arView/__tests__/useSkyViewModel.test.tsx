import { act, renderHook } from '@testing-library/react-native';
import { useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { AppState, Linking } from 'react-native';

import i18n from '@/core/i18n';
import { ThemeProvider, type ThemeName } from '@/core/theme/theme';
import { useConstellationsQuery } from '@/features/constellations/constellationsRepository';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';

import type { TargetPosition } from '../model/targetPositions';
import { useDeviceOrientation } from '../useDeviceOrientation';
import { type SkyGoal, useSkyViewModel } from '../useSkyViewModel';
import { useTargetPositions } from '../useTargetPositions';

jest.mock('expo-camera', () => ({ useCameraPermissions: jest.fn() }));
jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('../useDeviceOrientation', () => ({ useDeviceOrientation: jest.fn() }));
jest.mock('../useTargetPositions', () => ({ useTargetPositions: jest.fn() }));
jest.mock('@/features/explore/locationRepository', () => ({
  useCurrentPlaceQuery: jest.fn(),
  askForLocation: (refetch: () => Promise<unknown>) => refetch(),
}));
jest.mock('@/features/constellations/constellationsRepository', () => ({
  useConstellationsQuery: jest.fn(),
}));

const back = jest.fn();
const replace = jest.fn();
const canGoBack = jest.fn(() => true);
const requestCamera = jest.fn();
const readCamera = jest.fn();
const PRADES = { name: 'Prades', lat: 41.3, lon: 0.98 };

const MOON: TargetPosition = {
  key: 'moon',
  kind: 'moon',
  azimuth: 95,
  altitude: 40,
  aboveHorizon: true,
};
const PERSEIDS: TargetPosition = {
  key: 'perseides-2026',
  kind: 'radiant',
  name: 'Perseides',
  azimuth: 90,
  altitude: 45,
  aboveHorizon: true,
};

function setup({
  camera = { granted: true, status: 'granted', canAskAgain: true },
  motionAvailable = true,
  lowAccuracy = false,
  positions = [MOON],
}: {
  camera?: object;
  motionAvailable?: boolean;
  lowAccuracy?: boolean;
  positions?: TargetPosition[];
} = {}) {
  jest
    .mocked(useRouter)
    .mockReturnValue({ back, replace, canGoBack } as unknown as ReturnType<typeof useRouter>);
  jest.mocked(useCameraPermissions).mockReturnValue([camera, requestCamera, readCamera] as never);
  jest.mocked(useDeviceOrientation).mockReturnValue({
    orientation: { azimuth: 90, altitude: 45, roll: 0 },
    northReference: 'true',
    lowAccuracy,
    motionAvailable,
    calibration: null,
    calibrate: jest.fn(() => true),
    resetCalibration: jest.fn(),
  });
  jest.mocked(useTargetPositions).mockReturnValue({ positions, computedAt: 0 });
  jest
    .mocked(useCurrentPlaceQuery)
    .mockReturnValue({ data: { status: 'ready', place: PRADES }, refetch: jest.fn() } as never);
  jest
    .mocked(useConstellationsQuery)
    .mockReturnValue({ data: { foscor: {}, items: [{ codi: 'Ori', name: 'Orió' }] } } as never);
}

async function render(goal?: SkyGoal, theme: ThemeName = 'normal') {
  const wrapper = ({ children }: PropsWithChildren) => (
    <ThemeProvider name={theme}>{children}</ThemeProvider>
  );
  const hook = await renderHook(() => useSkyViewModel(goal), { wrapper });
  await act(() => hook.result.current.onLayout({ width: 390, height: 844 }));
  return hook.result;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('ca');
});

describe('mode nit', () => {
  it('posa una capa fosca sobre la càmera', async () => {
    setup();
    const result = await render(undefined, 'vermell');
    expect(result.current.cameraOn).toBe(true);
    expect(result.current.dimCamera).toBe(true);
  });

  it('fora del mode nit, la càmera es veu tal com és', async () => {
    setup();
    const result = await render();
    expect(result.current.dimCamera).toBe(false);
  });
});

describe('permís de càmera', () => {
  it('si no s’ha demanat, es demana en obrir la vista i no hi ha cap avís', async () => {
    setup({ camera: { granted: false, status: 'undetermined', canAskAgain: true } });
    const result = await render();
    expect(requestCamera).toHaveBeenCalledTimes(1);
    expect(result.current.cameraOn).toBe(false);
    expect(result.current.cameraDenied).toBeUndefined();
  });

  it('denegat per sempre: fons negre, ho diu i obre la Configuració', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    setup({ camera: { granted: false, status: 'denied', canAskAgain: false } });
    const result = await render({ key: 'moon' });

    expect(requestCamera).not.toHaveBeenCalled();
    expect(result.current.cameraOn).toBe(false);
    expect(result.current.cameraDenied).toMatchObject({
      text: 'Sense la càmera, el cel es veu sobre fons negre',
      action: { label: 'Activa la càmera' },
    });
    // La resta de la vista funciona igual.
    expect(result.current.status).toMatchObject({ kind: 'found' });
    await act(() => result.current.cameraDenied?.action.onPress());
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(requestCamera).not.toHaveBeenCalled();
    openSettings.mockRestore();
  });

  it('en tornar a l’app, el torna a llegir: potser s’ha activat a la Configuració', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    setup({ camera: { granted: false, status: 'denied', canAskAgain: false } });
    await render();
    const onChange = listen.mock.calls.at(-1)?.[1] as (state: string) => void;

    await act(async () => onChange('background'));
    expect(readCamera).not.toHaveBeenCalled();
    await act(async () => onChange('active'));
    expect(readCamera).toHaveBeenCalledTimes(1);
  });

  it('denegat però encara es pot demanar (Android): l’acció el torna a demanar', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    setup({ camera: { granted: false, status: 'denied', canAskAgain: true } });
    const result = await render();

    await act(() => result.current.cameraDenied?.action.onPress());
    expect(requestCamera).toHaveBeenCalledTimes(1);
    expect(openSettings).not.toHaveBeenCalled();
    openSettings.mockRestore();
  });
});

it('sense els sensors de rotació, ho diu encara que hi hagi objectiu', async () => {
  setup({ motionAvailable: false });
  const result = await render({ key: 'moon' });
  expect(result.current.status).toEqual({
    kind: 'message',
    text: 'Aquest mòbil no té els sensors per seguir on apuntes',
  });
});

it('amb la brúixola poc precisa, demana el vuit a part i continua guiant', async () => {
  setup({ lowAccuracy: true });
  const result = await render({ key: 'moon' });
  expect(result.current.accuracyWarning).toBe(
    'La brúixola no és precisa: mou el mòbil fent un vuit',
  );
  expect(result.current.status).toEqual({ kind: 'found', text: 'Ja el tens davant' });
  expect(result.current.labels.map((label) => label.name)).toEqual(['Lluna']);
});

it('sense ubicació, en tornar a l’app la torna a demanar; amb ubicació, no', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  const refetch = jest.fn();
  setup();
  jest
    .mocked(useCurrentPlaceQuery)
    .mockReturnValue({ data: { status: 'denied', canAskAgain: false }, refetch } as never);
  await render();
  const onChange = listen.mock.calls.at(-1)?.[1] as (state: string) => void;
  await act(async () => onChange('active'));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(readCamera).toHaveBeenCalled();

  refetch.mockClear();
  jest
    .mocked(useCurrentPlaceQuery)
    .mockReturnValue({ data: { status: 'ready', place: PRADES }, refetch } as never);
  await render();
  const again = listen.mock.calls.at(-1)?.[1] as (state: string) => void;
  await act(async () => again('active'));
  expect(refetch).not.toHaveBeenCalled();
});

it('un cop calibrat, «Desfés» treu la correcció, també si la Lluna ja s’ha post', async () => {
  setup();
  const wrapper = ({ children }: PropsWithChildren) => (
    <ThemeProvider name="normal">{children}</ThemeProvider>
  );
  const hook = await renderHook(() => useSkyViewModel(), { wrapper });
  const result = hook.result;
  await act(() => result.current.onLayout({ width: 390, height: 844 }));
  await act(async () => result.current.calibration?.onPress?.());
  expect(result.current.calibration?.hint).toBe(
    'Calibrat amb Lluna. Si encara no quadra, torna-ho a fer.',
  );
  const reset = jest.mocked(useDeviceOrientation).mock.results.at(-1)?.value.resetCalibration;

  jest.mocked(useTargetPositions).mockReturnValue({
    positions: [{ ...MOON, altitude: -5, aboveHorizon: false }],
    computedAt: 1,
  });
  await act(async () => hook.rerender(undefined));
  expect(result.current.calibration?.onPress).toBeUndefined();
  await act(async () => result.current.calibration?.undo?.onPress());
  expect(reset).toHaveBeenCalledTimes(1);
  expect(result.current.calibration).toBeUndefined();
});

describe('un radiant com a objectiu', () => {
  it('el situa amb les seves coordenades i en diu el nom', async () => {
    setup({ positions: [MOON, PERSEIDS] });
    const result = await render({
      key: 'perseides-2026',
      radiant: { ra: 48, dec: 58, name: 'Perseides' },
    });

    expect(jest.mocked(useTargetPositions).mock.lastCall?.[1]).toContainEqual({
      kind: 'radiant',
      key: 'perseides-2026',
      ra: 48,
      dec: 58,
      name: 'Perseides',
    });
    expect(result.current.goal).toEqual({
      name: 'Perseides',
      hint: 'Mira cap a l’est, a uns 45° d’alçada',
    });
    expect(result.current.labels).toContainEqual(
      expect.objectContaining({ key: 'perseides-2026', name: 'Perseides', selected: true }),
    );
    expect(result.current.status).toEqual({ kind: 'found', text: 'Ja el tens davant' });
    // El radiant no es veu al cel: es calibra amb la Lluna.
    expect(result.current.calibration?.hint).toBe(
      'Si les etiquetes no quadren, centra la Lluna i toca «Calibra».',
    );
  });

  it('sense nom, «Radiant» en lloc de l’id de l’esdeveniment', async () => {
    const { name: _name, ...unnamed } = PERSEIDS;
    setup({ positions: [MOON, unnamed] });
    const result = await render({ key: 'perseides-2026', radiant: { ra: 48, dec: 58 } });

    expect(result.current.goal?.name).toBe('Radiant');
    expect(result.current.labels).toContainEqual(
      expect.objectContaining({ key: 'perseides-2026', name: 'Radiant' }),
    );
  });
});

describe('la ✕', () => {
  it('torna on era', async () => {
    setup();
    const result = await render();
    await act(() => result.current.close.onPress());
    expect(back).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  it('sense res a sota (oberta des d’un enllaç), va a l’inici', async () => {
    canGoBack.mockReturnValueOnce(false);
    setup();
    const result = await render();
    await act(() => result.current.close.onPress());
    expect(back).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith('/');
  });
});
