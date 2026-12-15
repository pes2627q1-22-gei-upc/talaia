import { act, renderHook } from '@testing-library/react-native';
import * as Location from 'expo-location';

import { createQueryWrapper } from '@/test-utils/queryWrapper';

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  askForLocation,
  askForLocationPermission,
  deferLocationPrompt,
  getCurrentPlace,
  loadLocationDeferral,
  PLACE_NAME_TIMEOUT_MS,
  POSITION_TIMEOUT_MS,
  placeName,
  useCurrentPlaceQuery,
} from '../locationRepository';

jest.mock('expo-location', () => ({
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied' },
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

const location = jest.mocked(Location);
const position = (latitude: number, longitude: number) =>
  ({ coords: { latitude, longitude } }) as Location.LocationObject;

describe('getCurrentPlace', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    location.requestForegroundPermissionsAsync.mockResolvedValue({
      status: 'granted',
    } as Location.LocationPermissionResponse);
  });

  it('sense permís, ho diu i no busca la posició', async () => {
    location.requestForegroundPermissionsAsync.mockResolvedValue({
      status: 'denied',
      canAskAgain: true,
    } as Location.LocationPermissionResponse);
    await expect(getCurrentPlace()).resolves.toEqual({ status: 'denied', canAskAgain: true });
    expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('fa servir la darrera posició coneguda i hi posa el municipi', async () => {
    location.getLastKnownPositionAsync.mockResolvedValue(position(41.39, 2.17));
    location.reverseGeocodeAsync.mockResolvedValue([
      { city: 'Barcelona' } as Location.LocationGeocodedAddress,
    ]);
    await expect(getCurrentPlace()).resolves.toEqual({
      status: 'ready',
      place: { name: 'Barcelona', lat: 41.39, lon: 2.17 },
    });
    expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('si no n’hi ha cap de recent, la demana; sense municipi, diu la comarca', async () => {
    location.getLastKnownPositionAsync.mockResolvedValue(null);
    location.getCurrentPositionAsync.mockResolvedValue(position(42.05, 0.73));
    location.reverseGeocodeAsync.mockResolvedValue([
      { city: null, subregion: 'Noguera' } as Location.LocationGeocodedAddress,
    ]);
    await expect(getCurrentPlace()).resolves.toMatchObject({ place: { name: 'Noguera' } });
  });

  it('si la posició no arriba en POSITION_TIMEOUT_MS, falla (i es pot tornar a provar)', async () => {
    jest.useFakeTimers();
    try {
      location.getLastKnownPositionAsync.mockResolvedValue(null);
      location.getCurrentPositionAsync.mockReturnValue(new Promise(() => {}));
      const result = getCurrentPlace();
      const assertion = expect(result).rejects.toThrow('Location timed out');
      await jest.advanceTimersByTimeAsync(POSITION_TIMEOUT_MS);
      await assertion;

      location.getCurrentPositionAsync.mockResolvedValue(position(41.98, 2.82));
      location.reverseGeocodeAsync.mockResolvedValue([]);
      await expect(getCurrentPlace()).resolves.toMatchObject({ status: 'ready' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('si el geocodificador falla, la posició continua servint', async () => {
    location.getLastKnownPositionAsync.mockResolvedValue(position(41.98, 2.82));
    location.reverseGeocodeAsync.mockRejectedValue(new Error('sense xarxa'));
    await expect(getCurrentPlace()).resolves.toEqual({
      status: 'ready',
      place: { name: '', lat: 41.98, lon: 2.82 },
    });
  });
});

describe('placeName', () => {
  afterEach(() => jest.useRealTimers());

  it('si el geocodificador es penja, deixa el nom buit al cap de poc', async () => {
    jest.useFakeTimers();
    location.reverseGeocodeAsync.mockReturnValue(new Promise(() => undefined));
    const name = placeName(41.39, 2.17);
    jest.advanceTimersByTime(PLACE_NAME_TIMEOUT_MS);
    await expect(name).resolves.toBe('');
  });
});

it('la consulta de «On veure-ho» no demana permís fins que l’usuari la dispara', async () => {
  jest.clearAllMocks();
  location.requestForegroundPermissionsAsync.mockResolvedValue({
    status: 'denied',
    canAskAgain: true,
  } as Location.LocationPermissionResponse);
  const { result } = await renderHook(() => useCurrentPlaceQuery(false), {
    wrapper: createQueryWrapper(),
  });
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  await act(async () => {
    const response = await result.current.refetch();
    expect(response.data).toEqual({ status: 'denied', canAskAgain: true });
  });
  expect(location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

it('amb «Ara no» al primer cop, no demana el permís fins a una acció de l’usuari, també en reobrir l’app', async () => {
  jest.clearAllMocks();
  location.getForegroundPermissionsAsync.mockResolvedValue({
    status: 'undetermined',
    canAskAgain: true,
  } as Location.LocationPermissionResponse);
  location.requestForegroundPermissionsAsync.mockResolvedValue({
    status: 'denied',
    canAskAgain: false,
  } as Location.LocationPermissionResponse);

  const storage = jest.mocked(AsyncStorage);
  deferLocationPrompt();
  expect(storage.setItem).toHaveBeenCalledWith('talaia:ubicacio-ajornada', '1');
  await expect(getCurrentPlace()).resolves.toEqual({ status: 'denied', canAskAgain: true });
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

  // En tornar a obrir l'app, l'ajornament es llegeix d'AsyncStorage.
  storage.getItem.mockResolvedValue('1');
  await loadLocationDeferral();
  await getCurrentPlace();
  expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();

  await expect(askForLocation(getCurrentPlace)).resolves.toEqual({
    status: 'denied',
    canAskAgain: false,
  });
  expect(location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(storage.removeItem).toHaveBeenCalledWith('talaia:ubicacio-ajornada');
  storage.getItem.mockResolvedValue(null);
  await loadLocationDeferral();
  await getCurrentPlace();
  expect(location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(2);
});

it('askForLocationPermission treu l’ajornament i només obre el diàleg, sense llegir la posició', async () => {
  jest.clearAllMocks();
  location.requestForegroundPermissionsAsync.mockResolvedValue({
    status: 'granted',
    canAskAgain: true,
  } as Location.LocationPermissionResponse);
  const storage = jest.mocked(AsyncStorage);
  deferLocationPrompt();

  await askForLocationPermission();
  expect(location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(storage.removeItem).toHaveBeenCalledWith('talaia:ubicacio-ajornada');
  expect(location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
});
