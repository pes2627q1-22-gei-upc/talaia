/**
 * Índex per fenomen (HU47, TG-272, ADR-0041, que concreta l'ADR-0027 sobre la v2). Codi pur: rep
 * el mateix que la fórmula v2 (previsió, efemèrides, SQM, perfil d'horitzó i biaix de la humitat)
 * més el lloc i, per als objectius d'esdeveniment, les pluges i els eclipsis actius.
 *
 *   índex(objectiu) = 100 × N × C × Q × H        arrodonit a l'enter, de 0 a 100
 *
 * N núvols, C condició (si l'objectiu es pot veure), Q qualitat (com de bé es veu) i H humitat (la
 * de la v2, només als objectius de nit). Pesos i llindars: `FORMULA_OBJECTIUS`.
 */
import type {
  EfemeridesHora,
  FactorsObjectiu,
  IndexObjectiuHora,
  ObjectiuObservacio,
  PosicioAstre,
} from '@talaia/shared';
import {
  HorizonFromVector,
  MakeTime,
  Observer,
  RotateVector,
  Rotation_EQJ_HOR,
  SearchLocalSolarEclipse,
  Vector,
} from 'astronomy-engine';

import { estatLluna, posicioSol, type LlocObservacio } from './astronomia';
import {
  FORMULA_V2,
  calculaIndex,
  factorFoscor,
  factorHumitat,
  factorLluna,
  factorNuvols,
  factorSol,
  franjaDe,
  humitatAmbBiaix,
  type EntradaIndex,
} from './formula';
import { alcadaAparent, amagatPelRelleu, horitzoA } from './horitzo';

/** Pesos i llindars de l'índex per fenomen (ADR-0041). */
export const FORMULA_OBJECTIUS = {
  constellacions: { base: 0.4, pesFoscor: 0.3, pesLluna: 0.3 },
  viaLactia: {
    /** Sol: 1 amb foscor astronòmica, 0,5 en el crepuscle astronòmic, 0 abans. */
    sol: { nit: 1, astronomic: 0.5, nautic: 0, civil: 0, dia: 0 },
    /** Foscor: 0 amb SQM 19,5 o menys, 1 amb 21,5 o més. */
    sqm: { min: 19.5, rang: 2 },
    /** La Lluna l'esborra del tot ja a 10° d'alçada. */
    llunaAlcadaPlena: 10,
    /** Sense el centre galàctic sobre l'horitzó del punt, la banda d'hivern, més feble. */
    senseCentre: 0.5,
    /** Centre galàctic (Sagitari A*), J2000, en graus. */
    centre: { ra: 266.4168, dec: -29.0078 },
  },
  pluja: {
    pesFoscor: 0.6,
    pesLluna: 0.4,
    /**
     * Activitat: `10^(−pendent · dies)`, on `dies` és la distància al màxim menys `marge`. La nit
     * del màxim compta sencera (molts màxims del calendari tenen precisió de dia i el pic dura
     * hores); cada dia més enllà la taxa es divideix per 2 (10^0,3).
     */
    activitat: { pendent: 0.3, margeDies: 0.5 },
    /** ZHR a partir de la qual la pluja val del tot: les grans (Gemínides, Perseides, Quadràntides). */
    zhrPlena: 100,
  },
  posta: {
    /** Semidiàmetre del Sol: la posta és quan la vora de dalt toca l'horitzó. */
    semidiametreSol: 0.2666,
    /** Alçada de la carena a partir de la qual la posta val la meitat. */
    horitzoMaxim: 10,
    minimHoritzo: 0.5,
    /** Cada quants minuts es mira on és el Sol dins de l'hora. */
    pasMin: 5,
    /**
     * Alçada geomètrica del Sol per sobre de la qual no hi ha posta ni sortida: una carena alta
     * al sud (Rasos de Peguera, ~31°) pot tapar el Sol al migdia de l'hivern, i això no és una
     * posta.
     */
    solMaxim: 15,
  },
  eclipsi: { pasMin: 10 },
} as const;

/**
 * Una pluja d'estels del calendari: la finestra d'activitat (`inici`–`fi`), el `maxim`, la `zhr`
 * del màxim i el `radiant_maxim` (graus J2000).
 */
export type PlujaActiva = {
  inici: string;
  fi: string;
  maxim: string;
  zhr: number;
  radiant: { ra: number; dec: number };
};

/** Un eclipsi del calendari. `obscuracio` (0–1): la part del Sol tapada al lloc (només solar). */
export type EclipsiActiu = {
  tipus: 'solar' | 'lunar';
  inici: string;
  fi: string;
  obscuracio?: number;
};

export type EntradaIndexObjectiu = EntradaIndex & {
  lloc: LlocObservacio;
  /** Les pluges del calendari que poden estar actives aquella hora. Sense, la pluja dona 0. */
  pluges?: readonly PlujaActiva[];
  /** Els eclipsis del calendari. Sense, l'eclipsi dona 0. */
  eclipsis?: readonly EclipsiActiu[];
};

const HORA_MS = 3_600_000;
const RAD = Math.PI / 180;
/** A [0, 1]; un valor que no és finit (`NaN` d'una data invàlida) compta com a 0. */
const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
const dues = (x: number): number => Math.round(x * 100) / 100;
const iso = (ms: number): string => new Date(ms).toISOString();

/** Alçada i azimut geomètrics d'un punt fix del cel (J2000, graus) des d'un lloc en un instant. */
export function posicioJ2000(
  lloc: LlocObservacio,
  hora: string,
  { ra, dec }: { ra: number; dec: number },
): PosicioAstre {
  const temps = MakeTime(new Date(hora));
  const rotacio = Rotation_EQJ_HOR(temps, new Observer(lloc.lat, lloc.lon, lloc.altitud ?? 0));
  const vector = new Vector(
    Math.cos(dec * RAD) * Math.cos(ra * RAD),
    Math.cos(dec * RAD) * Math.sin(ra * RAD),
    Math.sin(dec * RAD),
    temps,
  );
  // Una opció de refracció falsa vol dir alçada geomètrica, com la del Sol i la Lluna.
  const { lat, lon } = HorizonFromVector(RotateVector(rotacio, vector), '');
  return { alcada: lat, azimut: lon };
}

/** Si un astre és sobre l'horitzó del punt: el perfil si n'hi ha, i si no, l'horitzó astronòmic. */
function sobreHoritzo(posicio: PosicioAstre, horitzo: readonly number[] | null): boolean {
  if (posicio.alcada <= 0) return false;
  return !amagatPelRelleu(posicio, horitzo);
}

/** Els instants de l'hora que comença a `hora`, cada `pasMin` minuts, amb els dos extrems. */
function instantsDeLHora(hora: string, pasMin: number, desDe = 0, finsA = HORA_MS): number[] {
  const inici = Date.parse(hora);
  const instants: number[] = [];
  for (let t = desDe; t < finsA; t += pasMin * 60_000) instants.push(inici + t);
  instants.push(inici + finsA);
  return instants;
}

/** Les mateixes efemèrides que la v2: cel estrellat, sense cap canvi (ADR-0038). */
function celEstrellat(entrada: EntradaIndexObjectiu): IndexObjectiuHora {
  const v2 = calculaIndex(entrada);
  const { nuvols, sol, foscor, lluna, humitat = 1 } = v2.factors;
  return {
    objectiu: 'cel_estrellat',
    hora: v2.hora,
    valor: v2.valor,
    franja: v2.franja,
    foscorEstimada: v2.foscorEstimada,
    factors: {
      nuvols,
      condicio: sol,
      qualitat: dues(FORMULA_V2.pesFoscor * foscor + FORMULA_V2.pesLluna * lluna),
      humitat,
      sol,
      foscor,
      lluna,
    },
  };
}

type Parts = {
  nuvols: number;
  condicio: number;
  qualitat: number;
  humitat: number;
  foscorEstimada?: boolean;
  detalls?: Omit<FactorsObjectiu, 'nuvols' | 'condicio' | 'qualitat' | 'humitat'>;
};

function resultat(objectiu: ObjectiuObservacio, hora: string, parts: Parts): IndexObjectiuHora {
  const { nuvols, condicio, qualitat, humitat, foscorEstimada = false, detalls = {} } = parts;
  const valor = Math.round(clamp01(nuvols * condicio * qualitat * humitat) * 100);
  const arrodonits = Object.fromEntries(
    Object.entries(detalls).map(([clau, v]) => [clau, dues(v)]),
  );
  return {
    objectiu,
    hora,
    valor,
    franja: franjaDe(valor),
    foscorEstimada,
    factors: {
      nuvols: dues(nuvols),
      condicio: dues(condicio),
      qualitat: dues(qualitat),
      humitat: dues(humitat),
      ...arrodonits,
    },
  };
}

function constellacions(entrada: EntradaIndexObjectiu): IndexObjectiuHora {
  const { meteo, efemerides, sqm, horitzo = null, biaixHumitat = null } = entrada;
  const foscor = factorFoscor(sqm);
  const lluna = factorLluna(efemerides, horitzo);
  const sol = factorSol(efemerides);
  const { base, pesFoscor, pesLluna } = FORMULA_OBJECTIUS.constellacions;
  return resultat('constellacions', meteo.hora, {
    nuvols: factorNuvols(meteo),
    condicio: sol,
    qualitat: base + pesFoscor * foscor.valor + pesLluna * lluna,
    humitat: factorHumitat(humitatAmbBiaix(meteo.humitat, biaixHumitat)),
    foscorEstimada: foscor.estimada,
    detalls: { sol, foscor: foscor.valor, lluna },
  });
}

/** Lluna de la Via Làctia: l'esborra ja a 10°; amagada pel relleu, la meitat de llum (com la v2). */
function llunaViaLactia(efemerides: EfemeridesHora, horitzo: readonly number[] | null): number {
  const { alcada, fraccioIlluminada } = efemerides.lluna;
  if (alcada <= 0) return 1;
  const amagada = amagatPelRelleu(efemerides.lluna, horitzo);
  const llum =
    fraccioIlluminada *
    Math.min(1, alcada / FORMULA_OBJECTIUS.viaLactia.llunaAlcadaPlena) *
    (amagada ? FORMULA_V2.llunaAmagada : 1);
  return clamp01(1 - llum);
}

function viaLactia(entrada: EntradaIndexObjectiu): IndexObjectiuHora {
  const { meteo, efemerides, sqm, horitzo = null, biaixHumitat = null, lloc } = entrada;
  const v = FORMULA_OBJECTIUS.viaLactia;
  const sol = v.sol[efemerides.crepuscle];
  const centre = sobreHoritzo(posicioJ2000(lloc, efemerides.hora, v.centre), horitzo)
    ? 1
    : v.senseCentre;
  // Sense SQM, la foscor estimada de la v1 passada a SQM (0,6 → 19,9 mag/arcsec²).
  const sqmEfectiu = sqm ?? FORMULA_V2.sqm.min + FORMULA_V2.foscorEstimada * FORMULA_V2.sqm.rang;
  const foscor = clamp01((sqmEfectiu - v.sqm.min) / v.sqm.rang);
  const lluna = llunaViaLactia(efemerides, horitzo);
  return resultat('via_lactia', meteo.hora, {
    nuvols: factorNuvols(meteo),
    condicio: sol * centre,
    qualitat: foscor * lluna,
    humitat: factorHumitat(humitatAmbBiaix(meteo.humitat, biaixHumitat)),
    foscorEstimada: sqm === null,
    detalls: { sol, centreGalactic: centre, foscor, lluna },
  });
}

/** Activitat d'una pluja en un instant respecte del màxim (0–1): vegeu `FORMULA_OBJECTIUS.pluja`. */
export function activitatPluja(pluja: Pick<PlujaActiva, 'maxim'>, instant: number): number {
  const { pendent, margeDies } = FORMULA_OBJECTIUS.pluja.activitat;
  const dies = Math.abs(instant - Date.parse(pluja.maxim)) / (24 * HORA_MS);
  // Sense un màxim vàlid no se sap quan és activa: la pluja no compta (ADR-0041).
  if (!Number.isFinite(dies)) return 0;
  return 10 ** (-pendent * Math.max(0, dies - margeDies));
}

function plujaEstels(entrada: EntradaIndexObjectiu): IndexObjectiuHora {
  const {
    meteo,
    efemerides,
    sqm,
    horitzo = null,
    biaixHumitat = null,
    lloc,
    pluges = [],
  } = entrada;
  const instant = Date.parse(efemerides.hora);
  const { pesFoscor, pesLluna, zhrPlena } = FORMULA_OBJECTIUS.pluja;
  // La taxa visible relativa: el radiant (sinus de l'alçada), l'activitat respecte del màxim i la
  // ZHR. Amb dues pluges actives alhora, la que dona la taxa més alta.
  const actives = pluges
    .filter((p) => Date.parse(p.inici) <= instant && instant <= Date.parse(p.fi))
    .map((p) => {
      const alcada = posicioJ2000(lloc, efemerides.hora, p.radiant).alcada;
      const radiant = Math.max(0, Math.sin(alcada * RAD));
      const activitat = activitatPluja(p, instant);
      const zhr = clamp01(p.zhr / zhrPlena);
      return { taxa: radiant * activitat * zhr, radiant, activitat, zhr };
    });
  const millor = actives.reduce<(typeof actives)[number] | undefined>(
    (a, b) => (a && a.taxa >= b.taxa ? a : b),
    undefined,
  );
  const sol = factorSol(efemerides);
  const foscor = factorFoscor(sqm);
  const lluna = factorLluna(efemerides, horitzo);
  const { taxa, ...detallsPluja } = millor ?? { taxa: 0, radiant: 0, activitat: 0, zhr: 0 };
  return resultat('pluja_estels', meteo.hora, {
    nuvols: factorNuvols(meteo),
    condicio: millor ? sol : 0,
    qualitat: taxa * (pesFoscor * foscor.valor + pesLluna * lluna),
    humitat: factorHumitat(humitatAmbBiaix(meteo.humitat, biaixHumitat)),
    foscorEstimada: foscor.estimada,
    detalls: { sol, ...detallsPluja, foscor: foscor.valor, lluna },
  });
}

function eclipsi(entrada: EntradaIndexObjectiu): IndexObjectiuHora {
  const { meteo, efemerides, horitzo = null, lloc, eclipsis = [] } = entrada;
  const inici = Date.parse(efemerides.hora);
  let millor = 0;
  for (const e of eclipsis) {
    const desDe = Math.max(inici, Date.parse(e.inici));
    const finsA = Math.min(inici + HORA_MS, Date.parse(e.fi));
    if (desDe > finsA) continue;
    const visible = instantsDeLHora(iso(desDe), FORMULA_OBJECTIUS.eclipsi.pasMin, 0, finsA - desDe)
      .map(iso)
      .some((t) =>
        sobreHoritzo(e.tipus === 'solar' ? posicioSol(lloc, t) : estatLluna(lloc, t), horitzo),
      );
    if (visible) millor = Math.max(millor, e.tipus === 'solar' ? clamp01(e.obscuracio ?? 1) : 1);
  }
  return resultat('eclipsi', meteo.hora, {
    nuvols: factorNuvols(meteo),
    condicio: millor > 0 ? 1 : 0,
    qualitat: millor,
    humitat: 1,
    detalls: { obscuracio: millor },
  });
}

/** Núvols de la posta i la sortida: només els baixos la tapen; si plou, 0. */
function nuvolsPosta(entrada: EntradaIndexObjectiu): number {
  const { meteo } = entrada;
  if ((meteo.precipitacio ?? 0) > FORMULA_V2.plujaMm) return 0;
  if (meteo.nuvolsBaixos === null) return factorNuvols(meteo);
  return clamp01(1 - meteo.nuvolsBaixos / 100);
}

/**
 * Posta o sortida de sol: C = 1 si dins de l'hora la vora de dalt del Sol travessa el perfil
 * d'horitzó del punt (de baixada o de pujada) amb el Sol a `solMaxim` o menys, i Q baixa amb
 * l'alçada de la carena on ho fa.
 */
function postaOSortida(
  objectiu: 'posta_sol' | 'sortida_sol',
  entrada: EntradaIndexObjectiu,
): IndexObjectiuHora {
  const { meteo, efemerides, horitzo = null, lloc } = entrada;
  const p = FORMULA_OBJECTIUS.posta;
  const mostres = instantsDeLHora(efemerides.hora, p.pasMin).map((t) => {
    const sol = posicioSol(lloc, iso(t));
    const vora = alcadaAparent(sol.alcada) + p.semidiametreSol;
    const carena = horitzo === null ? 0 : horitzoA(horitzo, sol.azimut);
    return { marge: vora - carena, carena, alcada: sol.alcada, baix: sol.alcada <= p.solMaxim };
  });
  let carena: number | null = null;
  for (let i = 1; i < mostres.length && carena === null; i++) {
    const [abans, despres] = [mostres[i - 1], mostres[i]];
    if (!abans || !despres) continue;
    // El Sol ha de baixar per a la posta i pujar per a la sortida: si no, quan una carena és més
    // alta que el Sol, el Sol que puja s'hi amaga darrere i aquella hora també seria una «posta».
    const creua =
      objectiu === 'posta_sol'
        ? abans.marge > 0 && despres.marge <= 0 && despres.alcada < abans.alcada
        : abans.marge <= 0 && despres.marge > 0 && despres.alcada > abans.alcada;
    if (creua && abans.baix && despres.baix) carena = despres.carena;
  }
  const qualitat =
    carena === null
      ? 0
      : 1 - (1 - p.minimHoritzo) * Math.min(1, Math.max(0, carena) / p.horitzoMaxim);
  return resultat(objectiu, meteo.hora, {
    nuvols: nuvolsPosta(entrada),
    condicio: carena === null ? 0 : 1,
    qualitat,
    humitat: 1,
    detalls: carena === null ? {} : { horitzo: qualitat },
  });
}

/**
 * Un eclipsi del calendari vist des d'un lloc. El calendari porta els contactes globals; un eclipsi
 * solar es veu a cada lloc en una franja més curta i amb una obscuració diferent (ADR-0041). Amb
 * `SearchLocalSolarEclipse`, en torna l'inici i el final de la fase parcial al lloc i l'obscuració,
 * o `null` si el màxim local no cau dins dels contactes globals (des d'aquí no es veu). Un eclipsi
 * lunar es veu igual des de tot arreu on la Lluna és amunt: es torna tal qual.
 */
export function eclipsiAlLloc(lloc: LlocObservacio, eclipsi: EclipsiActiu): EclipsiActiu | null {
  if (eclipsi.tipus !== 'solar') return eclipsi;
  const inici = Date.parse(eclipsi.inici);
  const fi = Date.parse(eclipsi.fi);
  const local = SearchLocalSolarEclipse(
    MakeTime(new Date(inici - 24 * HORA_MS)),
    new Observer(lloc.lat, lloc.lon, lloc.altitud ?? 0),
  );
  const maxim = local.peak.time.date.getTime();
  if (maxim < inici || maxim > fi) return null;
  return {
    tipus: 'solar',
    inici: local.partial_begin.time.date.toISOString(),
    fi: local.partial_end.time.date.toISOString(),
    obscuracio: Math.round(local.obscuration * 1000) / 1000,
  };
}

/** L'índex d'un objectiu en un lloc i una hora (ADR-0041). */
export function calculaIndexObjectiu(
  objectiu: ObjectiuObservacio,
  entrada: EntradaIndexObjectiu,
): IndexObjectiuHora {
  if (Date.parse(entrada.meteo.hora) !== Date.parse(entrada.efemerides.hora)) {
    throw new RangeError(
      `La previsió (${entrada.meteo.hora}) i les efemèrides (${entrada.efemerides.hora}) no són de la mateixa hora`,
    );
  }
  switch (objectiu) {
    case 'cel_estrellat':
      return celEstrellat(entrada);
    case 'constellacions':
      return constellacions(entrada);
    case 'via_lactia':
      return viaLactia(entrada);
    case 'pluja_estels':
      return plujaEstels(entrada);
    case 'eclipsi':
      return eclipsi(entrada);
    case 'posta_sol':
    case 'sortida_sol':
      return postaOSortida(objectiu, entrada);
  }
}

/** Tots els objectius, en l'ordre d'`ObjectiuObservacio`. */
export const OBJECTIUS: readonly ObjectiuObservacio[] = [
  'pluja_estels',
  'eclipsi',
  'via_lactia',
  'posta_sol',
  'sortida_sol',
  'cel_estrellat',
  'constellacions',
];
