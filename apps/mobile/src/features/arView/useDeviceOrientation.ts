import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { headingDelta } from '@/features/map/headingFilter';

import {
  applyCalibration,
  calibrationFor,
  createOrientationTracker,
  MOTION_FRAME_NORTH_OFFSET,
  type CalibrationOffset,
  type CameraOrientation,
  type SkyDirection,
  type TrackerStatus,
} from './model/deviceOrientation';
import {
  watchCompassHeading,
  watchDeviceMotion,
  type SensorSubscription,
} from './orientationRepository';

/** Canvi mínim (en graus) perquè valgui la pena tornar a pintar la vista. */
const MIN_STEP_DEG = 0.1;

export type DeviceOrientationState = CameraOrientationState & {
  /** Desa la correcció que porta la lectura actual a `target`, l'objectiu que l'usuari ha centrat. */
  calibrate(target: SkyDirection): boolean;
  resetCalibration(): void;
};

type CameraOrientationState = TrackerStatus & {
  /** Cap on mira la càmera del darrere, ja calibrada; `null` fins a la primera lectura. */
  orientation: CameraOrientation | null;
  /** `false` si el mòbil no té els sensors de rotació: la vista no pot seguir el mòbil. */
  motionAvailable: boolean;
  /** La correcció del calibratge manual, si n'hi ha. Només dura mentre la vista és oberta. */
  calibration: CalibrationOffset | null;
};

function frameNorthOffset() {
  return Platform.OS === 'ios' ? MOTION_FRAME_NORTH_OFFSET.ios : MOTION_FRAME_NORTH_OFFSET.android;
}

function hasMoved(previous: CameraOrientation | null, next: CameraOrientation | null) {
  if (previous === null || next === null) return previous !== next;
  return (
    Math.abs(headingDelta(previous.azimuth, next.azimuth)) >= MIN_STEP_DEG ||
    Math.abs(next.altitude - previous.altitude) >= MIN_STEP_DEG ||
    Math.abs(headingDelta(previous.roll, next.roll)) >= MIN_STEP_DEG
  );
}

/**
 * Orientació de la càmera del darrere per a la vista «Apunta al cel» (TG-244, ADR-0040): rotació
 * de `DeviceMotion` i rumb de la brúixola, suavitzats, més el calibratge manual. Els sensors només
 * funcionen mentre la pantalla té el focus i l'app és en primer pla.
 *
 * `locationGranted`: si l'usuari ha donat el permís de localització. El hook no el demana; quan
 * canvia, torna a engegar la brúixola, que llavors dona el nord real (i a iOS, el rumb mateix).
 */
export function useDeviceOrientation({
  locationGranted = false,
}: { locationGranted?: boolean } = {}): DeviceOrientationState {
  // Objecte mutable i estable mentre la vista és muntada: el nord trobat amb la brúixola s'hi queda.
  const [tracker] = useState(() => createOrientationTracker(frameNorthOffset()));
  const [raw, setRaw] = useState<CameraOrientation | null>(null);
  const [status, setStatus] = useState<TrackerStatus>(() => tracker.status());
  const [motionAvailable, setMotionAvailable] = useState(true);
  const [calibration, setCalibration] = useState<CalibrationOffset | null>(null);

  useFocusEffect(
    useCallback(() => {
      let generation = 0;
      let motion: SensorSubscription | null = null;
      let heading: SensorSubscription | null = null;
      let shown: CameraOrientation | null = null;

      const publish = () => {
        const next = tracker.orientation();
        if (hasMoved(shown, next)) {
          shown = next;
          setRaw(next);
        }
        const nextStatus = tracker.status();
        setStatus((previous) =>
          previous.northReference === nextStatus.northReference &&
          previous.lowAccuracy === nextStatus.lowAccuracy
            ? previous
            : nextStatus,
        );
      };
      const stop = () => {
        generation++;
        motion?.remove();
        heading?.remove();
        motion = null;
        heading = null;
        shown = null;
        setRaw(null);
      };
      const start = () => {
        stop();
        tracker.resetMotion();
        const current = generation;
        const isCurrent = () => current === generation;

        watchDeviceMotion((rotation) => {
          if (!isCurrent()) return;
          tracker.pushMotion(rotation, Date.now());
          publish();
        })
          .then((subscription) => {
            if (!isCurrent()) subscription?.remove();
            else {
              motion = subscription;
              setMotionAvailable(subscription !== null);
            }
          })
          .catch(() => {
            if (isCurrent()) setMotionAvailable(false);
          });

        // Sense brúixola (a iOS, sense permís de localització), l'azimut surt del marc magnètic
        // de `DeviceMotion` (`MOTION_FRAME_NORTH_OFFSET`) i el calibratge el pot corregir.
        watchCompassHeading(
          (reading) => {
            if (!isCurrent()) return;
            tracker.pushHeading(reading, Date.now());
            publish();
          },
          () => undefined,
        )
          .then((subscription) => {
            if (!isCurrent()) subscription.remove();
            else heading = subscription;
          })
          .catch(() => undefined);
      };

      if (AppState.currentState === 'active') start();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') start();
        else stop();
      });
      return () => {
        stop();
        listener.remove();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `locationGranted` no es llegeix, però si canvia s'ha de tornar a engegar la brúixola
    }, [tracker, locationGranted]),
  );

  const calibrate = useCallback(
    (target: SkyDirection) => {
      const measured = tracker.orientation();
      const valid =
        Number.isFinite(target.azimuth) &&
        Number.isFinite(target.altitude) &&
        Math.abs(target.altitude) <= 90;
      if (measured === null || !valid) return false;
      setCalibration(calibrationFor(measured, target));
      return true;
    },
    [tracker],
  );
  const resetCalibration = useCallback(() => setCalibration(null), []);

  const orientation = useMemo(
    () => (raw === null ? null : applyCalibration(raw, calibration)),
    [raw, calibration],
  );

  return {
    orientation,
    ...status,
    motionAvailable,
    calibration,
    calibrate,
    resetCalibration,
  };
}
