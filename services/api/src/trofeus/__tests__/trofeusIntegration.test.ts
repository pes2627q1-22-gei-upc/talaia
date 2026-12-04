import { randomUUID } from 'node:crypto';
import { createDb } from '@talaia/db';
import { sql } from 'kysely';
import {
  createObservacionsRepository,
  type RegistreACrear,
} from '../../observacions/observacionsRepository';
import { createTrofeusRepository } from '../trofeusRepository';
import { createTrofeusService } from '../trofeusService';
import { createTrofeusConsultaService } from '../trofeusConsultaService';

// Requereix una base de prova aïllada amb les migracions i els seeds carregats.
const dbUrl = process.env.TG206_TEST_DATABASE_URL;
const integration = dbUrl ? describe : describe.skip;

integration('trofeus amb PostgreSQL', () => {
  const db = createDb(dbUrl ?? 'postgresql://invalid');
  afterAll(async () => db.destroy());

  it('compta ocurrències i fenòmens diferents, aïlla perfils i conserva assoliments', async () => {
    const rollback = new Error('rollback de prova');
    await expect(
      db.transaction().execute(async (trx) => {
        const users = [randomUUID(), randomUUID()];
        const profiles = [randomUUID(), randomUUID()];
        for (let i = 0; i < 2; i++) {
          await sql`insert into auth.users(id) values (${users[i]})`.execute(trx);
          await sql`insert into public.perfils(id, auth_user_id) values (${profiles[i]}, ${users[i]})`.execute(
            trx,
          );
        }
        const punts = await trx.selectFrom('puntsObservacio').select('id').limit(2).execute();
        const pluges = await trx
          .selectFrom('esdevenimentsAstronomics')
          .select('codi')
          .where('fenomenCodi', '=', 'geminids')
          .orderBy('codi')
          .limit(2)
          .execute();
        const lluna = await trx
          .selectFrom('esdevenimentsAstronomics')
          .select('codi')
          .where('fenomenCodi', '=', 'lluna-plena')
          .executeTakeFirstOrThrow();
        expect(punts).toHaveLength(2);
        expect(pluges).toHaveLength(2);
        const events = [pluges[0]!.codi, pluges[0]!.codi, pluges[1]!.codi, lluna.codi, null];
        for (let i = 0; i < events.length; i++) {
          await trx
            .insertInto('registresObservacio')
            .values({
              perfilId: profiles[0]!,
              puntId: punts[i < 3 ? 0 : 1]!.id,
              esdevenimentId: events[i]!,
              dataHora: new Date(Date.UTC(2026, 0, i + 1)),
              nit: '2026-01-01',
              valoracio: 3,
            })
            .execute();
        }
        const repo = createTrofeusRepository(trx);
        const service = createTrofeusService(repo);
        const progres = Object.fromEntries(
          (await repo.progres(profiles[0]!)).map((p) => [p.familiaCodi, p.progres]),
        );
        expect(progres).toMatchObject({
          observador: 5,
          explorador: 2,
          habitual: 3,
          diversitat_fenomens: 2,
          colleccionador: 2,
          pluges_estels: 2,
          fases_llunars: 1,
        });
        expect(
          Object.fromEntries(
            (await repo.progres(profiles[1]!)).map((p) => [p.familiaCodi, p.progres]),
          ),
        ).toMatchObject({ observador: 0, explorador: 0, pluges_estels: 0 });
        const nous = await service.avalua(profiles[0]!);
        expect(nous).toEqual(
          expect.arrayContaining([
            { familiaCodi: 'observador', nivell: 1 },
            { familiaCodi: 'observador', nivell: 2 },
            { familiaCodi: 'habitual', nivell: 2 },
            { familiaCodi: 'pluges_estels', nivell: 1 },
          ]),
        );
        expect(nous).not.toContainEqual({ familiaCodi: 'pluges_estels', nivell: 2 });
        expect(await service.avalua(profiles[0]!)).toEqual([]);
        // Eliminar físicament l'esdeveniment desvincula l'observació, no l'assoliment.
        await trx.deleteFrom('esdevenimentsAstronomics').where('codi', '=', lluna.codi).execute();
        expect(
          (await repo.progres(profiles[0]!)).find((p) => p.familiaCodi === 'fases_llunars')
            ?.progres,
        ).toBe(0);
        expect(
          await trx
            .selectFrom('trofeusAssolits')
            .select('nivell')
            .where('perfilId', '=', profiles[0]!)
            .where('familiaCodi', '=', 'fases_llunars')
            .execute(),
        ).toEqual([{ nivell: 1 }]);
        await trx.deleteFrom('registresObservacio').where('perfilId', '=', profiles[0]!).execute();
        expect(
          (await repo.progres(profiles[0]!)).find((p) => p.familiaCodi === 'observador')?.progres,
        ).toBe(0);
        expect(
          await trx
            .selectFrom('trofeusAssolits')
            .selectAll()
            .where('perfilId', '=', profiles[0]!)
            .execute(),
        ).toHaveLength(nous.length);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  });

  it('serialitza creacions simultànies i no repeteix els assoliments', async () => {
    const user = randomUUID();
    const perfil = randomUUID();
    await sql`insert into auth.users(id) values (${user})`.execute(db);
    try {
      await sql`insert into public.perfils(id, auth_user_id) values (${perfil}, ${user})`.execute(
        db,
      );
      const punt = await db
        .selectFrom('puntsObservacio')
        .select('id')
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirstOrThrow();
      const nou: RegistreACrear = {
        id: randomUUID(),
        puntId: punt.id,
        esdevenimentId: null,
        dataHora: new Date('2026-01-01T22:00:00Z'),
        nit: '2026-01-01',
        valoracio: 3,
        notes: null,
        fotos: [],
      };
      const repo = createObservacionsRepository(db);
      const resultats = await Promise.all([
        repo.create(perfil, nou),
        repo.create(perfil, {
          ...nou,
          id: randomUUID(),
          dataHora: new Date('2026-01-01T23:00:00Z'),
        }),
      ]);
      expect(resultats.every((r) => r.ok)).toBe(true);
      const nous = resultats.flatMap((r) => (r.ok ? r.trofeusNous : []));
      expect(nous).toHaveLength(3);
      expect(nous).toEqual(
        expect.arrayContaining([
          { familiaCodi: 'observador', nivell: 1 },
          { familiaCodi: 'explorador', nivell: 1 },
          { familiaCodi: 'habitual', nivell: 1 },
        ]),
      );
      expect(await repo.create(perfil, { ...nou, id: randomUUID() })).toEqual({
        ok: false,
        reason: 'duplicate',
      });
      expect(
        await db.selectFrom('trofeusAssolits').selectAll().where('perfilId', '=', perfil).execute(),
      ).toHaveLength(3);
      const consulta = createTrofeusConsultaService(db);
      const familia = async (idioma?: string) =>
        (await consulta.list(perfil, idioma)).find((f) => f.codi === 'observador')!;
      expect(await familia('en')).toMatchObject({
        nom: 'Observer',
        nivellAssolit: 1,
        progres: 2,
        objectiu: 5,
        nivellSeguent: 2,
      });
      await db.deleteFrom('registresObservacio').where('perfilId', '=', perfil).execute();
      expect(await familia('es')).toMatchObject({
        nom: 'Observador',
        nivellAssolit: 1,
        progres: 0,
        objectiu: 5,
        nivellSeguent: 2,
      });
      await db
        .insertInto('trofeusAssolits')
        .values(
          [2, 3, 4, 5, 6].map((nivell) => ({
            perfilId: perfil,
            familiaCodi: 'observador',
            nivell,
          })),
        )
        .execute();
      expect(await familia()).toMatchObject({
        nivellAssolit: 6,
        progres: 0,
        objectiu: 100,
        nivellSeguent: null,
      });
    } finally {
      await sql`delete from auth.users where id = ${user}`.execute(db);
    }
  });

  it('espera un esborrat concurrent abans de comptar els registres', async () => {
    const user = randomUUID();
    const perfil = randomUUID();
    await sql`insert into auth.users(id) values (${user})`.execute(db);
    let allibera!: () => void;
    let indicaEsborrat!: () => void;
    const espera = new Promise<void>((resolve) => {
      allibera = resolve;
    });
    const esborratIniciat = new Promise<void>((resolve) => {
      indicaEsborrat = resolve;
    });
    let esborrat: Promise<void> | undefined;
    try {
      await sql`insert into public.perfils(id, auth_user_id) values (${perfil}, ${user})`.execute(
        db,
      );
      const punt = await db
        .selectFrom('puntsObservacio')
        .select('id')
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirstOrThrow();
      const ids = Array.from({ length: 4 }, () => randomUUID());
      for (let i = 0; i < ids.length; i++) {
        await db
          .insertInto('registresObservacio')
          .values({
            id: ids[i]!,
            perfilId: perfil,
            puntId: punt.id,
            dataHora: new Date(Date.UTC(2026, 0, i + 1)),
            nit: '2026-01-01',
            valoracio: 3,
          })
          .execute();
      }
      esborrat = db.transaction().execute(async (trx) => {
        await trx.deleteFrom('registresObservacio').where('id', '=', ids[0]!).execute();
        indicaEsborrat();
        await espera;
      });
      await esborratIniciat;
      const creacio = createObservacionsRepository(db).create(perfil, {
        id: randomUUID(),
        puntId: punt.id,
        esdevenimentId: null,
        dataHora: new Date('2026-01-05T00:00:00Z'),
        nit: '2026-01-01',
        valoracio: 3,
        notes: null,
        fotos: [],
      });
      expect(
        await Promise.race([
          creacio.then(() => 'finalitzat'),
          new Promise((resolve) => setTimeout(() => resolve('espera'), 100)),
        ]),
      ).toBe('espera');
      allibera();
      await esborrat;
      const resultat = await creacio;
      expect(resultat.ok).toBe(true);
      if (!resultat.ok) throw new Error('Creació fallida');
      expect(resultat.trofeusNous).not.toContainEqual({ familiaCodi: 'observador', nivell: 2 });
      expect(
        (await createTrofeusRepository(db).progres(perfil)).find(
          (p) => p.familiaCodi === 'observador',
        )?.progres,
      ).toBe(4);
    } finally {
      allibera();
      await esborrat;
      await sql`delete from auth.users where id = ${user}`.execute(db);
    }
  });
});
