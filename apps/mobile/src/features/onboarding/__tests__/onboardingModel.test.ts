import {
  ALL_DONE,
  ONBOARDING_KEYS,
  readDone,
  REPLAY,
  showMapHint,
  showTour,
  SKIPPED,
  toggleInterest,
} from '../onboardingModel';

const NOTHING = { firstRun: false, tour: false, mapHint: false };

describe('readDone', () => {
  it('una clau desada és una part vista; sense clau, no', () => {
    expect(
      readDone([
        [ONBOARDING_KEYS.firstRun, '1'],
        [ONBOARDING_KEYS.tour, null],
        [ONBOARDING_KEYS.mapHint, null],
      ]),
    ).toEqual({ firstRun: true, tour: false, mapHint: false });
    expect(readDone([])).toEqual(NOTHING);
  });
});

describe('què surt', () => {
  it('el primer cop, només les preguntes: ni la capa ni la pista', () => {
    expect(showTour(NOTHING)).toBe(false);
    expect(showMapHint(NOTHING)).toBe(false);
  });

  it('després de les preguntes, la capa; la pista del Mapa espera que es tanqui', () => {
    const afterQuestions = { ...NOTHING, firstRun: true };
    expect(showTour(afterQuestions)).toBe(true);
    expect(showMapHint(afterQuestions)).toBe(false);
    expect(showMapHint({ ...afterQuestions, tour: true })).toBe(true);
  });

  it('«Salta» ho dona tot per vist i no torna a sortir res', () => {
    const skipped = { ...NOTHING, ...SKIPPED };
    expect(skipped).toEqual(ALL_DONE);
    expect(showTour(skipped)).toBe(false);
    expect(showMapHint(skipped)).toBe(false);
  });

  it('Perfil → Tutorial torna a ensenyar la capa i, després, la pista', () => {
    const replay = { ...ALL_DONE, ...REPLAY };
    expect(showTour(replay)).toBe(true);
    expect(showMapHint({ ...replay, tour: true })).toBe(true);
  });
});

describe('toggleInterest', () => {
  it('afegeix al final el que es tria i treu el que ja hi era', () => {
    expect(toggleInterest(['lluna'], 'pluges')).toEqual(['lluna', 'pluges']);
    expect(toggleInterest(['lluna', 'pluges'], 'lluna')).toEqual(['pluges']);
  });
});
