import type { FactorsIndex } from '@talaia/shared';
import type { TFunction } from 'i18next';

type Level = 'tap' | 'jus' | 'ras';
const factorLevel = (value: number): Level => (value < 40 ? 'tap' : value < 70 ? 'jus' : 'ras');
const humidityLevel = (value: number): Level =>
  value === 100 ? 'ras' : value >= 85 ? 'jus' : 'tap';

const FACTORS = [
  { key: 'nuvols', icon: 'cloud', label: 'clouds' },
  { key: 'foscor', icon: 'sparkle', label: 'darkness' },
  { key: 'lluna', icon: 'moon', label: 'moon' },
  { key: 'humitat', icon: 'drop', label: 'humidity' },
  { key: 'sol', icon: 'sun', label: 'sun' },
] as const;

/** Els mateixos factors i franges per a la fitxa i el resum del mapa. */
export function factorRows(
  factors: Partial<Record<keyof FactorsIndex, number | null>>,
  { foscorEstimada = false, humitatCorregida = false } = {},
  t: TFunction,
) {
  return FACTORS.flatMap(({ key, icon, label }) => {
    const raw = factors[key];
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return [];
    const value = Math.round(Math.min(1, Math.max(0, raw)) * 100);
    if (key === 'sol' && value === 100) return [];
    const level = key === 'humitat' ? humidityLevel(value) : factorLevel(value);
    const hint =
      key === 'foscor' && foscorEstimada
        ? t('point.darknessEstimated')
        : key === 'sol'
          ? t('point.factorHints.sol')
          : key === 'lluna' && value === 100
            ? t('point.factorHints.lluna.none')
            : key === 'humitat'
              ? t(
                  value === 100
                    ? 'point.factorHints.humitat.none'
                    : 'point.factorHints.humitat.some',
                )
              : t(`point.factorHints.${key}.${level}`);
    const note = key === 'humitat' && humitatCorregida ? t('point.humidityCorrected') : undefined;
    return [{ key, icon, label: t(`point.${label}`), hint, note, value, level }];
  });
}
