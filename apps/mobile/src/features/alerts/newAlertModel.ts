import type {
  Alerta,
  AlertaCanvis,
  AlertaNova,
  FranjaIndex,
  ParametresRecomanacions,
  Recomanacio,
} from '@talaia/shared';

import { TRAVEL } from '@/features/explore/exploreModel';

/** Índex mínim per avisar. Per defecte, 75 (mockup 11): ja és «cel ras». */
export const MIN_INDEX = { min: 0, max: 100, step: 5, initial: 75 } as const;

/** Franges de l'índex v1 (ADR-0018): 0–39 tapat, 40–69 justet, 70–100 cel ras. */
export const INDEX_BANDS = [
  { until: 40, color: 'tap' },
  { until: 70, color: 'jus' },
  { until: 100, color: 'ras' },
] as const satisfies readonly { until: number; color: FranjaIndex }[];

export function bandOf(index: number): FranjaIndex {
  return INDEX_BANDS.find((band) => index < band.until)?.color ?? 'ras';
}

/**
 * L'API desa la distància en km en línia recta (`distanciaMaxKm`, 1–200). El temps es converteix
 * com ho fa `/recomanacions` (TG-100): 60 km/h amb un desviament de ×1,3. 4 h → 185 km.
 *
 * És una còpia de `rutesEnLiniaRecta` (`services/api/src/recomanacions/rutes.ts`): si l'API canvia
 * l'estimació (Mobilicat, TG-135), cal canviar-la també aquí.
 */
export function travelToKm(minutes: number): number {
  return Math.max(1, Math.round(minutes / 1.3));
}

/** Hora per defecte de l'avís a una hora concreta (mockup 11: «El mateix dia a les 18:00»). */
export const DEFAULT_NOTIFY_HOUR = 18;

/**
 * El contrari de `travelToKm`, per ensenyar una alerta desada en temps de cotxe, arrodonit als
 * passos de 15 min de la barra.
 */
export function kmToTravel(km: number): number {
  const step = TRAVEL.step;
  return Math.min(TRAVEL.max, Math.max(TRAVEL.min, Math.round((km * 1.3) / step) * step));
}

/**
 * El cos del `PATCH` en editar una alerta (HU18): només els camps que el formulari ha canviat.
 *
 * La distància es compara en minuts de la barra (`travel`), no en km: la barra arrodoneix l'alerta
 * desada a passos de 15 min, i tornar-la a km canviaria la distància sense que l'usuari la toqui.
 */
export function alertChanges(saved: Alerta, form: AlertaNova, travel: number): AlertaCanvis {
  const changes: AlertaCanvis = {};
  if (form.objectiu !== saved.objectiu) changes.objectiu = form.objectiu;
  if (form.origen.lat !== saved.origen.lat || form.origen.lon !== saved.origen.lon) {
    changes.origen = form.origen;
  }
  if (travel !== kmToTravel(saved.distanciaMaxKm)) changes.distanciaMaxKm = form.distanciaMaxKm;
  if (form.indexMinim !== saved.indexMinim) changes.indexMinim = form.indexMinim;
  // Si el tipus canvia, van tots dos camps: així l'alerta desada en queda només amb un.
  const type = notifyTypeOf(form);
  if (type !== notifyTypeOf(saved)) {
    changes.avisaEnArribar = form.avisaEnArribar;
    changes.horaAvis = form.horaAvis;
  } else if (type === 'hour' && form.horaAvis !== saved.horaAvis) {
    changes.horaAvis = form.horaAvis;
  }
  return changes;
}

/**
 * Els dos tipus d'avís (TG-268), exclusius a l'app: a una hora concreta (`horaAvis`) o quan algun
 * punt arriba a l'índex mínim (`avisaEnArribar`).
 */
export const NOTIFY_TYPES = ['hour', 'reach'] as const;
export type NotifyType = (typeof NOTIFY_TYPES)[number];

/**
 * El tipus d'una alerta. L'API encara admet totes dues opcions alhora (TG-146): una alerta
 * d'abans amb totes dues avisa en arribar-hi (ADR-0033), i així es mostra.
 */
export function notifyTypeOf(alert: Pick<Alerta, 'avisaEnArribar'>): NotifyType {
  return alert.avisaEnArribar ? 'reach' : 'hour';
}

/**
 * Què diu el full en desar una alerta (HU48, TG-276): quants punts del rànquing de
 * `/recomanacions` ja arriben a l'índex mínim, i el millor. És el criteri del worker
 * (`services/worker/src/alertes/avaluacio.ts`): algun punt a `distanciaMaxKm` o menys en línia
 * recta amb una hora de la nit, de les que queden, amb índex ≥ mínim. La consulta porta un radi
 * una mica més gran (`reachQuery`) i aquí es retallen els punts al de l'alerta.
 *
 * `inRadius` és `false` si no hi ha cap punt dins del radi, i `withForecast`, si n'hi ha però
 * cap té índex.
 */
export function reachingPoints(
  punts: Recomanacio[],
  alert: Pick<AlertaNova, 'distanciaMaxKm' | 'indexMinim'>,
) {
  // L'API arrodoneix `distanciaKm` a 100 m i el worker compara els metres exactes: a la vora
  // del radi, el full pot comptar un punt de més (com a molt 50 m).
  const inRadius = punts.filter((punt) => punt.distanciaKm <= alert.distanciaMaxKm);
  // El rànquing va de millor a pitjor hora: el primer que hi arriba és el millor. Com el worker
  // (`avaluacio.ts`), un índex 0 no avisa mai, encara que el mínim sigui 0.
  const reaching = inRadius.filter((punt) => {
    const valor = punt.millorHora?.valor ?? 0;
    return valor > 0 && valor >= alert.indexMinim;
  });
  return {
    count: reaching.length,
    best: reaching[0] ?? null,
    inRadius: inRadius.length > 0,
    withForecast: inRadius.some((punt) => punt.millorHora !== null),
  };
}

/** Prou punts per comptar-los tots: dins del radi màxim d'una alerta n'hi ha menys. */
const REACH_LIMIT = 100;

/**
 * La consulta de `/recomanacions` amb les condicions d'una alerta (HU48). La nit i la franja, les
 * que tria l'API: la nit que toca, des de l'hora en curs.
 *
 * L'API només admet minuts enters i en treu el radi arrodonit a 100 m (`rutesEnLiniaRecta`), així
 * que els km desats no hi tornen exactes (1 km → 1 min → 0,8 km). Per això es demana un minut més
 * del que cal, que sempre cobreix el radi de l'alerta, i `reachingPoints` retalla la resta.
 */
export function reachQuery(
  alert: Pick<AlertaNova, 'objectiu' | 'origen' | 'distanciaMaxKm'>,
): ParametresRecomanacions {
  return {
    objectiu: alert.objectiu,
    origen: alert.origen,
    tempsMaxim: Math.ceil(alert.distanciaMaxKm * 1.3) + 1,
    limit: REACH_LIMIT,
  };
}
