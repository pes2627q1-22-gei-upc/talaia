import { useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, Platform } from 'react-native';

import { useTheme } from '@/core/theme/theme';
import { useConstellationsQuery } from '@/features/constellations/constellationsRepository';
import { nightOf } from '@/features/explore/exploreModel';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';

import {
  compassPoint,
  projectToScreen,
  roundedAltitude,
  type ScreenSize,
  turnHint,
  VERTICAL_FOV_DEG,
} from './model/skyProjection';
import { defaultTargets, type SkyTarget, type TargetPosition } from './model/targetPositions';
import { useDeviceOrientation } from './useDeviceOrientation';
import { useTargetPositions } from './useTargetPositions';

/**
 * L'objectiu triat (TG-247 hi porta des de la fitxa d'un fenomen o d'una constel·lació): la clau
 * d'un `TargetPosition` (`moon`, `jupiter`, el codi IAU `Ori`) o, per a un radiant, les seves
 * coordenades J2000.
 */
export type SkyGoal =
  { key: string } | { key: string; radiant: { ra: number; dec: number; name?: string } };

/** Una etiqueta a la pantalla. */
export type SkyLabel = {
  key: string;
  name: string;
  x: number;
  y: number;
  kind: TargetPosition['kind'];
  selected: boolean;
};

/**
 * «Apunta al cel» (HU46, TG-246, ADR-0040, pantalla 24): sobre la càmera, la Lluna, els planetes,
 * les constel·lacions visibles i, si n'hi ha, el radiant triat, situats amb l'orientació del mòbil
 * (TG-244) i la posició de cada objecte (TG-245). Si l'objectiu és fora de la pantalla, una fletxa
 * diu cap on girar-se. Sense permís de càmera, el mateix cel sobre fons negre.
 */
export function useSkyViewModel(goal?: SkyGoal) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { name: themeName } = useTheme();
  const [camera, requestCamera, readCamera] = useCameraPermissions();
  const [size, setSize] = useState<ScreenSize | null>(null);
  const [calibratedWith, setCalibratedWith] = useState<string | null>(null);

  const place = useCurrentPlaceQuery();
  const location = place.data?.status === 'ready' ? place.data.place : null;
  const orientation = useDeviceOrientation({ locationGranted: location !== null });
  const language = i18n.resolvedLanguage ?? 'ca';
  const constellations = useConstellationsQuery(location, language, nightOf(new Date()));

  // La càmera es demana en obrir la vista; el sistema hi posa l'explicació (`expo-camera` a app.json).
  useEffect(() => {
    if (camera?.status === 'undetermined' && camera.canAskAgain) void requestCamera();
  }, [camera?.status, camera?.canAskAgain, requestCamera]);

  // El permís només es llegeix en muntar: si s'activa a la Configuració, es torna a llegir en tornar.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readCamera();
    });
    return () => subscription.remove();
  }, [readCamera]);

  const constellationNames = useMemo(
    () => new Map((constellations.data?.items ?? []).map((item) => [item.codi, item.name])),
    [constellations.data],
  );
  const targets = useMemo(() => {
    const extra: SkyTarget[] = [...constellationNames.keys()].map((code) => ({
      kind: 'constellation',
      code,
    }));
    if (goal && 'radiant' in goal) {
      extra.push({ kind: 'radiant', key: goal.key, ...goal.radiant });
    } else if (goal && /^[A-Z][A-Za-z]{2}$/.test(goal.key) && !constellationNames.has(goal.key)) {
      // Una constel·lació que no és de les visibles d'aquesta nit també s'ha de poder buscar.
      extra.push({ kind: 'constellation', code: goal.key });
    }
    return defaultTargets(extra);
  }, [constellationNames, goal]);
  const { positions } = useTargetPositions(location, targets);

  const nameOf = (position: TargetPosition) =>
    position.kind === 'moon' || position.kind === 'planet'
      ? t(`sky.bodies.${position.key}` as 'sky.bodies.moon')
      : position.kind === 'radiant'
        ? // La clau d'un radiant és l'id de l'esdeveniment, que no és cap nom.
          position.name || t('sky.radiant')
        : (constellationNames.get(position.key) ?? position.name ?? position.key);

  const current = orientation.orientation;
  const fov = Platform.OS === 'ios' ? VERTICAL_FOV_DEG.ios : VERTICAL_FOV_DEG.android;
  const projected =
    current && size
      ? positions.map((position) => ({
          position,
          point: projectToScreen(position, current, size, fov),
        }))
      : [];
  const labels: SkyLabel[] = projected
    .filter(({ position, point }) => position.aboveHorizon && point.onScreen)
    .map(({ position, point }) => ({
      key: position.key,
      name: nameOf(position),
      x: point.x,
      y: point.y,
      kind: position.kind,
      selected: position.key === goal?.key,
    }));

  const target = positions.find((position) => position.key === goal?.key);
  const targetPoint = projected.find(({ position }) => position.key === goal?.key)?.point;
  const moon = positions.find((position) => position.kind === 'moon' && position.aboveHorizon);
  // «Calibra» fa servir la Lluna sempre que és sobre l'horitzó: es veu i no es confon. Si no hi és,
  // l'objectiu només si és un planeta: un radiant o el centre d'una constel·lació no es veuen. La
  // pista diu quin cal centrar: si l'usuari en centrés un altre, tota la superposició es desplaçaria.
  const calibrationTarget =
    moon ?? (target?.kind === 'planet' && target.aboveHorizon ? target : undefined);
  const calibrationHint = calibratedWith
    ? t('sky.calibrated', { name: calibratedWith })
    : calibrationTarget?.kind === 'moon'
      ? t('sky.calibrateHintMoon')
      : calibrationTarget
        ? t('sky.calibrateHint', { name: nameOf(calibrationTarget) })
        : target?.kind === 'planet'
          ? t('sky.calibrateNonePlanet', { name: nameOf(target) })
          : t('sky.calibrateNone');

  const status = !orientation.motionAvailable
    ? ({ kind: 'message', text: t('sky.noMotion') } as const)
    : place.data?.status === 'denied'
      ? ({
          kind: 'message',
          text: t('sky.noLocation'),
          action: {
            label: t('sky.enableLocation'),
            onPress: () =>
              place.data?.status === 'denied' && !place.data.canAskAgain
                ? void Linking.openSettings()
                : void place.refetch(),
          },
        } as const)
      : place.isError
        ? ({
            // Hi ha permís, però el mòbil no ha donat la posició (p. ex., la ubicació desactivada).
            kind: 'message',
            text: t('sky.locationError'),
            action: { label: t('sky.retry'), onPress: () => void place.refetch() },
          } as const)
        : !current || !location
          ? ({ kind: 'message', text: t('sky.pointUp') } as const)
          : orientation.lowAccuracy
            ? ({ kind: 'message', text: t('sky.lowAccuracy') } as const)
            : !target
              ? ({ kind: 'message', text: t('sky.explore') } as const)
              : !target.aboveHorizon
                ? ({
                    kind: 'message',
                    text: t('sky.targetBelow', { name: nameOf(target) }),
                  } as const)
                : targetPoint?.onScreen
                  ? ({ kind: 'found', text: t('sky.found') } as const)
                  : ({
                      kind: 'turn',
                      text: t(`sky.turn.${turnHint(targetPoint?.arrow ?? 90)}`),
                      arrow: targetPoint?.arrow ?? 90,
                    } as const);

  return {
    title: t('sky.title'),
    close: {
      // Oberta des d'un enllaç (`talaia://apunta-al-cel?…`), no hi ha res a sota on tornar.
      onPress: () => (router.canGoBack() ? router.back() : router.replace('/')),
      label: t('nav.close'),
    },
    /** El fons: la càmera si hi ha permís; si no, negre (el mateix cel, ADR-0040). */
    cameraOn: camera?.granted === true,
    /** Sense permís de càmera, per què el fons és negre i com activar-la, com la ubicació. */
    cameraDenied:
      camera?.status === 'denied'
        ? {
            text: t('sky.noCamera'),
            action: {
              label: t('sky.enableCamera'),
              onPress: () =>
                camera.canAskAgain ? void requestCamera() : void Linking.openSettings(),
            },
          }
        : undefined,
    /** En mode nit, la imatge de la càmera va sota una capa fosca: no es pot tenyir (ADR-0040). */
    dimCamera: themeName === 'vermell',
    onLayout: (next: ScreenSize) => setSize(next),
    goal: target
      ? {
          name: nameOf(target),
          hint: target.aboveHorizon
            ? t('sky.lookAt', {
                direction: t(`sky.compass.${compassPoint(target.azimuth)}`),
                altitude: roundedAltitude(target.altitude),
              })
            : t('sky.belowHorizon'),
        }
      : undefined,
    labels,
    status,
    calibration: {
      label: t('sky.calibrate'),
      hint: calibrationHint,
      disabled: !calibrationTarget || !current,
      onPress: () => {
        if (!calibrationTarget) return;
        if (orientation.calibrate(calibrationTarget)) {
          setCalibratedWith(nameOf(calibrationTarget));
        }
      },
    },
  };
}
