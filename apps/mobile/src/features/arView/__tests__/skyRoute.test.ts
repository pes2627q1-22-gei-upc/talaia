import { router } from 'expo-router';

import { openSky, skyParamsForConstellation, skyParamsForEvent } from '../skyRoute';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const event = { id: 'perseids-2027', nom: 'Perseids' };

describe('paràmetres de «Apunta al cel» (TG-247)', () => {
  it('una constel·lació, pel codi IAU', () => {
    expect(skyParamsForConstellation('Ori')).toEqual({ objectiu: 'Ori' });
  });

  it('la Lluna', () => {
    expect(skyParamsForEvent({ ...event, objectiuCel: { tipus: 'lluna' } })).toEqual({
      objectiu: 'moon',
    });
  });

  it.each([
    ['mercuri', 'mercury'],
    ['venus', 'venus'],
    ['mart', 'mars'],
    ['jupiter', 'jupiter'],
    ['saturn', 'saturn'],
  ] as const)('el planeta %s és «%s» a la vista', (planeta, key) => {
    expect(skyParamsForEvent({ ...event, objectiuCel: { tipus: 'planeta', planeta } })).toEqual({
      objectiu: key,
    });
  });

  it('un radiant: l’id de l’esdeveniment, les coordenades com a text i el nom', () => {
    expect(
      skyParamsForEvent({
        ...event,
        objectiuCel: { tipus: 'radiant', ascensioRecta: 48.5, declinacio: 58 },
      }),
    ).toEqual({ objectiu: 'perseids-2027', ra: '48.5', dec: '58', nom: 'Perseids' });
  });

  it('sense objectiu (un eclipsi de Sol) o sense el detall encara, res', () => {
    expect(skyParamsForEvent({ ...event, objectiuCel: null })).toBeNull();
    expect(skyParamsForEvent(event)).toBeNull();
  });

  it('obre la vista a la ruta de la #258', () => {
    openSky({ objectiu: 'moon' });
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'moon' },
    });
  });
});
