import type { TFunction } from 'i18next';

/**
 * D'on s'ha obert una pantalla que té més d'un origen (la fitxa del punt i el pla). Va al paràmetre
 * `des` de la ruta, i en surt el text de l'enrere: «Enrere, {{to}}» (ADR-0043).
 */
export type OriginKey = 'resultats' | 'mapa' | 'miradors' | 'plans' | 'explora' | 'pla' | 'avis';

const ORIGINS: readonly OriginKey[] = [
  'resultats',
  'mapa',
  'miradors',
  'plans',
  'explora',
  'pla',
  'avis',
];

/** El `des` d'una ruta, si és un dels coneguts. Un valor estrany és com no tenir-ne. */
export function parseOrigin(value: unknown): OriginKey | undefined {
  return ORIGINS.find((origin) => origin === value);
}

/** El títol de la pantalla on torna l'enrere. Una notificació torna a Explora. */
export function backLabel(origin: OriginKey, t: TFunction): string {
  switch (origin) {
    case 'resultats':
      return t('nav.origins.results');
    case 'mapa':
      return t('tabs.map');
    case 'miradors':
      return t('profile.savedPoints');
    case 'plans':
      return t('plans.list.title');
    case 'pla':
      return t('nav.origins.plan');
    case 'explora':
    case 'avis':
      return t('tabs.explore');
  }
}
