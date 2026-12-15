import { avaluaInsignies, type ObservacioInsignia } from '../insigniesRegles';

const obs = (nit: string, extra: Partial<ObservacioInsignia> = {}): ObservacioInsignia => ({
  nit,
  puntId: 'p',
  esdevenimentId: null,
  fenomenCodi: null,
  tipusCodi: null,
  ...extra,
});
const codis = (os: ObservacioInsignia[]) => avaluaInsignies(os).map((i) => i.codi);

test('compta punts i esdeveniments diferents en una mateixa nit', () => {
  const os = [
    obs('2026-01-03', { puntId: 'a', esdevenimentId: 'x' }),
    obs('2026-01-03', { puntId: 'b', esdevenimentId: 'y' }),
    obs('2026-01-03', { puntId: 'c', esdevenimentId: 'z' }),
  ];
  expect(codis(os)).toEqual(expect.arrayContaining(['gran_nit', 'marato_astronomica']));
  const insuficients = codis([
    os[0]!,
    os[0]!,
    os[1]!,
    obs('2026-01-04', { puntId: 'c', esdevenimentId: 'z' }),
  ]);
  expect(insuficients).not.toContain('gran_nit');
  expect(insuficients).not.toContain('marato_astronomica');
});

test('ratxes, any natural, anys de traspàs i observacions desordenades', () => {
  const dates = Array.from({ length: 12 }, (_, i) =>
    obs(`2027-${String(i + 1).padStart(2, '0')}-15`),
  );
  const result = avaluaInsignies(dates.reverse());
  expect(result).toEqual(
    expect.arrayContaining([
      { codi: 'cel_no_descansa', anyEdicio: null },
      { codi: 'any_sota_estrelles', anyEdicio: 2027 },
    ]),
  );
  expect(codis(dates.filter((o) => !o.nit.startsWith('2027-06')))).not.toContain('cel_no_descansa');
  expect(codis([obs('2024-02-29'), obs('2025-02-27')])).not.toContain('volta_sol');
  expect(codis([obs('2024-02-29'), obs('2025-02-28')])).toContain('volta_sol');
});

test('usa l’inici de la nit per a les estacions i les efemèrides', () => {
  expect(
    codis(['2027-01-10', '2027-04-10', '2027-07-10', '2027-10-10'].map((n) => obs(n))),
  ).toContain('quatre_estacions');
  expect(
    codis([
      obs('2027-12-31'),
      obs('2027-04-12'),
      obs('2027-06-30'),
      obs('2027-07-20'),
      obs('2027-10-10'),
    ]),
  ).toEqual(
    expect.arrayContaining([
      'cap_any',
      'primer_vol',
      'visitants_espai',
      'petit_pas',
      'setmana_espai',
    ]),
  );
  expect(codis([obs('2027-04-11'), obs('2027-10-11')])).not.toContain('primer_vol');
  expect(codis([obs('2027-04-11'), obs('2027-10-11')])).not.toContain('setmana_espai');
});

test('una nit que travessa un equinocci manté l’estació del migdia inicial', () => {
  const altres = ['2027-01-10', '2027-07-10', '2027-10-10'].map((nit) => obs(nit));
  // L'equinocci del 2027 és després del migdia local del 20 de març.
  expect(codis([...altres, obs('2027-03-20')])).not.toContain('quatre_estacions');
  expect(codis([...altres, obs('2027-03-21')])).toContain('quatre_estacions');
});

test('atorga una edició per cada any natural complet', () => {
  const dates = [2027, 2028].flatMap((year) =>
    Array.from({ length: 12 }, (_, i) => obs(`${year}-${String(i + 1).padStart(2, '0')}-15`)),
  );
  expect(avaluaInsignies(dates).filter((i) => i.codi === 'any_sota_estrelles')).toEqual([
    { codi: 'any_sota_estrelles', anyEdicio: 2027 },
    { codi: 'any_sota_estrelles', anyEdicio: 2028 },
  ]);
});

test('distingeix fenòmens, ocurrències i categories', () => {
  const event = (nit: string, fenomenCodi: string, tipusCodi: string) =>
    obs(nit, { fenomenCodi, tipusCodi, esdevenimentId: `${fenomenCodi}-${nit}` });
  const os = [
    event('2026-08-12', 'perseids', 'pluja_estels'),
    event('2027-08-12', 'perseids', 'pluja_estels'),
    event('2028-08-12', 'perseids', 'pluja_estels'),
    event('2026-12-12', 'geminids', 'pluja_estels'),
    event('2026-04-20', 'lirids', 'pluja_estels'),
    event('2026-01-01', 'lluna-plena', 'fase_llunar'),
    event('2026-01-14', 'lluna-nova', 'fase_llunar'),
    event('2026-03-01', 'eclipsi-a', 'eclipsi_solar'),
    event('2026-04-01', 'eclipsi-b', 'eclipsi_llunar'),
    event('2026-06-01', 'conjuncio', 'conjuncio'),
    event('2026-07-01', 'superlluna', 'superlluna'),
  ];
  expect(codis(os)).toEqual(
    expect.arrayContaining([
      'tres_pluges',
      'perseids',
      'dues_cares_lluna',
      'doble_eclipsi',
      'seguint_rastre',
      'primera_pluja',
      'primera_fase_llunar',
      'primera_conjuncio',
      'primera_superlluna',
      'primer_eclipsi_llunar',
      'primer_eclipsi_solar',
    ]),
  );
  expect(codis([os[0]!, os[1]!])).not.toContain('tres_pluges');
});

test('una superlluna plena compta com a lluna plena, però encara cal la lluna nova', () => {
  const superlluna = obs('2026-12-24', { fenomenCodi: 'superlluna-plena' });
  const nova = obs('2027-01-07', { fenomenCodi: 'lluna-nova' });
  expect(codis([superlluna, nova])).toContain('dues_cares_lluna');
  expect(codis([superlluna])).not.toContain('dues_cares_lluna');
});

test('seguir un fenomen exigeix observacions en tres anys diferents', () => {
  const fenomen = (nit: string, fenomenCodi = 'lluna-nova') => obs(nit, { fenomenCodi });
  const dues = [fenomen('2026-12-09'), fenomen('2027-01-07')];
  expect(codis([...dues, fenomen('2027-02-06')])).not.toContain('seguint_rastre');
  expect(codis([...dues, fenomen('2028-01-01', 'lluna-plena')])).not.toContain('seguint_rastre');
  expect(codis([...dues, fenomen('2028-01-01')])).toContain('seguint_rastre');
});
