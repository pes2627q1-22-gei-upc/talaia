import { randomUUID } from 'node:crypto';
import { createDb } from '@talaia/db';
import { sql } from 'kysely';
import {
  createObservacionsRepository,
  type RegistreACrear,
} from '../../observacions/observacionsRepository';
import { createMiradorsRepository } from '../../miradors/miradorsRepository';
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
        miradorId: null,
        esdevenimentId: null,
        dataHora: new Date('2026-07-20T22:00:00Z'),
        nit: '2026-07-20',
        valoracio: 3,
        valoracioLloc: null,
        notes: null,
        fotos: [],
      };
      const repo = createObservacionsRepository(db);
      const resultats = await Promise.all([
        repo.create(perfil, nou),
        repo.create(perfil, {
          ...nou,
          id: randomUUID(),
          dataHora: new Date('2026-07-20T23:00:00Z'),
        }),
      ]);
      expect(resultats.every((r) => r.ok)).toBe(true);
      const nous = resultats.flatMap((r) => (r.ok ? r.trofeusNous : []));
      expect(nous).toHaveLength(4);
      expect(resultats.flatMap((r) => (r.ok ? r.insigniesNoves : []))).toEqual([
        { codi: 'petit_pas', anyEdicio: null },
      ]);
      expect(nous).toEqual(
        expect.arrayContaining([
          { familiaCodi: 'observador', nivell: 1 },
          { familiaCodi: 'explorador', nivell: 1 },
          { familiaCodi: 'habitual', nivell: 1 },
          { familiaCodi: 'mesos_any', nivell: 1 },
        ]),
      );
      expect(await repo.create(perfil, { ...nou, id: randomUUID() })).toEqual({
        ok: false,
        reason: 'duplicate',
      });
      expect(
        await db.selectFrom('trofeusAssolits').selectAll().where('perfilId', '=', perfil).execute(),
      ).toHaveLength(4);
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
        miradorId: null,
        esdevenimentId: null,
        dataHora: new Date('2026-01-05T00:00:00Z'),
        nit: '2026-01-01',
        valoracio: 3,
        valoracioLloc: null,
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

  it('assoleix el darrer nivell de diversitat només amb els 22 fenòmens fixos', async () => {
    const rollback = new Error('rollback de prova');
    await expect(
      db.transaction().execute(async (trx) => {
        const user = randomUUID();
        const perfil = randomUUID();
        await sql`insert into auth.users(id) values (${user})`.execute(trx);
        await sql`insert into public.perfils(id, auth_user_id) values (${perfil}, ${user})`.execute(
          trx,
        );
        const punt = await trx.selectFrom('puntsObservacio').select('id').executeTakeFirstOrThrow();
        const events = await sql<{ codi: string }>`
        select distinct on (c.fenomen_codi) e.codi
        from public.colleccio_trofeus_fenomens c
        join public.esdeveniments_astronomics e on e.fenomen_codi = c.fenomen_codi
        order by c.fenomen_codi, e.codi
      `.execute(trx);
        expect(events.rows).toHaveLength(22);
        const repo = createTrofeusRepository(trx);
        const service = createTrofeusService(repo);
        for (let i = 0; i < events.rows.length; i++) {
          await trx
            .insertInto('registresObservacio')
            .values({
              perfilId: perfil,
              puntId: punt.id,
              esdevenimentId: events.rows[i]!.codi,
              dataHora: new Date(Date.UTC(2026, 0, i + 1)),
              nit: '2026-01-01',
              valoracio: 3,
            })
            .execute();
          if (i === 20) {
            expect(
              (await repo.progres(perfil)).find((p) => p.familiaCodi === 'diversitat_fenomens')
                ?.progres,
            ).toBe(21);
            expect(await service.avalua(perfil)).not.toContainEqual({
              familiaCodi: 'diversitat_fenomens',
              nivell: 5,
            });
          }
        }
        const nous = await service.avalua(perfil);
        expect(nous).toContainEqual({ familiaCodi: 'diversitat_fenomens', nivell: 5 });
        expect(
          (await repo.progres(perfil)).find((p) => p.familiaCodi === 'colleccionador')?.progres,
        ).toBe(6);
        expect(
          await trx
            .selectFrom('trofeusAssolits')
            .select('nivell')
            .where('perfilId', '=', perfil)
            .where('familiaCodi', '=', 'colleccionador')
            .execute(),
        ).toEqual([{ nivell: 1 }]);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  });
  it('concedeix el progrés dels mesos i les edicions sense duplicats ni barreja de perfils', async () => {
    const user = randomUUID();
    const perfil = randomUUID();
    const otherUser = randomUUID();
    const otherProfile = randomUUID();
    await sql`insert into auth.users(id) values (${user}), (${otherUser})`.execute(db);
    try {
      await sql`insert into public.perfils(id, auth_user_id) values (${perfil}, ${user}), (${otherProfile}, ${otherUser})`.execute(
        db,
      );
      const punt = await db
        .selectFrom('puntsObservacio')
        .select('id')
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirstOrThrow();
      for (let month = 1; month <= 11; month++) {
        const nit = `2027-${String(month).padStart(2, '0')}-15`;
        await db
          .insertInto('registresObservacio')
          .values({
            perfilId: perfil,
            puntId: punt.id,
            dataHora: new Date(`${nit}T22:00:00Z`),
            nit,
            valoracio: 3,
          })
          .execute();
      }
      const repo = createObservacionsRepository(db);
      const result = await repo.create(perfil, {
        id: randomUUID(),
        puntId: punt.id,
        miradorId: null,
        esdevenimentId: null,
        dataHora: new Date('2027-12-15T22:00:00Z'),
        nit: '2027-12-15',
        valoracio: 3,
        valoracioLloc: null,
        notes: null,
        fotos: [],
      });
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error('No s’ha creat el registre');
      expect(result.insigniesNoves).toEqual(
        expect.arrayContaining([
          { codi: 'cel_no_descansa', anyEdicio: null },
          { codi: 'any_sota_estrelles', anyEdicio: 2027 },
        ]),
      );
      expect(result.trofeusNous).toEqual(
        expect.arrayContaining([{ familiaCodi: 'mesos_any', nivell: 5 }]),
      );
      const again = await repo.create(perfil, {
        id: randomUUID(),
        puntId: punt.id,
        miradorId: null,
        esdevenimentId: null,
        dataHora: new Date('2027-12-16T22:00:00Z'),
        nit: '2027-12-16',
        valoracio: 3,
        valoracioLloc: null,
        notes: null,
        fotos: [],
      });
      expect(again.ok && again.insigniesNoves).toEqual([]);
      expect(
        await db
          .selectFrom('insigniesAssolides')
          .selectAll()
          .where('perfilId', '=', otherProfile)
          .execute(),
      ).toEqual([]);
      await db.deleteFrom('registresObservacio').where('perfilId', '=', perfil).execute();
      expect(
        await db
          .selectFrom('insigniesAssolides')
          .selectAll()
          .where('perfilId', '=', perfil)
          .where('insigniaCodi', '=', 'any_sota_estrelles')
          .execute(),
      ).toHaveLength(1);
    } finally {
      await sql`delete from auth.users where id in (${user}, ${otherUser})`.execute(db);
    }
  });

  it('desa observacions en miradors propis, les compta com a llocs i en conserva la baixa', async () => {
    const [user, altreUser] = [randomUUID(), randomUUID()];
    const [perfil, altrePerfil] = [randomUUID(), randomUUID()];
    const [miradorA, miradorB, miradorBuit, miradorAlie] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    await sql`insert into auth.users(id) values (${user}), (${altreUser})`.execute(db);
    try {
      await sql`insert into public.perfils(id, auth_user_id) values (${perfil}, ${user}), (${altrePerfil}, ${altreUser})`.execute(
        db,
      );
      await sql`insert into public.miradors_personals(id, perfil_id, nom) values
        (${miradorA}, ${perfil}, 'Turó de casa'),
        (${miradorB}, ${perfil}, 'Era del mas'),
        (${miradorBuit}, ${perfil}, 'Sense observacions'),
        (${miradorAlie}, ${altrePerfil}, 'El d''un altre')`.execute(db);
      const punt = await db
        .selectFrom('puntsObservacio')
        .select('id')
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirstOrThrow();
      const repo = createObservacionsRepository(db);
      const nou = (
        lloc: { puntId?: string; miradorId?: string },
        hora: string,
      ): RegistreACrear => ({
        id: randomUUID(),
        puntId: lloc.puntId ?? null,
        miradorId: lloc.miradorId ?? null,
        esdevenimentId: null,
        dataHora: new Date(`2026-07-20T${hora}:00Z`),
        nit: '2026-07-20',
        valoracio: 4,
        valoracioLloc: null,
        notes: null,
        fotos: [],
      });

      for (const registre of [
        nou({ miradorId: miradorA }, '21:00'),
        nou({ miradorId: miradorA }, '22:00'),
        nou({ miradorId: miradorB }, '22:00'),
        nou({ puntId: punt.id }, '22:00'),
      ]) {
        expect((await repo.create(perfil, registre)).ok).toBe(true);
      }
      // Doble toc al mateix mirador i a la mateixa hora.
      expect(await repo.create(perfil, nou({ miradorId: miradorA }, '21:00'))).toEqual({
        ok: false,
        reason: 'duplicate',
      });
      // El mirador d'un altre perfil és com un que no existeix.
      expect(await repo.create(perfil, nou({ miradorId: miradorAlie }, '23:00'))).toEqual({
        ok: false,
        reason: 'viewpoint_not_found',
      });

      // `coalesce(punt_id, mirador_id)`: el punt i els dos miradors són tres llocs, i el mirador A
      // en té dues.
      const progres = Object.fromEntries(
        (await createTrofeusRepository(db).progres(perfil)).map((p) => [p.familiaCodi, p.progres]),
      );
      expect(progres).toMatchObject({ observador: 4, explorador: 3, habitual: 2 });

      // Un mirador amb observacions només es marca; un sense, s'esborra de debò.
      const miradors = createMiradorsRepository(db);
      expect(await miradors.remove(perfil, miradorA)).toBe(true);
      expect(await miradors.remove(perfil, miradorBuit)).toBe(true);
      expect(await miradors.remove(altrePerfil, miradorB)).toBe(false);
      const files = await db
        .selectFrom('miradorsPersonals')
        .select(['id', 'dataEsborrat'])
        .where('perfilId', '=', perfil)
        .execute();
      expect(files.map((f) => f.id).sort()).toEqual([miradorA, miradorB].sort());
      expect(files.find((f) => f.id === miradorA)?.dataEsborrat).not.toBeNull();
      expect(await miradors.remove(perfil, miradorA)).toBe(false);
      expect(await repo.create(perfil, nou({ miradorId: miradorA }, '23:00'))).toEqual({
        ok: false,
        reason: 'viewpoint_not_found',
      });

      // Les observacions del mirador esborrat es continuen veient amb el nom.
      const llista = await repo.list(perfil);
      expect(llista).toHaveLength(4);
      expect(llista.filter((r) => r.mirador?.id === miradorA)).toEqual([
        expect.objectContaining({ mirador: { id: miradorA, nom: 'Turó de casa', esborrat: true } }),
        expect.objectContaining({ mirador: { id: miradorA, nom: 'Turó de casa', esborrat: true } }),
      ]);
    } finally {
      // Esborrar el compte ho esborra tot, malgrat la clau forana `no action` del mirador.
      await sql`delete from auth.users where id in (${user}, ${altreUser})`.execute(db);
    }
    expect(
      await db
        .selectFrom('registresObservacio')
        .select('id')
        .where('perfilId', '=', perfil)
        .execute(),
    ).toEqual([]);
    expect(
      await db
        .selectFrom('miradorsPersonals')
        .select('id')
        .where('perfilId', '=', perfil)
        .execute(),
    ).toEqual([]);
  });
});
