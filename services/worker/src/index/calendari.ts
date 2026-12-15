/**
 * Les pluges d'estels i els eclipsis del calendari que necessita l'índex per fenomen (ADR-0041):
 * sense una pluja activa amb radiant, la pluja d'estels dona 0; sense un eclipsi en curs, l'eclipsi
 * dona 0. Només els esdeveniments publicats i rellevants per a Catalunya, com `/esdeveniments`.
 */
import type { DB } from '@talaia/db';
import { aEsdevenimentsIndex, TIPUS_CALENDARI_INDEX, type EsdevenimentsIndex } from '@talaia/index';
import type { Kysely } from 'kysely';

// La conversió de les files és a `@talaia/index`: també la fa servir l'API (TG-341).
export { aEsdevenimentsIndex, type EsdevenimentsIndex };

export type CalendariIndex = {
  /** Els que se solapen amb `[desDe, finsA]`. */
  esdevenimentsActius(desDe: Date, finsA: Date): Promise<EsdevenimentsIndex>;
};

export function createKyselyCalendariIndex(db: Kysely<DB>): CalendariIndex {
  return {
    async esdevenimentsActius(desDe, finsA) {
      const files = await db
        .selectFrom('esdevenimentsAstronomics as e')
        .innerJoin('fenomensAstronomics as f', 'f.codi', 'e.fenomenCodi')
        .select(['f.tipusCodi as tipus', 'e.inici', 'e.fi', 'e.maxim', 'e.zhr', 'e.radiantMaxim'])
        .where('f.tipusCodi', 'in', [...TIPUS_CALENDARI_INDEX])
        .where('e.publicat', '=', true)
        .where('e.rellevantCatalunya', '=', true)
        .where('e.inici', '<=', finsA)
        .where('e.fi', '>=', desDe)
        .orderBy('e.inici')
        .execute();
      return aEsdevenimentsIndex(files);
    },
  };
}
