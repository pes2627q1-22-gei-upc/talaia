import type { createDb } from '@talaia/db';

type Db = ReturnType<typeof createDb>;

/** Què és un perfil per a un pla compartit (HU50, ADR-0044). */
export type RolAlPla = 'creador' | 'participant';

/**
 * Les regles d'accés del xat d'un pla (ADR-0044): el creador i els participants hi entren, i per a
 * qualsevol altre el pla no existeix (`null`, que l'API respon amb un 404 i no amb un 403). Només el
 * creador veu el codi i edita o esborra el pla. RLS no hi ajuda: l'API entra amb `DATABASE_URL`, i
 * per això cada ruta del xat ha de passar per aquí amb el perfil del JWT.
 */
export async function rolAlPla(db: Db, perfilId: string, plaId: string): Promise<RolAlPla | null> {
  const fila = await db
    .selectFrom('plans as pl')
    .leftJoin('plansParticipants as pp', (join) =>
      join.onRef('pp.plaId', '=', 'pl.id').on('pp.perfilId', '=', perfilId),
    )
    .select(['pl.perfilId as creadorId', 'pp.perfilId as participantId'])
    .where('pl.id', '=', plaId)
    .executeTakeFirst();
  if (!fila) return null;
  if (fila.creadorId === perfilId) return 'creador';
  return fila.participantId === perfilId ? 'participant' : null;
}
