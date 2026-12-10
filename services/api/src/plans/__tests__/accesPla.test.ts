import { fakeDb } from '../../testing/fakeDb';
import { rolAlPla } from '../accesPla';

/**
 * Les regles d'accés del xat d'un pla (TG-302, ADR-0044) amb el fake de Kysely: la CI no té
 * Postgres. L'SQL que hi ha a sota es prova amb `supabase/tests/xat_plans.test.sql`.
 */
const JO = 'aaaaaaaa-0000-4000-8000-000000000001';
const ALTRA = 'aaaaaaaa-0000-4000-8000-000000000002';
const PLA = 'cccccccc-0000-4000-8000-000000000001';

it('busca el pla per id i només la fila de participant del perfil del JWT', async () => {
  const { db, queries } = fakeDb([]);
  await rolAlPla(db, JO, PLA);
  expect(queries[0]?.sql).toBe(
    'select "pl"."perfil_id" as "creador_id", "pp"."perfil_id" as "participant_id" ' +
      'from "plans" as "pl" ' +
      'left join "plans_participants" as "pp" on "pp"."pla_id" = "pl"."id" and "pp"."perfil_id" = $1 ' +
      'where "pl"."id" = $2',
  );
  expect(queries[0]?.parameters).toEqual([JO, PLA]);
});

it.each([
  ['el creador', [{ creador_id: JO, participant_id: null }], 'creador'],
  ['un participant', [{ creador_id: ALTRA, participant_id: JO }], 'participant'],
  [
    'qualsevol altre: el pla no existeix per a ell',
    [{ creador_id: ALTRA, participant_id: null }],
    null,
  ],
  ['un pla que no existeix', [], null],
] as const)('%s', async (_qui, rows, rol) => {
  const { db } = fakeDb([...rows]);
  await expect(rolAlPla(db, JO, PLA)).resolves.toBe(rol);
});
