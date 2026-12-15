import type { CondicionsPunt } from '@talaia/shared';

import i18n from '@/core/i18n';
import { factorRows } from '@/features/point/factorRows';

import { pointConditions } from '../pointConditions';

const conditions: CondicionsPunt = {
  nuvols: 0.95,
  foscor: 0.6,
  lluna: 1,
  humitat: 0.85,
  deDia: true,
  foscorEstimada: true,
  humitatCorregida: true,
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

it('presenta els mateixos factors que la fitxa, també de dia, amb les notes', () => {
  const result = pointConditions(conditions, i18n.t)!;
  expect(result.rows).toEqual(factorRows(conditions, conditions, i18n.t));
  expect(result.rows.map(({ key, value, level }) => [key, value, level])).toEqual([
    ['nuvols', 95, 'ras'],
    ['foscor', 60, 'jus'],
    ['lluna', 100, 'ras'],
    ['humitat', 85, 'jus'],
  ]);
  expect(result.rows[1]?.hint).toBe(i18n.t('point.darknessEstimated'));
  expect(result.rows[3]?.note).toBe(i18n.t('point.humidityCorrected'));
  expect(result.humidityUnavailable).toBe(false);
});

it('no inventa valors quan falten les condicions o la humitat', () => {
  expect(pointConditions(null, i18n.t)).toBeNull();
  const result = pointConditions({ ...conditions, humitat: null }, i18n.t)!;
  expect(result.humidityUnavailable).toBe(true);
  expect(result.rows.map(({ key }) => key)).not.toContain('humitat');
});
