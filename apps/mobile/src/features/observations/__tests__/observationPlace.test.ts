import { observationPlace } from '../observationPlace';

describe('observationPlace', () => {
  it('torna el punt, amb el municipi', () => {
    expect(
      observationPlace({
        punt: {
          id: 'p1',
          nom: 'Turó de l’Home',
          municipi: 'Fogars de Montclús',
          publicat: true,
        },
        mirador: null,
      }),
    ).toEqual({ id: 'p1', nom: 'Turó de l’Home', municipi: 'Fogars de Montclús' });
  });

  it('torna el mirador personal, sense municipi, encara que estigui esborrat', () => {
    expect(
      observationPlace({ punt: null, mirador: { id: 'm1', nom: 'Turó de casa', esborrat: true } }),
    ).toEqual({ id: 'm1', nom: 'Turó de casa', municipi: null });
  });
});
