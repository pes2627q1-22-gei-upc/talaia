import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import type { HeadingReading, MotionRotation } from '../model/deviceOrientation';
import { watchCompassHeading, watchDeviceMotion } from '../orientationRepository';
import { useDeviceOrientation } from '../useDeviceOrientation';

let mockFocused = true;
jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    const React = jest.requireActual('react');
    const focused = mockFocused;
    React.useEffect(() => (focused ? callback() : undefined), [callback, focused]);
  },
}));
jest.mock('../orientationRepository', () => ({
  watchDeviceMotion: jest.fn(),
  watchCompassHeading: jest.fn(),
}));

const watchMotion = jest.mocked(watchDeviceMotion);
const watchHeading = jest.mocked(watchCompassHeading);
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const rotation = (alpha: number, beta: number, gamma: number): MotionRotation => ({
  alpha: rad(alpha),
  beta: rad(beta),
  gamma: rad(gamma),
});

let appStateListener: ((state: AppStateStatus) => void) | undefined;
const removeAppStateListener = jest.fn();
let motionSubscription: { remove: jest.Mock };
let headingSubscription: { remove: jest.Mock };

afterEach(() => jest.useRealTimers());

beforeEach(() => {
  // El filtre depèn del temps entre lectures: cada lectura arriba 1 s després de l'anterior.
  jest.useFakeTimers({ now: 0 });
  jest.clearAllMocks();
  mockFocused = true;
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener as (state: AppStateStatus) => void;
    return { remove: removeAppStateListener } as unknown as ReturnType<
      typeof AppState.addEventListener
    >;
  });
  motionSubscription = { remove: jest.fn() };
  headingSubscription = { remove: jest.fn() };
  watchMotion.mockResolvedValue(motionSubscription);
  watchHeading.mockResolvedValue(headingSubscription);
});

/** Envia una lectura a l'última subscripció del sensor, 1 s després de l'anterior. */
const sendMotion = (value: MotionRotation) =>
  act(async () => {
    jest.advanceTimersByTime(1000);
    watchMotion.mock.calls.at(-1)![0](value);
  });
const sendHeading = (value: HeadingReading) =>
  act(async () => {
    jest.advanceTimersByTime(1000);
    watchHeading.mock.calls.at(-1)![0](value);
  });

it('amb el focus engega els dos sensors i dona l’orientació de la càmera', async () => {
  const { result } = await renderHook(() => useDeviceOrientation());
  expect(watchMotion).toHaveBeenCalledTimes(1);
  expect(watchHeading).toHaveBeenCalledTimes(1);
  expect(result.current.orientation).toBeNull();

  // Pla amb la vora de dalt al nord del marc i la brúixola a 30° (nord real) → desfasament 30°.
  await sendMotion(rotation(0, 0, 0));
  expect(result.current.orientation?.altitude).toBeCloseTo(-90);
  await sendHeading({ trueHeading: 30, magHeading: 28, accuracy: 3 });
  expect(result.current.northReference).toBe('true');
  expect(result.current.lowAccuracy).toBe(false);

  // Dret, la càmera cap al nord del marc: azimut 30°, a l'horitzó.
  await sendMotion(rotation(0, 90, 0));
  expect(result.current.orientation?.altitude).toBeCloseTo(0);
  expect(result.current.orientation?.azimuth).toBeCloseTo(30);
  expect(result.current.motionAvailable).toBe(true);
});

it('atura els sensors en perdre el focus i els torna a engegar en recuperar-lo', async () => {
  const { result, rerender } = await renderHook(() => useDeviceOrientation());
  await sendMotion(rotation(0, 90, 0));
  expect(result.current.orientation).not.toBeNull();

  mockFocused = false;
  await rerender({});
  expect(motionSubscription.remove).toHaveBeenCalledTimes(1);
  expect(headingSubscription.remove).toHaveBeenCalledTimes(1);
  expect(removeAppStateListener).toHaveBeenCalledTimes(1);
  expect(result.current.orientation).toBeNull();

  mockFocused = true;
  await rerender({});
  expect(watchMotion).toHaveBeenCalledTimes(2);
  expect(watchHeading).toHaveBeenCalledTimes(2);
});

it('atura els sensors amb l’app en segon pla i els torna a engegar en tornar', async () => {
  const { result } = await renderHook(() => useDeviceOrientation());
  await sendMotion(rotation(0, 90, 0));

  await act(async () => appStateListener!('background'));
  expect(motionSubscription.remove).toHaveBeenCalledTimes(1);
  expect(headingSubscription.remove).toHaveBeenCalledTimes(1);
  expect(result.current.orientation).toBeNull();

  await act(async () => appStateListener!('active'));
  expect(watchMotion).toHaveBeenCalledTimes(2);
  expect(watchHeading).toHaveBeenCalledTimes(2);
});

it('no engega res si l’app no és en primer pla en obrir la vista', async () => {
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'background' });
  await renderHook(() => useDeviceOrientation());
  expect(watchMotion).not.toHaveBeenCalled();
  expect(watchHeading).not.toHaveBeenCalled();
});

it('en desmuntar, atura els sensors i ignora les lectures que arribin tard', async () => {
  const { result, unmount } = await renderHook(() => useDeviceOrientation());
  const lateMotion = watchMotion.mock.calls[0]![0];
  await unmount();
  expect(motionSubscription.remove).toHaveBeenCalledTimes(1);
  expect(headingSubscription.remove).toHaveBeenCalledTimes(1);
  lateMotion(rotation(0, 90, 0));
  expect(result.current.orientation).toBeNull();
});

it('retira una subscripció que arriba després de sortir de la vista', async () => {
  let resolve!: (value: { remove(): void }) => void;
  watchHeading.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const { unmount } = await renderHook(() => useDeviceOrientation());
  await unmount();
  const remove = jest.fn();
  await act(async () => resolve({ remove }));
  expect(remove).toHaveBeenCalledTimes(1);
});

it('sense brúixola (iOS sense permís), l’orientació continua amb el nord magnètic', async () => {
  watchHeading.mockRejectedValue(new Error('location permission'));
  const { result } = await renderHook(() => useDeviceOrientation());
  await sendMotion(rotation(0, 90, 0));
  expect(result.current.orientation?.altitude).toBeCloseTo(0);
  expect(result.current.northReference).toBe('magnetic');
});

it('avisa si el mòbil no té els sensors de rotació', async () => {
  watchMotion.mockResolvedValue(null);
  const { result } = await renderHook(() => useDeviceOrientation());
  expect(result.current.motionAvailable).toBe(false);
});

it('avisa de la precisió baixa de la brúixola', async () => {
  const { result } = await renderHook(() => useDeviceOrientation());
  await sendMotion(rotation(0, 0, 0));
  await sendHeading({ trueHeading: -1, magHeading: 10, accuracy: 1 });
  expect(result.current.lowAccuracy).toBe(true);
  expect(result.current.northReference).toBe('magnetic');
});

it('torna a engegar la brúixola quan es dona el permís de localització', async () => {
  const { rerender } = await renderHook(
    ({ locationGranted }: { locationGranted: boolean }) =>
      useDeviceOrientation({ locationGranted }),
    { initialProps: { locationGranted: false } },
  );
  await rerender({ locationGranted: true });
  expect(headingSubscription.remove).toHaveBeenCalledTimes(1);
  expect(watchHeading).toHaveBeenCalledTimes(2);
});

describe('calibratge manual', () => {
  it('sense lectura no calibra', async () => {
    const { result } = await renderHook(() => useDeviceOrientation());
    let done = true;
    await act(async () => {
      done = result.current.calibrate({ azimuth: 120, altitude: 30 });
    });
    expect(done).toBe(false);
    expect(result.current.calibration).toBeNull();
  });

  it('porta la lectura a l’objectiu centrat, es manté amb el moviment i es pot desfer', async () => {
    const { result } = await renderHook(() => useDeviceOrientation());
    await sendMotion(rotation(0, 0, 0));
    await sendHeading({ trueHeading: 0, magHeading: 0, accuracy: 3 });
    await sendMotion(rotation(0, 90, 0));
    const measured = result.current.orientation!;

    let done = false;
    await act(async () => {
      done = result.current.calibrate({ azimuth: 10, altitude: 3 });
    });
    expect(done).toBe(true);
    expect(result.current.orientation!.azimuth).toBeCloseTo(10);
    expect(result.current.orientation!.altitude).toBeCloseTo(3);
    expect(result.current.calibration!.azimuth).toBeCloseTo(10 - measured.azimuth);

    // Gira 90° cap a l'est (alpha = -90° al marc d'Android): la correcció hi continua.
    await sendMotion(rotation(-90, 90, 0));
    expect(result.current.orientation!.azimuth).toBeCloseTo(100);

    await act(async () => result.current.resetCalibration());
    expect(result.current.calibration).toBeNull();
    expect(result.current.orientation!.azimuth).toBeCloseTo(90);
  });

  it('rebutja objectius fora del cel', async () => {
    const { result } = await renderHook(() => useDeviceOrientation());
    await sendMotion(rotation(0, 90, 0));
    let done = true;
    await act(async () => {
      done = result.current.calibrate({ azimuth: 10, altitude: 120 });
    });
    expect(done).toBe(false);
  });
});
