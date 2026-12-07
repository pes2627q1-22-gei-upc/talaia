import { defaultNight, localDate, nightWindow, upcomingNight } from '../index/night';
import type { FilaEsdeveniment, PuntReferencia } from './esdevenimentsRepository';

const HORA_MS = 3_600_000;
const DIA_MS = 24 * HORA_MS;

export type ObjectiuUbicacio = 'pluja_estels' | 'eclipsi' | 'cel_estrellat';
export type FinestraUbicacio = { objectiu: ObjectiuUbicacio; desDe: Date; finsA: Date };
export type IndexUbicacio = PuntReferencia & {
  puntId: string;
  objectiu: ObjectiuUbicacio;
  hora: Date;
  valor: number;
};

type EventUbicacio = Pick<FilaEsdeveniment, 'tipus' | 'inici' | 'fi' | 'maxim' | 'precisio'>;

/** Finestra de la recomanació al llistat, independent de la nit del màxim d'una pluja llarga. */
export function finestraUbicacio(event: EventUbicacio, ara: Date): FinestraUbicacio | null {
  if (event.fi <= ara) return null;
  const objectiu: ObjectiuUbicacio =
    event.tipus === 'pluja_estels'
      ? 'pluja_estels'
      : event.tipus === 'eclipsi_solar' || event.tipus === 'eclipsi_llunar'
        ? 'eclipsi'
        : 'cel_estrellat';
  const precisio = event.precisio as { inici?: unknown; fi?: unknown } | null;
  const dia = precisio?.inici === 'dia' || precisio?.fi === 'dia';
  // 25 h cobreix un dia civil en el canvi d'hora de tardor.
  const llarga = event.fi.getTime() - event.inici.getTime() > DIA_MS + HORA_MS;
  let desDe = event.inici;
  let finsA = event.fi;

  if (dia && llarga) {
    const data = event.inici <= ara ? upcomingNight(ara) : localDate(event.inici);
    const nit = nightWindow(data);
    desDe = new Date(Math.max(nit.from.getTime(), event.inici.getTime()));
    finsA = new Date(Math.min(nit.to.getTime(), event.fi.getTime()));
  } else if (dia) {
    const data = event.maxim ? defaultNight(event.maxim) : localDate(event.inici);
    const nit = nightWindow(data);
    desDe = nit.from;
    finsA = nit.to;
  }

  desDe = new Date(Math.max(desDe.getTime(), ara.getTime()));
  return desDe < finsA ? { objectiu, desDe, finsA } : null;
}

/** Màxim positiu de les hores que se solapen amb la finestra; empat estable per id de punt. */
export function millorUbicacio(
  finestra: FinestraUbicacio,
  indexs: readonly IndexUbicacio[],
): PuntReferencia | undefined {
  let millor: IndexUbicacio | undefined;
  for (const index of indexs) {
    const hora = index.hora.getTime();
    if (
      index.objectiu !== finestra.objectiu ||
      !Number.isFinite(index.valor) ||
      index.valor <= 0 ||
      hora >= finestra.finsA.getTime() ||
      hora + HORA_MS <= finestra.desDe.getTime()
    )
      continue;
    if (
      !millor ||
      index.valor > millor.valor ||
      (index.valor === millor.valor && index.puntId < millor.puntId)
    ) {
      millor = index;
    }
  }
  if (!millor) return undefined;
  return {
    nom: millor.nom,
    latitud: millor.latitud,
    longitud: millor.longitud,
    textos: millor.textos,
  };
}
