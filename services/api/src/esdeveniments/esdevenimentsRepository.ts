import { lat, lon, type createDb } from '@talaia/db';
import type { TipusFenomen } from '@talaia/shared';
import { TIPUS_FENOMEN } from './tipus';

type Db = ReturnType<typeof createDb>;

/**
 * El punt oficial que dona la ubicació de tots els esdeveniments d'Aprop (ADR-0026). Si no està
 * publicat, `/esdeveniments` respon 503: l'administració no el deixa retirar (TG-174).
 */
export const SLUG_PUNT_REFERENCIA = 'centre-observacio-univers';

export type FilaEsdeveniment = {
  codi: string;
  tipus: string;
  /** El codi del fenomen (`conjuncio-lluna-jupiter`, `perseids`). */
  fenomen: string;
  inici: Date;
  fi: Date;
  maxim: Date | null;
  precisio: unknown;
  textosFenomen: unknown;
  textosEsdeveniment: unknown;
  organitzacio: 'IMO' | 'NASA' | null;
  metodeCalcul: string | null;
  /** `{ ascensio_recta_graus, declinacio_graus }` (J2000) a les pluges d'estels que en tenen. */
  radiantMaxim: unknown;
};

export type PuntReferencia = {
  nom: string;
  latitud: number;
  longitud: number;
  textos?: unknown;
};

export type EsdevenimentsRepository = {
  list(inici: Date, fi: Date, tipus?: TipusFenomen): Promise<FilaEsdeveniment[]>;
  findPublicById(id: string): Promise<FilaEsdeveniment | undefined>;
  puntReferencia(): Promise<PuntReferencia | undefined>;
};

/**
 * Els esdeveniments que exposa l'API (`GET /esdeveniments` i `/esdeveniments/{id}`): rellevants per a
 * Catalunya, d'un fenomen publicable i d'un dels tipus del contracte. També la fan servir els plans
 * (TG-156), perquè un pla no pugui apuntar a un esdeveniment que `/esdeveniments/{id}` no retorna.
 */
export function esdevenimentsPublics(conn: Db) {
  return (
    conn
      .selectFrom('esdevenimentsAstronomics as e')
      .innerJoin('fenomensAstronomics as f', 'f.codi', 'e.fenomenCodi')
      .where('e.publicat', '=', true)
      .where('e.rellevantCatalunya', '=', true)
      .where('f.publicableCalendari', '=', true)
      // La taula interna és extensible; el contracte públic només exposa els tipus acordats.
      .where('f.tipusCodi', 'in', [...TIPUS_FENOMEN])
  );
}

/** Consultes del calendari i del punt oficial (ADR-0013 i ADR-0026). */
export function createEsdevenimentsRepository(db: Db): EsdevenimentsRepository {
  const publicEvents = () =>
    esdevenimentsPublics(db)
      .leftJoin('fontsAstronomiques as font', 'font.codi', 'e.fontCodi')
      .select([
        'e.codi',
        'f.tipusCodi as tipus',
        'e.fenomenCodi as fenomen',
        'e.inici',
        'e.fi',
        'e.maxim',
        'e.precisio',
        'f.textos as textosFenomen',
        'e.textos as textosEsdeveniment',
        'font.organitzacio',
        'e.metodeCalcul',
        'e.radiantMaxim',
      ]);

  return {
    async list(inici, fi, tipus) {
      let query = publicEvents().where('e.inici', '<', fi).where('e.fi', '>', inici);
      if (tipus) query = query.where('f.tipusCodi', '=', tipus);
      return query.orderBy('e.inici').orderBy('e.codi').execute();
    },
    async findPublicById(id) {
      return publicEvents().where('e.codi', '=', id).executeTakeFirst();
    },
    async puntReferencia() {
      const fila = await db
        .selectFrom('puntsObservacio as p')
        .select((eb) => [
          'p.nom',
          'p.textos',
          lon(eb.ref('p.ubicacio')).as('longitud'),
          lat(eb.ref('p.ubicacio')).as('latitud'),
        ])
        .where('p.slug', '=', SLUG_PUNT_REFERENCIA)
        .where('p.origen', '=', 'OFICIAL')
        .where('p.estat', '=', 'PUBLICAT')
        .executeTakeFirst();
      return fila ?? undefined;
    },
  };
}
