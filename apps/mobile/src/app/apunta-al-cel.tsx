import { useLocalSearchParams } from 'expo-router';

import { SkyScreen } from '@/features/arView/SkyScreen';
import type { SkyGoal } from '@/features/arView/useSkyViewModel';

/**
 * `/apunta-al-cel?objectiu=…` (TG-246). `objectiu` és la clau de l'objecte (`moon`, `jupiter`, el
 * codi IAU `Ori`). Per a un radiant, l'id de l'esdeveniment amb `ra`, `dec` (J2000, en graus) i
 * `nom`. Sense, la vista ensenya el cel sense cap objectiu.
 */
export default function SkyRoute() {
  const { objectiu, ra, dec, nom } = useLocalSearchParams<{
    objectiu?: string;
    ra?: string;
    dec?: string;
    nom?: string;
  }>();
  const radiant = !!ra && !!dec && Number.isFinite(Number(ra)) && Number.isFinite(Number(dec));
  const goal: SkyGoal | undefined = objectiu
    ? radiant
      ? { key: objectiu, radiant: { ra: Number(ra), dec: Number(dec), name: nom } }
      : { key: objectiu }
    : undefined;
  return <SkyScreen goal={goal} />;
}
