import type { createDb } from '@talaia/db';

export type FilaConstellacio = { codi: string; textos: unknown };
export type ConstellacionsRepository = {
  list(): Promise<FilaConstellacio[]>;
  find(codi: string): Promise<FilaConstellacio | undefined>;
};

export function createConstellacionsRepository(
  db: ReturnType<typeof createDb>,
): ConstellacionsRepository {
  return {
    list: () =>
      db.selectFrom('constellacions').select(['codi', 'textos']).orderBy('codi').execute(),
    find: (codi) =>
      db
        .selectFrom('constellacions')
        .select(['codi', 'textos'])
        .where('codi', '=', codi)
        .executeTakeFirst(),
  };
}
