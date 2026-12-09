import { fireEvent, render, screen } from '@testing-library/react-native';
import { useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { useConstellationsQuery } from '@/features/constellations/constellationsRepository';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';

import type { TargetPosition } from '../model/targetPositions';
import { SkyScreen } from '../SkyScreen';
import { useDeviceOrientation } from '../useDeviceOrientation';
import { useTargetPositions } from '../useTargetPositions';

jest.mock('expo-camera', () => ({
  CameraView: () => {
    const { View } = jest.requireActual('react-native');
    return <View testID="sky-camera" />;
  },
  useCameraPermissions: jest.fn(),
}));
jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('../useDeviceOrientation', () => ({ useDeviceOrientation: jest.fn() }));
jest.mock('../useTargetPositions', () => ({ useTargetPositions: jest.fn() }));
jest.mock('@/features/explore/locationRepository', () => ({ useCurrentPlaceQuery: jest.fn() }));
jest.mock('@/features/constellations/constellationsRepository', () => ({
  useConstellationsQuery: jest.fn(),
}));

const back = jest.fn();
const replace = jest.fn();
const canGoBack = jest.fn(() => true);
jest
  .mocked(useRouter)
  .mockReturnValue({ back, replace, canGoBack } as unknown as ReturnType<typeof useRouter>);
const requestCamera = jest.fn();
const calibrate = jest.fn(() => true);
const refetchPlace = jest.fn();

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

const JUPITER: TargetPosition = {
  key: 'jupiter',
  kind: 'planet',
  azimuth: 90,
  altitude: 45,
  aboveHorizon: true,
};
const MOON: TargetPosition = {
  key: 'moon',
  kind: 'moon',
  azimuth: 95,
  altitude: 40,
  aboveHorizon: true,
};
const ORION: TargetPosition = {
  key: 'Ori',
  kind: 'constellation',
  name: 'Orion',
  azimuth: 85,
  altitude: 48,
  aboveHorizon: true,
};

function setup({
  pointing = { azimuth: 90, altitude: 45, roll: 0 },
  positions = [JUPITER, MOON, ORION],
  camera = { granted: true, status: 'granted', canAskAgain: true },
  place = { status: 'ready', place: { name: 'Prades', lat: 41.3, lon: 0.98 } } as object,
}: {
  pointing?: { azimuth: number; altitude: number; roll: number } | null;
  positions?: TargetPosition[];
  camera?: object;
  place?: object;
} = {}) {
  jest.mocked(useCameraPermissions).mockReturnValue([camera, requestCamera, jest.fn()] as never);
  jest.mocked(useDeviceOrientation).mockReturnValue({
    orientation: pointing,
    northReference: 'true',
    lowAccuracy: false,
    motionAvailable: true,
    calibration: null,
    calibrate,
    resetCalibration: jest.fn(),
  });
  jest.mocked(useTargetPositions).mockReturnValue({ positions, computedAt: 0 });
  jest
    .mocked(useCurrentPlaceQuery)
    .mockReturnValue({ data: place, refetch: refetchPlace } as never);
  jest
    .mocked(useConstellationsQuery)
    .mockReturnValue({ data: { foscor: {}, items: [{ codi: 'Ori', name: 'Orió' }] } } as never);
}

async function show(goal?: Parameters<typeof SkyScreen>[0]['goal']) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <SkyScreen goal={goal} />
    </SafeAreaProvider>,
  );
  await fireEvent(screen.getByTestId('sky-root'), 'layout', {
    nativeEvent: { layout: { width: 390, height: 844 } },
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('ca');
});

it('amb l’objectiu davant: on és, «Ja el tens davant» i les etiquetes sobre la càmera', async () => {
  setup();
  await show({ key: 'jupiter' });

  expect(screen.getByTestId('sky-camera')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Júpiter' })).toBeOnTheScreen();
  expect(screen.getByText('Mira cap a l’est, a uns 45° d’alçada')).toBeOnTheScreen();
  expect(screen.getByText('Ja el tens davant')).toBeOnTheScreen();
  expect(screen.getByLabelText('Lluna')).toBeOnTheScreen();
  // El nom de la constel·lació, en l'idioma de l'app.
  expect(screen.getByLabelText('Orió')).toBeOnTheScreen();
  expect(screen.queryByTestId('sky-arrow')).toBeNull();
});

it('amb l’objectiu darrere, la fletxa i cap on girar-se', async () => {
  // Mirant al nord, Júpiter (a l'est) queda a la dreta.
  setup({ pointing: { azimuth: 0, altitude: 45, roll: 0 } });
  await show({ key: 'jupiter' });

  expect(screen.getByTestId('sky-arrow')).toBeOnTheScreen();
  expect(screen.getByText('Gira’t cap a la dreta')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Júpiter')).toBeNull();
});

it('un objectiu sota l’horitzó ho diu', async () => {
  setup({ positions: [{ ...JUPITER, altitude: -20, aboveHorizon: false }, MOON] });
  await show({ key: 'jupiter' });
  expect(screen.getByText('Ara és sota l’horitzó')).toBeOnTheScreen();
  expect(screen.getByText('Júpiter ara és sota l’horitzó')).toBeOnTheScreen();
});

it('sense la Lluna, «Calibra» fa servir el planeta objectiu i diu amb què s’ha calibrat', async () => {
  setup({ positions: [JUPITER, { ...MOON, altitude: -10, aboveHorizon: false }, ORION] });
  await show({ key: 'jupiter' });

  // La pista demana centrar el mateix objecte que farà servir el calibratge.
  expect(
    screen.getByText('Si les etiquetes no quadren, centra Júpiter i toca «Calibra».'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Calibra' }));

  expect(calibrate).toHaveBeenCalledWith(JUPITER);
  expect(
    screen.getByText('Calibrat amb Júpiter. Si encara no quadra, torna-ho a fer.'),
  ).toBeOnTheScreen();
});

it('amb la Lluna sobre l’horitzó, «Calibra» la fa servir encara que l’objectiu es vegi', async () => {
  setup();
  await show({ key: 'jupiter' });

  expect(
    screen.getByText('Si les etiquetes no quadren, centra la Lluna i toca «Calibra».'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Calibra' }));
  expect(calibrate).toHaveBeenCalledWith(MOON);
});

it('amb una constel·lació i sense la Lluna, «Calibra» està desactivat: el centre no es veu', async () => {
  setup({ positions: [JUPITER, { ...MOON, altitude: -10, aboveHorizon: false }, ORION] });
  await show({ key: ORION.key });

  expect(
    screen.getByText('Per calibrar, cal que la Lluna sigui sobre l’horitzó.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Calibra' })).toBeDisabled();
});

it('amb el planeta i la Lluna sota l’horitzó, la pista anomena tots dos', async () => {
  setup({
    positions: [
      { ...JUPITER, altitude: -20, aboveHorizon: false },
      { ...MOON, altitude: -10, aboveHorizon: false },
    ],
  });
  await show({ key: 'jupiter' });

  expect(
    screen.getByText('Per calibrar, cal que la Lluna o Júpiter siguin sobre l’horitzó.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Calibra' })).toBeDisabled();
});

it('sense objectiu, «Calibra» fa servir la Lluna', async () => {
  setup();
  await show();
  expect(screen.getByRole('header', { name: 'Apunta al cel' })).toBeOnTheScreen();
  expect(
    screen.getByText('Si les etiquetes no quadren, centra la Lluna i toca «Calibra».'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Calibra' }));
  expect(calibrate).toHaveBeenCalledWith(MOON);
});

it('amb l’objectiu sota l’horitzó, la pista demana la Lluna, que és la que es fa servir', async () => {
  setup({ positions: [{ ...JUPITER, altitude: -20, aboveHorizon: false }, MOON] });
  await show({ key: 'jupiter' });

  expect(
    screen.getByText('Si les etiquetes no quadren, centra la Lluna i toca «Calibra».'),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Calibra' }));
  expect(calibrate).toHaveBeenCalledWith(MOON);
});

it('sense res sobre l’horitzó, «Calibra» està desactivat i diu per què', async () => {
  setup({ positions: [{ ...MOON, altitude: -10, aboveHorizon: false }] });
  await show();

  expect(
    screen.getByText('Per calibrar, cal que la Lluna sigui sobre l’horitzó.'),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Calibra' })).toBeDisabled();
});

it('sense permís de càmera, el mateix cel sobre fons negre; si no s’ha demanat, es demana', async () => {
  setup({ camera: { granted: false, status: 'undetermined', canAskAgain: true } });
  await show({ key: 'jupiter' });

  expect(screen.queryByTestId('sky-camera')).toBeNull();
  expect(requestCamera).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Ja el tens davant')).toBeOnTheScreen();
});

it('sense ubicació ho diu i la torna a demanar', async () => {
  setup({ place: { status: 'denied', canAskAgain: true }, positions: [] });
  await show({ key: 'jupiter' });

  expect(screen.getByText('Sense la teva ubicació no podem situar el cel')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Activa la ubicació' }));
  expect(refetchPlace).toHaveBeenCalledTimes(1);
});

it('amb permís però sense posició (la ubicació desactivada), ho diu i deixa tornar-ho a provar', async () => {
  setup({ place: undefined as never, positions: [] });
  jest
    .mocked(useCurrentPlaceQuery)
    .mockReturnValue({ data: undefined, isError: true, refetch: refetchPlace } as never);
  await show({ key: 'jupiter' });

  expect(
    screen.getByText('No hem pogut saber on ets. Comprova que la ubicació estigui activada.'),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Apunta el mòbil al cel')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(refetchPlace).toHaveBeenCalledTimes(1);
});

it('sense permís de càmera per sempre, diu per què el fons és negre i obre la Configuració', async () => {
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  setup({ camera: { granted: false, status: 'denied', canAskAgain: false } });
  await show({ key: 'jupiter' });

  expect(screen.queryByTestId('sky-camera')).toBeNull();
  expect(requestCamera).not.toHaveBeenCalled();
  expect(screen.getByText('Sense la càmera, el cel es veu sobre fons negre')).toBeOnTheScreen();
  // L'estat de l'objectiu no canvia: el cel funciona igual sense càmera.
  expect(screen.getByText('Ja el tens davant')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Activa la càmera' }));
  expect(openSettings).toHaveBeenCalledTimes(1);
  openSettings.mockRestore();
});

it('amb permís de càmera, no hi ha cap avís de la càmera', async () => {
  setup();
  await show({ key: 'jupiter' });
  expect(screen.queryByText('Sense la càmera, el cel es veu sobre fons negre')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Activa la càmera' })).toBeNull();
});

it('un radiant sense nom surt com a «Radiant», no amb l’id de l’esdeveniment', async () => {
  const radiant: TargetPosition = {
    key: 'geminides-2026',
    kind: 'radiant',
    azimuth: 90,
    altitude: 45,
    aboveHorizon: true,
  };
  setup({ positions: [radiant, MOON] });
  await show({ key: 'geminides-2026', radiant: { ra: 112, dec: 33 } });

  expect(screen.getByRole('header', { name: 'Radiant' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Radiant')).toBeOnTheScreen();
  expect(screen.queryByText('geminides-2026')).toBeNull();
});

it('la ✕ torna on era', async () => {
  setup();
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
  expect(back).toHaveBeenCalledTimes(1);
  expect(replace).not.toHaveBeenCalled();
});

it('oberta des d’un enllaç, sense res a sota, la ✕ porta a l’inici', async () => {
  canGoBack.mockReturnValueOnce(false);
  setup();
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
  expect(back).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledWith('/');
});
