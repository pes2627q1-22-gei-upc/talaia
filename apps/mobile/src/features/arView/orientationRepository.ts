import * as Location from 'expo-location';
import { DeviceMotion } from 'expo-sensors';

import type { HeadingReading, MotionRotation } from './model/deviceOrientation';

export type SensorSubscription = { remove(): void };

/** Cada quant envia la rotació `DeviceMotion`: un cop per fotograma, per seguir el mòbil a 60 fps. */
export const MOTION_INTERVAL_MS = 16;

/**
 * Rotació del mòbil (`DeviceMotion`, radiants). `null` si el mòbil no té els sensors. Android
 * no posa `rotation` a l'esdeveniment fins que el vector de rotació dona la primera lectura.
 */
export async function watchDeviceMotion(
  onRotation: (rotation: MotionRotation) => void,
): Promise<SensorSubscription | null> {
  if (!(await DeviceMotion.isAvailableAsync())) return null;
  DeviceMotion.setUpdateInterval(MOTION_INTERVAL_MS);
  return DeviceMotion.addListener(({ rotation }) => {
    if (rotation) onRotation({ alpha: rotation.alpha, beta: rotation.beta, gamma: rotation.gamma });
  });
}

/**
 * Rumb de la brúixola, amb el nord real i el magnètic. A iOS necessita el permís de localització
 * (sense, la promesa falla); a Android funciona sense i el nord real és -1. `onError` avisa si
 * el sensor falla un cop engegat.
 */
export function watchCompassHeading(
  onReading: (reading: HeadingReading) => void,
  onError: () => void,
): Promise<SensorSubscription> {
  return Location.watchHeadingAsync(
    ({ trueHeading, magHeading, accuracy }) => onReading({ trueHeading, magHeading, accuracy }),
    onError,
  );
}
