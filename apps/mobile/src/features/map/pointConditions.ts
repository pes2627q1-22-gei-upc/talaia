import type { CondicionsPunt } from '@talaia/shared';
import type { TFunction } from 'i18next';

import { factorRows } from '@/features/point/factorRows';

/** Sense factors no s'inventa cap valor; la humitat absent té un estat propi. */
export function pointConditions(conditions: CondicionsPunt | null | undefined, t: TFunction) {
  if (!conditions) return null;
  const rows = factorRows(conditions, conditions, t);
  return {
    rows,
    humidityUnavailable: !rows.some(({ key }) => key === 'humitat'),
  };
}
