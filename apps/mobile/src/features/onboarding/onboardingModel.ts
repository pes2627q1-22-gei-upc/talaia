import type { Interest } from '@/features/explore/exploreModel';

/**
 * Les claus d'AsyncStorage del tutorial (HU49, docs/redisseny/02-primer-cop.md). Cada una diu que
 * una part ja s'ha vist: les tres preguntes del primer cop, la capa de les quatre pestanyes (04B) i
 * la pista del Mapa.
 */
export const ONBOARDING_KEYS = {
  firstRun: 'talaia:primer-cop',
  tour: 'talaia:tour-pestanyes',
  mapHint: 'talaia:pista-mapa',
} as const;

export type OnboardingPart = keyof typeof ONBOARDING_KEYS;
export type OnboardingDone = Record<OnboardingPart, boolean>;

/** Les preguntes del primer cop: interessos, d'on surts i avisos. */
export const FIRST_RUN_STEPS = 3;

/** Si no es pot llegir l'emmagatzematge, es dona tot per vist: el tutorial no ha de bloquejar l'app. */
export const ALL_DONE: OnboardingDone = { firstRun: true, tour: true, mapHint: true };

/** Què s'ha vist, a partir del `multiGet` de les tres claus. */
export function readDone(pairs: readonly (readonly [string, string | null])[]): OnboardingDone {
  const stored = new Map(pairs);
  return {
    firstRun: stored.get(ONBOARDING_KEYS.firstRun) != null,
    tour: stored.get(ONBOARDING_KEYS.tour) != null,
    mapHint: stored.get(ONBOARDING_KEYS.mapHint) != null,
  };
}

/** «Salta» dona per vist tot el tutorial: després no surten ni 04B ni la pista del Mapa. */
export const SKIPPED: Partial<OnboardingDone> = ALL_DONE;

/** Perfil → Tutorial torna a ensenyar 04B, i la pista del Mapa hi tornarà a sortir. */
export const REPLAY: Partial<OnboardingDone> = { tour: false, mapHint: false };

/** La capa de les quatre pestanyes surt després de les preguntes, fins que es tanca. */
export const showTour = (done: OnboardingDone) => done.firstRun && !done.tour;

/** La pista del Mapa espera que es tanqui la capa de les pestanyes. */
export const showMapHint = (done: OnboardingDone) =>
  done.firstRun && !done.mapHint && !showTour(done);

/** Marca o desmarca un interès, i en conserva l'ordre en què s'han triat. */
export function toggleInterest(selected: readonly Interest[], interest: Interest): Interest[] {
  return selected.includes(interest)
    ? selected.filter((item) => item !== interest)
    : [...selected, interest];
}
