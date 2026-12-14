import type { ConsultaRecomanacions, Esdeveniment, ObjectiuObservacio } from '@talaia/shared';
import type { TFunction } from 'i18next';

import { type CalendarFilter, eventDate, eventFilter } from '../calendar/calendarModel';

/** Els sis de la graella (mockup 02), en ordre. Constel·lacions va a part, en una fila ampla. */
export const GRID_GOALS = [
  'pluja_estels',
  'eclipsi',
  'via_lactia',
  'posta_sol',
  'sortida_sol',
  'cel_estrellat',
] as const satisfies readonly ObjectiuObservacio[];

/**
 * Encara «Aviat»: l'índex v1 no hi val (a la posta i a l'eclipsi solar dona 0) fins a l'ADR-0027.
 * Les constel·lacions, fins que hi hagi el catàleg i el mite (HU32–HU34, Sprint 3).
 */
export const SOON_GOALS: readonly ObjectiuObservacio[] = [
  'eclipsi',
  'posta_sol',
  'sortida_sol',
  'constellacions',
];

/** Temps màxim en cotxe, en minuts: de 30 min a 4 h, de 15 en 15. Per defecte, 2 h 30 min. */
export const TRAVEL = { min: 30, max: 240, step: 15, initial: 150 } as const;

/** Franja per defecte: de 22:00 a 06:00, el gruix de la nit fosca a la tardor. */
export const DEFAULT_RANGE = { from: 22, to: 6 } as const;
/**
 * La posta i la sortida queden fora de la franja de sempre: sense una franja triada, es busquen a
 * tota la nit, de les 12:00 a les 11:00 de l'endemà (TG-341).
 */
const SUN_RANGE = { from: 12, to: 11 } as const;
const SUN_GOALS: readonly ObjectiuObservacio[] = ['posta_sol', 'sortida_sol'];

/** Fins on arriba el calendari de «Tria el dia»: un any (els eclipsis s'anuncien amb mesos). */
export const CALENDAR_DAYS = 365;

/** Les hores de les rodes de la franja horària. */
export const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** Abans d'aquesta hora, «aquesta nit» és la que va començar ahir al vespre. */
const NIGHT_ENDS_AT = 6;

export const DAY_CHOICES = ['tonight', 'tomorrow', 'pick'] as const;
export type DayChoice = (typeof DAY_CHOICES)[number];

const pad = (n: number) => String(n).padStart(2, '0');

/** Data local (`YYYY-MM-DD`) de la nit en curs o de la que ve. */
export function nightOf(now: Date): string {
  const day = new Date(now);
  if (day.getHours() < NIGHT_ENDS_AT) day.setDate(day.getDate() - 1);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** Suma dies a una data `YYYY-MM-DD` (amb aritmètica UTC: cap canvi d'hora no hi interfereix). */
export function addDays(date: string, days: number): string {
  const utc = new Date(`${date}T12:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

/** Dia de la setmana d'una data `YYYY-MM-DD` (0 = diumenge) i el dia del mes. */
export function dayParts(date: string): { weekday: number; day: number } {
  const utc = new Date(`${date}T12:00:00Z`);
  return { weekday: utc.getUTCDay(), day: utc.getUTCDate() };
}

/** Una data `YYYY-MM-DD` ben formada: el `data` d'una ruta pot ser qualsevol text. */
export const isNightDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // `2026-02-30` té bon format però no existeix: o no es pot llegir o passa a un altre dia.
  const day = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
};

/** «dg. 13»: el dia de la setmana i el del mes d'una nit (la fitxa i el nou pla, TG-315). */
export function shortNight(t: TFunction, night: string): string {
  const { weekday, day } = dayParts(night);
  const weekdays = t('explore.weekdays', { returnObjects: true }) as string[];
  return t('explore.when.short', { weekday: weekdays[weekday], day });
}

export const formatHour = (hour: number) => `${pad(hour)}:00`;

/** Mou una hora endavant o enrere, donant la volta a mitjanit. */
export const stepHour = (hour: number, delta: number) => (((hour + delta) % 24) + 24) % 24;

/** Hores que dura la franja (si acaba l'endemà, passa de mitjanit). */
export const rangeHours = (from: number, to: number) => (to - from + 24) % 24;

export function travelParts(minutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/**
 * Coordenada amb 3 decimals (~100 m): per triar punts a hores de cotxe n'hi ha prou, i la posició
 * exacta de l'usuari no acaba a la URL ni als logs de l'API.
 */
export const roundCoord = (degrees: number) => Math.round(degrees * 1000) / 1000;

/**
 * Els objectius de «Què vols veure?» (pantalla 06) que es busquen per a una nit. L'eclipsi no hi és:
 * es busca amb l'esdeveniment del calendari i la seva finestra (TG-341).
 */
export const SEARCH_GOALS = [
  'cel_estrellat',
  'pluja_estels',
  'posta_sol',
  'sortida_sol',
  'via_lactia',
] as const satisfies readonly ObjectiuObservacio[];

/** Què li agrada mirar a l'usuari, tal com ho desa el primer cop (TG-300) a `talaia:interessos`. */
export const INTERESTS = [
  'pluges',
  'cel_estrellat',
  'lluna',
  'postes',
  'constellacions',
  'via_lactia',
] as const;
export type Interest = (typeof INTERESTS)[number];

export const isInterest = (value: unknown): value is Interest =>
  INTERESTS.includes(value as Interest);

const INTEREST_GOAL: Partial<Record<Interest, ObjectiuObservacio>> = {
  pluges: 'pluja_estels',
  cel_estrellat: 'cel_estrellat',
  via_lactia: 'via_lactia',
};

const INTEREST_EVENTS: Partial<Record<Interest, CalendarFilter>> = {
  pluges: 'meteor',
  lluna: 'moon',
};

/** L'objectiu de «Aquesta nit, a prop teu»: el primer interès que ja té rànquing, o el cel estrellat. */
export function defaultGoal(interests: readonly Interest[]): ObjectiuObservacio {
  for (const interest of interests) {
    const goal = INTEREST_GOAL[interest];
    if (goal) return goal;
  }
  return 'cel_estrellat';
}

/**
 * El pròxim eclipsi del calendari que encara no s'ha acabat, o `undefined`. «Què vols veure?»
 * n'ofereix l'objectiu només si n'hi ha un, i el busca amb la seva finestra (TG-341).
 */
export function nextEclipse(events: readonly Esdeveniment[], now: number) {
  return events
    .filter(
      (event) =>
        (event.tipus === 'eclipsi_solar' || event.tipus === 'eclipsi_llunar') &&
        Date.parse(event.fi) >= now,
    )
    .sort((a, b) => Date.parse(a.inici) - Date.parse(b.inici))[0];
}

/** Dies de «Aquesta setmana al cel», avui inclòs. */
export const WEEK_DAYS = 7;

/**
 * «Aquesta setmana al cel»: els fenòmens que no s'han acabat i són dels pròxims set dies, primer
 * els dels interessos de l'usuari (en el seu ordre) i després per data. Si no n'hi ha cap, el pròxim.
 */
export function weekEvents(
  events: readonly Esdeveniment[],
  interests: readonly Interest[],
  today: string,
  now: number,
): Esdeveniment[] {
  const upcoming = events
    .filter((event) => Date.parse(event.fi) >= now)
    .sort((a, b) => eventDate(a).localeCompare(eventDate(b)));
  const lastDay = addDays(today, WEEK_DAYS - 1);
  const week = upcoming.filter((event) => eventDate(event) <= lastDay);
  if (week.length === 0) return upcoming.slice(0, 1);
  const filters = interests.flatMap((interest) => INTEREST_EVENTS[interest] ?? []);
  const rank = (event: Esdeveniment) => {
    const position = filters.indexOf(eventFilter(event.tipus));
    return position === -1 ? filters.length : position;
  };
  // `sort` és estable: dins del mateix interès, es queda l'ordre per data.
  return week.sort((a, b) => rank(a) - rank(b));
}

/** El que es pot canviar a «Ajusta la cerca» (07B), a més de l'origen. */
export type SearchSettings = {
  night: string;
  range: { from: number; to: number };
  travel: number;
};

/** Els valors de sempre: aquesta nit, de 22:00 a 06:00 i 2 h 30 min en cotxe. */
export function defaultSettings(now: Date): SearchSettings {
  return { night: nightOf(now), range: { ...DEFAULT_RANGE }, travel: TRAVEL.initial };
}

/** Si els valors són els de sempre (per a «Tota la nit» i «Restableix»). */
export const isDefaultRange = ({ from, to }: SearchSettings['range']) =>
  from === DEFAULT_RANGE.from && to === DEFAULT_RANGE.to;

/** La consulta de `/recomanacions` per a un objectiu, des d'un origen i amb uns valors. */
export function buildRecommendationsQuery(
  objectiu: ObjectiuObservacio,
  { origin, night, range, travel }: SearchSettings & { origin: { lat: number; lon: number } },
): ConsultaRecomanacions {
  const { from, to } = SUN_GOALS.includes(objectiu) && isDefaultRange(range) ? SUN_RANGE : range;
  return {
    objectiu,
    origen: { lat: roundCoord(origin.lat), lon: roundCoord(origin.lon) },
    data: night,
    desDe: from,
    finsA: to,
    tempsMaxim: travel,
  };
}

/** La consulta com a paràmetres de la ruta de resultats (tot és text). */
export function recommendationsParams(query: ConsultaRecomanacions, place?: string) {
  return {
    objectiu: query.objectiu,
    lat: String(query.origen.lat),
    lon: String(query.origen.lon),
    data: query.data,
    desDe: String(query.desDe),
    finsA: String(query.finsA),
    tempsMaxim: String(query.tempsMaxim),
    // Només per a la capçalera del mapa («Des de Girona…»): no va a l'API.
    ...(place ? { lloc: place } : {}),
  };
}

/** Els valors d'una cerca a partir de la ruta de resultats; el que falti, el de sempre. */
export function settingsFromParams(
  params: Partial<Record<'data' | 'desDe' | 'finsA' | 'tempsMaxim', string>>,
  now: Date,
): SearchSettings {
  const defaults = defaultSettings(now);
  const hour = (value: string | undefined, fallback: number) => {
    const parsed = Number(value);
    return value && Number.isInteger(parsed) && parsed >= 0 && parsed < 24 ? parsed : fallback;
  };
  const travel = Number(params.tempsMaxim);
  return {
    night: params.data && /^\d{4}-\d{2}-\d{2}$/.test(params.data) ? params.data : defaults.night,
    range: {
      from: hour(params.desDe, defaults.range.from),
      to: hour(params.finsA, defaults.range.to),
    },
    travel: params.tempsMaxim && Number.isFinite(travel) ? travel : defaults.travel,
  };
}
