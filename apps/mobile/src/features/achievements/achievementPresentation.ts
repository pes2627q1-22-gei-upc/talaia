type TrophyUnit = 'observations' | 'places' | 'categories' | 'months' | 'phenomena' | 'events';

const trophyUnits: Partial<Record<string, TrophyUnit>> = {
  observador: 'observations',
  habitual: 'observations',
  explorador: 'places',
  colleccionador: 'categories',
  mesos_any: 'months',
  diversitat_fenomens: 'phenomena',
};

export function trophyUnitKey(code: string): TrophyUnit {
  return trophyUnits[code] ?? 'events';
}
