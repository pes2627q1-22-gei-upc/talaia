import type { createDb } from '@talaia/db';
import { aEsdevenimentsIndex, TIPUS_CALENDARI_INDEX } from '@talaia/index';

import type { EsdevenimentsActius } from './visibilitatService';

type Db = ReturnType<typeof createDb>;

/**
 * Les pluges d'estels i els eclipsis publicats i rellevants per a Catalunya, la mateixa consulta
 * que fa el worker (`index/calendari.ts`): l'índex d'un lloc qualsevol amb aquests fenòmens els
 * necessita (ADR-0041, TG-341).
 */
export function createCalendariRepository(db: Db): { esdevenimentsActius: EsdevenimentsActius } {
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
