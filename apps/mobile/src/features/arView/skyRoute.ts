import type { EsdevenimentDetall, PlanetaVisible } from '@talaia/shared';
import { router } from 'expo-router';

/**
 * Els paràmetres de `/apunta-al-cel` (TG-246): `objectiu` és la clau d'un objecte de la vista
 * (`moon`, el cos en minúscules com `jupiter`, o el codi IAU `Ori`); per a un radiant, l'id de
 * l'esdeveniment amb `ra` i `dec` (J2000, en graus) i el `nom` que ha d'ensenyar.
 */
export type SkyRouteParams = { objectiu: string; ra?: string; dec?: string; nom?: string };

/** La clau de la vista per a cada planeta (`Body` d'Astronomy Engine en minúscules). */
const PLANET_KEYS: Record<PlanetaVisible, string> = {
  mercuri: 'mercury',
  venus: 'venus',
  mart: 'mars',
  jupiter: 'jupiter',
  saturn: 'saturn',
};

/** A la fitxa d'una constel·lació, la constel·lació pel codi IAU. */
export const skyParamsForConstellation = (code: string): SkyRouteParams => ({ objectiu: code });

/**
 * A la fitxa d'un esdeveniment (TG-247): la Lluna, el planeta o el radiant de `objectiuCel`.
 * `null` si no hi ha res a buscar al cel de nit (un eclipsi de Sol), o mentre la fitxa ensenya
 * l'esdeveniment del calendari i el detall encara no ha arribat: llavors, ni el botó.
 */
export function skyParamsForEvent(
  event: Pick<EsdevenimentDetall, 'id' | 'nom'> & Partial<Pick<EsdevenimentDetall, 'objectiuCel'>>,
): SkyRouteParams | null {
  const target = event.objectiuCel;
  if (!target) return null;
  switch (target.tipus) {
    case 'lluna':
      return { objectiu: 'moon' };
    case 'planeta':
      return { objectiu: PLANET_KEYS[target.planeta] };
    case 'radiant':
      return {
        objectiu: event.id,
        ra: String(target.ascensioRecta),
        dec: String(target.declinacio),
        nom: event.nom,
      };
  }
}

/** Obre «Apunta al cel» a sobre de la fitxa (és a la pila arrel). */
export const openSky = (params: SkyRouteParams) =>
  router.push({ pathname: '/apunta-al-cel', params });
