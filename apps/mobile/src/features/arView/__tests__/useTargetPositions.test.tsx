import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { defaultTargets, type SkyLocation, type SkyTarget } from '../model/targetPositions';
import { RECOMPUTE_INTERVAL_MS, useTargetPositions } from '../useTargetPositions';

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => {
    const React = jest.requireActual('react');
    React.useEffect(callback, [callback]);
  },
}));

const BARCELONA: SkyLocation = { lat: 41.39, lon: 2.17 };
const START = Date.parse('2026-12-13T22:00:00Z');
const geminids = (): SkyTarget[] => [{ kind: 'radiant', key: 'gem', ra: 112, dec: 33 }];

let appStateListener: ((state: AppStateStatus) => void) | undefined;
/** Els rellotges del hook que encara corren (l'entorn de proves en té d'altres). */
let clocks: Set<unknown>;

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  clocks = new Set();
  const { setInterval: start, clearInterval: stop } = globalThis;
  jest.spyOn(globalThis, 'setInterval').mockImplementation(((callback: () => void, ms: number) => {
    const id = start(callback, ms);
    if (ms === RECOMPUTE_INTERVAL_MS) clocks.add(id);
    return id;
  }) as typeof setInterval);
  jest.spyOn(globalThis, 'clearInterval').mockImplementation((id) => {
    clocks.delete(id);
    stop(id);
  });
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener;
    return { remove: jest.fn() };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

it('sense ubicació no situa res', async () => {
  const { result } = await renderHook(() => useTargetPositions(null, geminids()));
  expect(result.current.positions).toEqual([]);
});

it('situa els objectius que rep, en el mateix ordre', async () => {
  const { result } = await renderHook(() =>
    useTargetPositions(BARCELONA, defaultTargets(geminids())),
  );
  expect(result.current.positions.map((p) => p.key)).toEqual([
    'moon',
    'mercury',
    'venus',
    'mars',
    'jupiter',
    'saturn',
    'gem',
  ]);
  expect(result.current.computedAt).toBe(START);
});

it('torna a situar els objectius cada pocs segons i para en desmuntar', async () => {
  const { result, unmount } = await renderHook(() => useTargetPositions(BARCELONA, geminids()));
  const before = result.current.positions[0]!;
  await advance(RECOMPUTE_INTERVAL_MS);
  expect(result.current.computedAt).toBe(START + RECOMPUTE_INTERVAL_MS);
  // El cel gira 15° per hora: en 5 s, el radiant es mou, poc.
  const after = result.current.positions[0]!;
  expect(after.azimuth).not.toBe(before.azimuth);
  expect(Math.abs(after.azimuth - before.azimuth)).toBeLessThan(0.5);
  expect(clocks.size).toBe(1);
  await unmount();
  expect(clocks.size).toBe(0);
});

it('una llista nova amb el mateix contingut no recalcula', async () => {
  const { result, rerender } = await renderHook(() => useTargetPositions(BARCELONA, geminids()));
  const first = result.current.positions;
  await rerender({});
  expect(result.current.positions).toBe(first);
});

it('desactivat, no posa cap rellotge', async () => {
  const { result } = await renderHook(() => useTargetPositions(BARCELONA, geminids(), false));
  await advance(3 * RECOMPUTE_INTERVAL_MS);
  expect(result.current.computedAt).toBe(START);
  expect(clocks.size).toBe(0);
});

it('s’atura amb l’app en segon pla i recalcula de seguida en tornar', async () => {
  const { result } = await renderHook(() => useTargetPositions(BARCELONA, geminids()));
  await act(async () => appStateListener!('background'));
  expect(clocks.size).toBe(0);
  await advance(60_000);
  expect(result.current.computedAt).toBe(START);
  await act(async () => appStateListener!('active'));
  expect(result.current.computedAt).toBe(START + 60_000);
  expect(clocks.size).toBe(1);
});
