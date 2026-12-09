import type { createDb } from '@talaia/db';
import { sql } from 'kysely';
import type { InsigniaNova } from '@talaia/shared';
import type { ObservacioInsignia } from './insigniesRegles';

type Db = ReturnType<typeof createDb>;

export function createInsigniesRepository(conn: Db) {
  return {
    async observacions(perfilId: string): Promise<ObservacioInsignia[]> {
      const { rows } = await sql<ObservacioInsignia>`
        -- punt_id és el lloc: el punt o el mirador personal (TG-321).
        select r.nit::text as nit, coalesce(r.punt_id, r.mirador_id) as punt_id, r.esdeveniment_id,
          e.fenomen_codi, f.tipus_codi
        from public.registres_observacio r
        left join public.esdeveniments_astronomics e on e.codi = r.esdeveniment_id
        left join public.fenomens_astronomics f on f.codi = e.fenomen_codi
        where r.perfil_id = ${perfilId}
      `.execute(conn);
      return rows;
    },
    async atorga(perfilId: string, insignies: InsigniaNova[]): Promise<InsigniaNova[]> {
      if (insignies.length === 0) return [];
      const files = await conn
        .insertInto('insigniesAssolides')
        .values(
          insignies.map(({ codi, anyEdicio }) => ({ perfilId, insigniaCodi: codi, anyEdicio })),
        )
        .onConflict((oc) => oc.columns(['perfilId', 'insigniaCodi', 'anyEdicio']).doNothing())
        .returning(['insigniaCodi', 'anyEdicio'])
        .execute();
      return files.map(({ insigniaCodi, anyEdicio }) => ({ codi: insigniaCodi, anyEdicio }));
    },
  };
}
