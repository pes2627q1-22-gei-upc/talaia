import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { targetPositions, type SkyLocation, type SkyTarget } from './model/targetPositions';

/**
 * Cada quant es tornen a situar els objectius. El cel gira 0,25° cada minut: en 5 s, ~0,02°, i
 * la Lluna, la més ràpida, no es mou més. Situar la Lluna, els planetes i una desena de punts
 * fixos costa ~0,1 ms a Node; a Hermes, més lent, queda molt per sota d'un fotograma.
 */
export const RECOMPUTE_INTERVAL_MS = 5_000;

/**
 * On són els objectius (TG-245) per a la vista «Apunta al cel». Es recalcula cada
 * `RECOMPUTE_INTERVAL_MS` mentre la pantalla té el focus i l'app és en primer pla (ADR-0040); en
 * tornar-hi, es recalcula de seguida. Sense ubicació, la llista és buida. No fa cap petició.
 */
export function useTargetPositions(
  location: SkyLocation | null,
  targets: readonly SkyTarget[],
  enabled = true,
) {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;
      let clock: ReturnType<typeof setInterval> | undefined;
      const stop = () => {
        clearInterval(clock);
        clock = undefined;
      };
      const start = () => {
        stop();
        setNow(Date.now());
        clock = setInterval(() => setNow(Date.now()), RECOMPUTE_INTERVAL_MS);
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
    }, [enabled]),
  );

  // La vista pot passar una llista nova a cada render: el que compta és el contingut.
  const targetsKey = JSON.stringify(targets);
  const stableTargets = useMemo(() => JSON.parse(targetsKey) as SkyTarget[], [targetsKey]);
  const lat = location?.lat;
  const lon = location?.lon;
  const elevation = location?.elevation;
  const positions = useMemo(
    () =>
      lat === undefined || lon === undefined
        ? []
        : targetPositions(stableTargets, { lat, lon, elevation }, new Date(now)),
    [lat, lon, elevation, stableTargets, now],
  );
  return { positions, computedAt: now };
}
