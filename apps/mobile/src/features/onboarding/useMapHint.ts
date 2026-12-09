import { showMapHint } from './onboardingModel';
import { useOnboardingActions, useOnboardingQuery } from './onboardingRepository';

/** Si toca la pista del Mapa (08): el primer cop que s'obre, després de la capa de les pestanyes. */
export function useMapHint() {
  const { data } = useOnboardingQuery();
  const { dismissMapHint } = useOnboardingActions();
  return { visible: data ? showMapHint(data) : false, dismiss: dismissMapHint };
}
