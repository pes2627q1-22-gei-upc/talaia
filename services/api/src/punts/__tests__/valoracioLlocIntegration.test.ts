import { randomUUID } from 'node:crypto';
import { createDb } from '@talaia/db';
import { sql } from 'kysely';

import {
  createObservacionsRepository,
  type RegistreACrear,
} from '../../observacions/observacionsRepository';
import { createPuntsRepository } from '../puntsRepository';

// Requereix una base de prova aïllada amb les migracions i els seeds carregats (la de la TG-206).
const dbUrl = process.env.TG206_TEST_DATABASE_URL;
const integration = dbUrl ? describe : describe.skip;

integration('valoració del lloc amb PostgreSQL (TG-328)', () => {
  const db = createDb(dbUrl ?? 'postgresql://invalid');
  const users = [randomUUID(), randomUUID()] as const;
  const perfils = [randomUUID(), randomUUID()] as const;
  const mirador = randomUUID();
  let punt: string;
  let altrePunt: string;

  beforeAll(async () => {
    for (const i of [0, 1] as const) {
      await sql`insert into auth.users(id) values (${users[i]})`.execute(db);
      await sql`insert into public.perfils(id, auth_user_id) values (${perfils[i]}, ${users[i]})`.execute(
        db,
      );
    }
    await sql`insert into public.miradors_personals(id, perfil_id, nom) values (${mirador}, ${perfils[0]}, 'Casa')`.execute(
      db,
    );
    const punts = await db.selectFrom('puntsObservacio').select('id').orderBy('id').execute();
    punt = punts[0]!.id;
    altrePunt = punts[1]!.id;
  });

  afterAll(async () => {
    await sql`delete from auth.users where id in (${users[0]}, ${users[1]})`.execute(db);
    await db.destroy();
  });

  const nou = (hora: number, valoracioLloc: number | null): RegistreACrear => ({
    id: randomUUID(),
    puntId: punt,
    miradorId: null,
    esdevenimentId: null,
    dataHora: new Date(Date.UTC(2026, 6, 20, hora)),
    nit: '2026-07-20',
    valoracio: 1,
    valoracioLloc,
    notes: null,
    fotos: [],
  });

  it('la mitjana és la de tots els usuaris, amb un decimal, sense els registres que no valoren el lloc', async () => {
    const observacions = createObservacionsRepository(db);
    const punts = createPuntsRepository(db);
    expect(await punts.valoracioLloc(punt)).toBeNull();

    // Un registre sense valoració del lloc no la crea: la de la nit (1) no hi compta.
    expect((await observacions.create(perfils[0], nou(18, null))).ok).toBe(true);
    expect(await punts.valoracioLloc(punt)).toBeNull();

    for (const [perfil, hora, valoracio] of [
      [perfils[0], 19, 5],
      [perfils[0], 20, 4],
      [perfils[1], 19, 4],
      [perfils[1], 20, 4],
    ] as const) {
      expect((await observacions.create(perfil, nou(hora, valoracio))).ok).toBe(true);
    }
    // 17 / 4 = 4,25 → 4,3.
    expect(await punts.valoracioLloc(punt)).toEqual({ mitjana: 4.3, total: 4 });
    expect(await punts.valoracioLloc(altrePunt)).toBeNull();
  });

  it('la taula no admet una valoració del lloc en un mirador ni fora d’1–5', async () => {
    const observacions = createObservacionsRepository(db);
    await expect(
      observacions.create(perfils[0], { ...nou(21, 5), puntId: null, miradorId: mirador }),
    ).rejects.toMatchObject({
      code: '23514',
      constraint: 'registres_observacio_valoracio_lloc_punt_check',
    });
    for (const valoracio of [0, 6]) {
      await expect(observacions.create(perfils[0], nou(22, valoracio))).rejects.toMatchObject({
        code: '23514',
        constraint: 'registres_observacio_valoracio_lloc_check',
      });
    }
  });
});
