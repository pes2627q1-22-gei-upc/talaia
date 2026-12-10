import { estacionsAny } from '@talaia/index';
import { nightWindow, type InsigniaNova } from '@talaia/shared';

export type ObservacioInsignia = {
  nit: string;
  /** El lloc: l'id del punt o del mirador personal (TG-321). */
  puntId: string;
  esdevenimentId: string | null;
  fenomenCodi: string | null;
  tipusCodi: string | null;
};

/** En un any no de traspàs, l'aniversari del 29 de febrer és el 28 de febrer. */
function seguentAny(nit: string): string {
  const [any, mes, dia] = nit.split('-').map(Number) as [number, number, number];
  const ultim = new Date(Date.UTC(any + 1, mes, 0)).getUTCDate();
  return `${any + 1}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, ultim)).padStart(2, '0')}`;
}

/** Calcula les condicions a partir de tot l'historial, independentment de l'ordre d'inserció. */
export function avaluaInsignies(observacions: ObservacioInsignia[]): InsigniaNova[] {
  const result: InsigniaNova[] = [];
  const add = (codi: string, condicio: boolean) => {
    if (condicio) result.push({ codi, anyEdicio: null });
  };
  const nits = [...new Set(observacions.map((o) => o.nit))].sort((a, b) => a.localeCompare(b));
  const mesos = [
    ...new Set(nits.map((n) => Number(n.slice(0, 4)) * 12 + Number(n.slice(5, 7)) - 1)),
  ].sort((a, b) => a - b);
  const perNit = new Map<string, ObservacioInsignia[]>();
  for (const o of observacions) perNit.set(o.nit, [...(perNit.get(o.nit) ?? []), o]);
  add(
    'gran_nit',
    [...perNit.values()].some((os) => new Set(os.map((o) => o.puntId)).size >= 3),
  );
  add(
    'marato_astronomica',
    [...perNit.values()].some(
      (os) => new Set(os.flatMap((o) => (o.esdevenimentId ? [o.esdevenimentId] : []))).size >= 3,
    ),
  );
  const estacions = new Map<number, readonly Date[]>();
  const estacio = (nit: string) => {
    const any = Number(nit.slice(0, 4));
    const limits = estacions.get(any) ?? estacionsAny(any);
    estacions.set(any, limits);
    const instant = nightWindow(nit).from;
    return instant < limits[0]! || instant >= limits[3]!
      ? 3
      : instant < limits[1]!
        ? 0
        : instant < limits[2]!
          ? 1
          : 2;
  };
  add('quatre_estacions', new Set(nits.map(estacio)).size === 4);
  add('volta_sol', nits.length > 1 && nits.at(-1)! >= seguentAny(nits[0]!));
  add(
    'cel_no_descansa',
    mesos.some((m, i) => i >= 11 && m - mesos[i - 11]! === 11),
  );
  const anys = new Map<number, Set<number>>();
  for (const m of mesos) {
    const any = Math.floor(m / 12);
    const set = anys.get(any) ?? new Set<number>();
    set.add(m % 12);
    anys.set(any, set);
  }
  for (const [any, set] of [...anys].sort(([a], [b]) => a - b)) {
    if (set.size === 12) result.push({ codi: 'any_sota_estrelles', anyEdicio: any });
  }
  const fenomens = new Set(observacions.flatMap((o) => (o.fenomenCodi ? [o.fenomenCodi] : [])));
  const tipus = new Set(observacions.flatMap((o) => (o.tipusCodi ? [o.tipusCodi] : [])));
  add(
    'tres_pluges',
    new Set(
      observacions.flatMap((o) =>
        o.tipusCodi === 'pluja_estels' && o.fenomenCodi ? [o.fenomenCodi] : [],
      ),
    ).size >= 3,
  );
  add('perseids', fenomens.has('perseids'));
  add(
    'dues_cares_lluna',
    (fenomens.has('lluna-plena') || fenomens.has('superlluna-plena')) && fenomens.has('lluna-nova'),
  );
  add('doble_eclipsi', tipus.has('eclipsi_solar') && tipus.has('eclipsi_llunar'));
  const anysFenomen = new Map<string, Set<string>>();
  for (const o of observacions)
    if (o.fenomenCodi) {
      const set = anysFenomen.get(o.fenomenCodi) ?? new Set<string>();
      set.add(o.nit.slice(0, 4));
      anysFenomen.set(o.fenomenCodi, set);
    }
  add(
    'seguint_rastre',
    [...anysFenomen.values()].some((s) => s.size >= 3),
  );
  for (const [codi, tipusCodi] of [
    ['primera_pluja', 'pluja_estels'],
    ['primera_fase_llunar', 'fase_llunar'],
    ['primera_conjuncio', 'conjuncio'],
    ['primera_superlluna', 'superlluna'],
    ['primer_eclipsi_llunar', 'eclipsi_llunar'],
    ['primer_eclipsi_solar', 'eclipsi_solar'],
  ])
    add(codi!, tipus.has(tipusCodi!));
  const dates = new Set(nits.map((n) => n.slice(5)));
  add('cap_any', dates.has('12-31'));
  add('primer_vol', dates.has('04-12'));
  add('visitants_espai', dates.has('06-30'));
  add('petit_pas', dates.has('07-20'));
  add(
    'setmana_espai',
    [...dates].some((d) => d >= '10-04' && d <= '10-10'),
  );
  return result;
}
