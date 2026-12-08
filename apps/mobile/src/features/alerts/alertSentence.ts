import type { Alerta, ObjectiuObservacio } from '@talaia/shared';
import type { TFunction } from 'i18next';

import { formatHour } from '@/features/explore/exploreModel';
import { elision } from '@/features/recommendations/recommendationsModel';

import { notifyTypeOf } from './newAlertModel';

/**
 * D'on es compta la distància. L'API només desa les coordenades: la llista no sap si l'alerta es va
 * crear amb «la meva ubicació», i hi posa el nom del lloc (`zone`).
 */
export type AlertPlace = { kind: 'current' } | { kind: 'zone'; name: string };

/** El fenomen dins d'una frase, sense article: «pluja d'estels», «Via Làctia». */
function goalInSentence(goal: ObjectiuObservacio, t: TFunction): string {
  return t(`alerts.goals.${goal}`);
}

/** El lloc dins d'una frase: «la meva ubicació», el nom de la zona o «la zona triada». */
function placeInSentence(place: AlertPlace, t: TFunction): string {
  if (place.kind === 'current') return t('alerts.place.current');
  return place.name || t('alerts.place.unnamed');
}

/** «de Barcelona», «d'Olot» (en català, amb apòstrof davant de vocal). */
function of(name: string, t: TFunction): string {
  return t('alerts.of', { name, context: elision(name) });
}

/**
 * Una alerta en una frase (TG-318, redisseny 20): «Avisa'm si l'índex de pluja d'estels és de 70 o
 * més a menys de 60 km de Barcelona.» Les que avisen a una hora, amb l'hora al davant.
 */
export function describeAlert(
  alert: Pick<Alerta, 'objectiu' | 'indexMinim' | 'distanciaMaxKm' | 'avisaEnArribar' | 'horaAvis'>,
  place: AlertPlace,
  t: TFunction,
): string {
  const goal = goalInSentence(alert.objectiu, t);
  const placeName = placeInSentence(place, t);
  return t(`alerts.sentence.${notifyTypeOf(alert)}`, {
    goal,
    ofGoal: of(goal, t),
    place: placeName,
    ofPlace: of(placeName, t),
    index: alert.indexMinim,
    km: alert.distanciaMaxKm,
    hour: formatHour(alert.horaAvis ?? 0),
  });
}

/**
 * El resum curt de la llista (TG-318): «Índex de 70 o més a menys de 60 km de Barcelona». Quan
 * avisa ja surt a la seva línia, amb la icona.
 */
export function summarizeAlert(
  alert: Pick<Alerta, 'indexMinim' | 'distanciaMaxKm'>,
  place: AlertPlace,
  t: TFunction,
): string {
  const placeName = placeInSentence(place, t);
  return t('alerts.summary', {
    index: alert.indexMinim,
    km: alert.distanciaMaxKm,
    place: placeName,
    ofPlace: of(placeName, t),
  });
}
