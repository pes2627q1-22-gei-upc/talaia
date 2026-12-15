import { EFECTES_AVIS_RUTA } from '@talaia/shared';

import ca from '@/core/i18n/locales/ca.json';
import en from '@/core/i18n/locales/en.json';
import es from '@/core/i18n/locales/es.json';

import { routeAlertEffectKey } from '../routeAlertEffect';

it('resol els efectes coneguts a textos disponibles en els tres idiomes', () => {
  for (const effect of EFECTES_AVIS_RUTA) {
    const key = routeAlertEffectKey(effect).split('.').at(-1)!;
    for (const locale of [ca, es, en]) {
      expect(locale.point.routeAlertEffect).toHaveProperty(key, expect.any(String));
    }
  }
  expect(routeAlertEffectKey('DETOUR')).toBe('point.routeAlertEffect.detour');
  expect(routeAlertEffectKey('NO_SERVICE')).toBe('point.routeAlertEffect.noService');
});

it('utilitza la mateixa clau genèrica per als efectes desconeguts o nous', () => {
  expect(routeAlertEffectKey('UNKNOWN_EFFECT')).toBe('point.routeAlertEffect.generic');
  expect(routeAlertEffectKey('OTHER_EFFECT')).toBe('point.routeAlertEffect.generic');
  expect(routeAlertEffectKey('FUTURE_EFFECT')).toBe('point.routeAlertEffect.generic');
  expect(routeAlertEffectKey('toString')).toBe('point.routeAlertEffect.generic');
});
