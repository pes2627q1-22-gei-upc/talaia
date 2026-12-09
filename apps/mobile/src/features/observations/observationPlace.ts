import type { RegistreObservacio } from '@talaia/shared';

/**
 * El lloc d'una observació: un punt del catàleg o un mirador personal (TG-321), sempre un dels dos.
 * Un mirador no té municipi, i un d'esborrat es continua mostrant amb el nom.
 */
export function observationPlace(observation: Pick<RegistreObservacio, 'punt' | 'mirador'>): {
  id: string;
  nom: string;
  municipi: string | null;
} {
  const { punt } = observation;
  if (punt) return { id: punt.id, nom: punt.nom, municipi: punt.municipi };
  const mirador = observation.mirador!;
  return { id: mirador.id, nom: mirador.nom, municipi: null };
}
