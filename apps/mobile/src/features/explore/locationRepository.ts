import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';

import { CURRENT_PLACE_KEY } from './locationKeys';

export type Place = {
  /** Municipi (o comarca) on és l'usuari; buit si el geocodificador del mòbil no en sap el nom. */
  name: string;
  lat: number;
  lon: number;
};

export type CurrentPlace =
  | { status: 'ready'; place: Place }
  /** `canAskAgain`: el sistema encara deixa tornar a demanar el permís (si no, cal la configuració). */
  | { status: 'denied'; canAskAgain: boolean };

/** Una posició de fa menys de 10 min serveix: per triar punts a hores de cotxe, sobra. */
const MAX_AGE_MS = 10 * 60 * 1000;

/**
 * «Ara no» o «Salta» al primer cop (HU49): fins que l'usuari toqui un botó que necessiti la
 * ubicació, no s'obre el diàleg del sistema sol. Es desa, perquè valgui també en tornar a obrir l'app.
 */
const DEFER_KEY = 'talaia:ubicacio-ajornada';
let promptDeferred = false;

/** Es llegeix abans de muntar les pestanyes (`loadOnboarding`). */
export async function loadLocationDeferral(): Promise<void> {
  promptDeferred = (await AsyncStorage.getItem(DEFER_KEY)) != null;
}

/** Si no es pot desar, el pitjor és que en reobrir l'app el sistema torni a demanar el permís. */
async function persistDeferral(deferred: boolean) {
  try {
    await (deferred ? AsyncStorage.setItem(DEFER_KEY, '1') : AsyncStorage.removeItem(DEFER_KEY));
  } catch {
    // Res: vegeu a dalt.
  }
}

export function deferLocationPrompt(): void {
  promptDeferred = true;
  void persistDeferral(true);
}

/**
 * Una acció explícita de l'usuari («Activa la ubicació», «A prop meu», «Com arribar»…): treu
 * l'ajornament i torna a llegir la ubicació, i ara sí, el sistema demana el permís si cal.
 */
export function askForLocation<T>(refetch: () => Promise<T>): Promise<T> {
  if (promptDeferred) {
    promptDeferred = false;
    void persistDeferral(false);
  }
  return refetch();
}

/**
 * Com `askForLocation`, però només el diàleg del permís: el primer cop (HU49) no espera la
 * posició, que pot tardar, i la consulta de la ubicació la llegeix després.
 */
export async function askForLocationPermission(): Promise<void> {
  if (promptDeferred) {
    promptDeferred = false;
    void persistDeferral(false);
  }
  await Location.requestForegroundPermissionsAsync();
}

/**
 * Temps màxim d'espera de la posició. A iOS, sense senyal (dins d'un edifici), es pot quedar
 * esperant sense acabar mai; així la consulta falla i la pantalla ofereix tornar-ho a provar.
 */
export const POSITION_TIMEOUT_MS = 10_000;

async function currentPosition(): Promise<Location.LocationObject> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Location timed out')), POSITION_TIMEOUT_MS);
  });
  return Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    timeout,
  ]).finally(() => clearTimeout(timer));
}

/** On és l'usuari ara, amb el municipi. Demana permís el primer cop, si no s'ha ajornat. */
export async function getCurrentPlace(): Promise<CurrentPlace> {
  const { status, canAskAgain } = promptDeferred
    ? await Location.getForegroundPermissionsAsync()
    : await Location.requestForegroundPermissionsAsync();
  if (status !== Location.PermissionStatus.GRANTED) return { status: 'denied', canAskAgain };

  const position =
    (await Location.getLastKnownPositionAsync({ maxAge: MAX_AGE_MS })) ?? (await currentPosition());
  const { latitude: lat, longitude: lon } = position.coords;

  return { status: 'ready', place: { name: await placeName(lat, lon), lat, lon } };
}

/** Temps màxim d'espera del geocodificador: sense xarxa, a Android es pot quedar penjat. */
export const PLACE_NAME_TIMEOUT_MS = 4000;

/**
 * El municipi (o la comarca) d'un punt, amb el geocodificador del mòbil. El nom és un extra: si
 * falla o tarda més de `PLACE_NAME_TIMEOUT_MS`, és buit i la posició continua servint.
 */
export async function placeName(lat: number, lon: number): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Location.LocationGeocodedAddress[]>((resolve) => {
    timer = setTimeout(() => resolve([]), PLACE_NAME_TIMEOUT_MS);
  });
  const [address] = await Promise.race([
    Location.reverseGeocodeAsync({ latitude: lat, longitude: lon }),
    timeout,
  ])
    .catch(() => [])
    .finally(() => clearTimeout(timer));
  return address?.city ?? address?.subregion ?? address?.region ?? '';
}

/** Comparteix la ubicació entre Explora i el mapa, sense duplicar peticions. */
export function useCurrentPlaceQuery(enabled = true) {
  return useQuery({
    enabled,
    queryKey: CURRENT_PLACE_KEY,
    queryFn: getCurrentPlace,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}
