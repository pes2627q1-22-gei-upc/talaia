import type { TFunction } from 'i18next';

import type { BackButtonProps } from '@/shared/ui/BackButton';

import type { TabName } from './StackTabBar';

/**
 * D'on s'ha obert la fitxa del punt. Va al paràmetre `des` de la ruta, i en surten el text de
 * l'enrere («Enrere, {{to}}»), on va si no hi ha historial i la pestanya que marca la barra
 * (ADR-0043).
 */
export type OriginKey = 'resultats' | 'mapa' | 'llista' | 'miradors' | 'explora' | 'pla' | 'avis';

/**
 * Sense historial (un enllaç), l'enrere va a `fallback`. Els resultats i el pla no es poden refer
 * sense els seus paràmetres, i hi va la pantalla d'on pengen. L'app no obre mai la fitxa amb
 * aquests dos `des` sense historial: una notificació porta `avis`, i no se'n comparteixen enllaços.
 */
const ORIGINS = {
  resultats: { to: 'nav.origins.results', tab: '(explora)', fallback: '/' },
  mapa: { to: 'tabs.map', tab: 'mapa', fallback: '/mapa' },
  llista: { to: 'map.list', tab: 'mapa', fallback: '/mapa' },
  miradors: { to: 'profile.savedPoints', tab: 'perfil', fallback: '/favorits' },
  explora: { to: 'tabs.explore', tab: '(explora)', fallback: '/' },
  pla: { to: 'nav.origins.plan', tab: 'perfil', fallback: '/plans' },
  // Una notificació obre la fitxa sobre Explora (`useOpenNotifiedPoint`).
  avis: { to: 'tabs.explore', tab: '(explora)', fallback: '/' },
} as const satisfies Record<
  OriginKey,
  { to: string; tab: TabName; fallback: BackButtonProps['fallback'] }
>;

/** El `des` d'una ruta, si és un dels coneguts. Un valor estrany és com no tenir-ne. */
export function parseOrigin(value: unknown): OriginKey | undefined {
  return (Object.keys(ORIGINS) as OriginKey[]).find((origin) => origin === value);
}

/** L'enrere de la fitxa segons d'on s'ha obert. */
export function originBack(origin: OriginKey, t: TFunction): BackButtonProps {
  const { to, fallback } = ORIGINS[origin];
  return { to: t(to), fallback };
}

/** La pestanya que marca la barra quan a sota no n'hi ha cap (s'hi ha arribat per un enllaç). */
export function originTab(origin: OriginKey): TabName {
  return ORIGINS[origin].tab;
}
