import i18n from '@/core/i18n';

import { backLabel, type OriginKey, parseOrigin } from '../origin';

const EXPECTED: Record<OriginKey, string> = {
  resultats: 'Resultats',
  mapa: 'Mapa',
  miradors: 'Punts favorits',
  plans: 'Els meus plans',
  explora: 'Explora',
  pla: 'El pla',
  // Una notificació obre la fitxa sobre Explora (`useOpenNotifiedPoint`), i l'enrere hi torna.
  avis: 'Explora',
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

it.each(Object.entries(EXPECTED))('«%s» torna a «%s»', (origin, label) => {
  expect(backLabel(origin as OriginKey, i18n.t)).toBe(label);
});

it('només accepta els orígens coneguts: un valor estrany és com no tenir-ne', () => {
  for (const origin of Object.keys(EXPECTED)) expect(parseOrigin(origin)).toBe(origin);
  expect(parseOrigin(undefined)).toBeUndefined();
  expect(parseOrigin('perfil')).toBeUndefined();
  expect(parseOrigin(['mapa'])).toBeUndefined();
});

it.each(['es', 'en'])('en %s, cap origen no queda sense text', async (language) => {
  await i18n.changeLanguage(language);
  for (const origin of Object.keys(EXPECTED) as OriginKey[]) {
    const label = backLabel(origin, i18n.t);
    expect(label).not.toBe('');
    expect(label).not.toContain('.');
  }
  await i18n.changeLanguage('ca');
});
