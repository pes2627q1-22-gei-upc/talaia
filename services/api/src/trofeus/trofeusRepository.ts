import type { createDb } from '@talaia/db';
import { sql } from 'kysely';

type Db = ReturnType<typeof createDb>;

export type ProgresTrofeu = { familiaCodi: string; progres: number };
export type NivellTrofeu = { familiaCodi: string; nivell: number; objectiu: number };
export type TrofeuNou = { familiaCodi: string; nivell: number };

/** Consultes executades amb la transacció que ja ha bloquejat el perfil. */
export function createTrofeusRepository(conn: Db) {
  return {
    async progres(perfilId: string): Promise<ProgresTrofeu[]> {
      // Una ocurrència compta una sola vegada per categoria. La diversitat només inclou
      // els codis de la col·lecció fixa, encara que el catàleg astronòmic creixi.
      const resultat = await sql<{ familiaCodi: string; progres: string }>`
        with observacions as (
          -- El lloc és el punt o el mirador personal (TG-321): els dos compten per a «explorador»
          -- i «habitual», i un uuid no es repeteix entre les dues taules.
          select id, coalesce(punt_id, mirador_id) as lloc_id, esdeveniment_id, nit
          from public.registres_observacio where perfil_id = ${perfilId}
        ), events as (
          select o.esdeveniment_id, e.fenomen_codi, f.tipus_codi
          from observacions o
          join public.esdeveniments_astronomics e on e.codi = o.esdeveniment_id
          join public.fenomens_astronomics f on f.codi = e.fenomen_codi
        )
        select f.codi as familia_codi,
          case f.codi
            when 'observador' then (select count(*) from observacions)
            when 'explorador' then (select count(distinct lloc_id) from observacions)
            when 'habitual' then (select coalesce(max(total), 0) from
              (select count(*) as total from observacions group by lloc_id) per_lloc)
            when 'mesos_any' then (select count(distinct extract(month from nit)) from observacions)
            when 'diversitat_fenomens' then (select count(distinct e.fenomen_codi)
              from events e join public.colleccio_trofeus_fenomens c on c.fenomen_codi = e.fenomen_codi)
            when 'colleccionador' then (select count(distinct tipus_codi) from events)
            else (select count(distinct esdeveniment_id) from events where tipus_codi = f.tipus_fenomen_codi)
          end as progres
        from public.families_trofeus f
      `.execute(conn);
      return resultat.rows.map((fila) => ({ ...fila, progres: Number(fila.progres) }));
    },
    nivells(): Promise<NivellTrofeu[]> {
      return conn.selectFrom('nivellsTrofeus').selectAll().execute();
    },
    families() {
      return conn.selectFrom('familiesTrofeus').selectAll().orderBy('codi').execute();
    },
    assolits(perfilId: string): Promise<TrofeuNou[]> {
      return conn
        .selectFrom('trofeusAssolits')
        .select(['familiaCodi', 'nivell'])
        .where('perfilId', '=', perfilId)
        .execute();
    },
    async atorga(perfilId: string, nivells: TrofeuNou[]): Promise<TrofeuNou[]> {
      if (nivells.length === 0) return [];
      return conn
        .insertInto('trofeusAssolits')
        .values(nivells.map((nivell) => ({ perfilId, ...nivell })))
        .onConflict((oc) => oc.columns(['perfilId', 'familiaCodi', 'nivell']).doNothing())
        .returning(['familiaCodi', 'nivell'])
        .execute();
    },
  };
}
