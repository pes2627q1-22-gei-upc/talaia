import i18n from '@/core/i18n';

import { originBack, originTab, type OriginKey, parseOrigin } from '../origin';

/** «Enrere, to»; sense historial va a `fallback`, i la barra marca `tab`. */
const EXPECTED: Record<OriginKey, [to: string, fallback: string, tab: string]> = {
  resultats: ['Resultats', '/', '(explora)'],
  mapa: ['Mapa', '/mapa', 'mapa'],
  llista: ['Llista', '/mapa', 'mapa'],
  miradors: ['Els meus favorits', '/favorits', 'perfil'],
  explora: ['Explora', '/', '(explora)'],
  pla: ['El pla', '/plans', 'perfil'],
  // Una notificació obre la fitxa sobre Explora (`useOpenNotifiedPoint`), i l'enrere hi torna.
  avis: ['Explora', '/', '(explora)'],
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

it.each(Object.entries(EXPECTED))(
  '«%s» torna a «%s»; sense historial, a %s, i la barra marca %s',
  (origin, [to, fallback, tab]) => {
    expect(originBack(origin as OriginKey, i18n.t)).toEqual({ to, fallback });
    expect(originTab(origin as OriginKey)).toBe(tab);
  },
);

it('només accepta els orígens coneguts: un valor estrany és com no tenir-ne', () => {
  for (const origin of Object.keys(EXPECTED)) expect(parseOrigin(origin)).toBe(origin);
  expect(parseOrigin(undefined)).toBeUndefined();
  expect(parseOrigin('perfil')).toBeUndefined();
  expect(parseOrigin(['mapa'])).toBeUndefined();
});

it.each(['es', 'en'])('en %s, cap origen no queda sense text', async (language) => {
  await i18n.changeLanguage(language);
  for (const origin of Object.keys(EXPECTED) as OriginKey[]) {
    const { to } = originBack(origin, i18n.t);
    expect(to).not.toBe('');
    expect(to).not.toContain('.');
  }
  await i18n.changeLanguage('ca');
});
