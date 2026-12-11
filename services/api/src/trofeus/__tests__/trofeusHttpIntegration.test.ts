import { randomUUID } from 'node:crypto';
import { createDb } from '@talaia/db';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { sql } from 'kysely';
import request from 'supertest';
import { createApp } from '../../app';
import { createObservacionsRepository } from '../../observacions/observacionsRepository';
import { createObservacionsService } from '../../observacions/observacionsService';
import type { StorageGateway } from '../../observacions/storageGateway';
import type { ProfileStore } from '../../services/profileService';
import { createTrofeusConsultaService } from '../trofeusConsultaService';
import { createInsigniesConsultaService } from '../insigniesConsultaService';

const dbUrl = process.env.TG206_TEST_DATABASE_URL;
const integration = dbUrl ? describe : describe.skip;

integration('observacions i trofeus HTTP amb PostgreSQL', () => {
  const db = createDb(dbUrl ?? 'postgresql://invalid');
  afterAll(async () => db.destroy());

  it('crea una observació amb foto, atorga trofeus i permet consultar-los només al seu perfil', async () => {
    const users: string[] = [randomUUID(), randomUUID()];
    const profiles = [randomUUID(), randomUUID()];
    const supabaseUrl = 'https://example.supabase.co';
    const keys = await generateKeyPair('ES256');
    const jwks = createLocalJWKSet({
      keys: [{ ...(await exportJWK(keys.publicKey)), alg: 'ES256', kid: 'test' }],
    });
    const token = (sub: string) =>
      new SignJWT({ role: 'authenticated' })
        .setProtectedHeader({ alg: 'ES256', kid: 'test' })
        .setSubject(sub)
        .setIssuer(`${supabaseUrl}/auth/v1`)
        .setAudience('authenticated')
        .setExpirationTime('1h')
        .sign(keys.privateKey);
    const profileStore = {
      getAccountStatus: async (id: string) => {
        const index = users.indexOf(id);
        return index < 0
          ? null
          : { perfilId: profiles[index]!, rol: 'usuari' as const, bloquejat: false };
      },
    } as ProfileStore;
    const storage: StorageGateway = {
      signedUploadUrls: async (paths) => paths.map((path) => ({ path, token: 'test-token' })),
      signedUrls: async () => new Map(),
      remove: async () => {},
    };
    try {
      for (let i = 0; i < users.length; i++) {
        await sql`insert into auth.users(id) values (${users[i]})`.execute(db);
        await sql`insert into public.perfils(id, auth_user_id) values (${profiles[i]}, ${users[i]})`.execute(
          db,
        );
      }
      const punt = await db
        .selectFrom('puntsObservacio')
        .select('id')
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirstOrThrow();
      const app = createApp({
        supabaseUrl,
        jwks,
        profileStore,
        observacions: createObservacionsService(createObservacionsRepository(db), storage),
        trofeus: createTrofeusConsultaService(db),
        insignies: createInsigniesConsultaService(db),
      });
      const auth = `Bearer ${await token(users[0]!)}`;
      const cos = {
        puntId: punt.id,
        dataHora: '2026-07-20T22:00:00Z',
        valoracio: 3,
        fotos: [{ tipus: 'image/jpeg' }],
      };
      const created = await request(app)
        .post('/api/v1/observacions')
        .set('Authorization', auth)
        .send(cos);
      expect(created.status).toBe(201);
      expect(created.body.trofeusNous).toEqual(
        expect.arrayContaining([
          { familiaCodi: 'observador', nivell: 1 },
          { familiaCodi: 'explorador', nivell: 1 },
          { familiaCodi: 'habitual', nivell: 1 },
        ]),
      );
      expect(created.body.pujades).toHaveLength(1);
      expect(created.body.insigniesNoves).toEqual([{ codi: 'petit_pas', anyEdicio: null }]);
      expect(created.body.pujades[0].token).toBe('test-token');
      await db
        .insertInto('insigniesAssolides')
        .values([
          { perfilId: profiles[0]!, insigniaCodi: 'any_sota_estrelles', anyEdicio: 2027 },
          { perfilId: profiles[0]!, insigniaCodi: 'any_sota_estrelles', anyEdicio: 2028 },
        ])
        .execute();
      const badges = await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', auth)
        .set('Accept-Language', 'en');
      expect(badges.status).toBe(200);
      expect(badges.headers['cache-control']).toBe('no-store');
      expect(badges.headers.vary).toContain('Accept-Language');
      expect(badges.body).toMatchObject({
        total: 22,
        descobertes: 2,
        insignies: [
          { codi: 'any_sota_estrelles', nom: 'A Year Under the Stars', edicions: [2027, 2028] },
          { codi: 'petit_pas', nom: 'One Small Step', edicions: [] },
        ],
      });
      expect(JSON.stringify(badges.body)).not.toContain('gran_nit');
      const catala = await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', auth)
        .set('Accept-Language', 'fr');
      expect(catala.body.insignies.find((i: { codi: string }) => i.codi === 'petit_pas').nom).toBe(
        'Un petit pas',
      );
      const castella = await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', auth)
        .set('Accept-Language', 'es');
      expect(
        castella.body.insignies.find((i: { codi: string }) => i.codi === 'petit_pas').nom,
      ).toBe('Un pequeño paso');
      const otherBadges = await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', `Bearer ${await token(users[1]!)}`);
      expect(otherBadges.body).toEqual({ total: 22, descobertes: 0, insignies: [] });
      const response = await request(app)
        .get('/api/v1/trofeus')
        .set('Authorization', auth)
        .set('Accept-Language', 'en');
      expect(response.status).toBe(200);
      expect(response.body.find((f: { codi: string }) => f.codi === 'observador')).toMatchObject({
        nom: 'Observer',
        nivellAssolit: 1,
        progres: 1,
        objectiu: 5,
        nivellSeguent: 2,
      });
      expect(
        (await request(app).post('/api/v1/observacions').set('Authorization', auth).send(cos))
          .status,
      ).toBe(409);
      const repetida = await request(app)
        .post('/api/v1/observacions')
        .set('Authorization', auth)
        .send({ ...cos, dataHora: '2026-07-20T23:00:00Z', fotos: [] });
      expect(repetida.status).toBe(201);
      expect(repetida.body.insigniesNoves).toEqual([]);
      const altre = await request(app)
        .get('/api/v1/trofeus')
        .set('Authorization', `Bearer ${await token(users[1]!)}`);
      expect(altre.body.find((f: { codi: string }) => f.codi === 'observador')).toMatchObject({
        nivellAssolit: 0,
        progres: 0,
        objectiu: 1,
      });
      // HU24 (TG-205): esborrar les observacions no treu cap trofeu ni insígnia ja guanyats.
      for (const id of [created.body.id, repetida.body.id]) {
        expect(
          (await request(app).delete(`/api/v1/observacions/${id}`).set('Authorization', auth))
            .status,
        ).toBe(204);
      }
      const fotos = await db
        .selectFrom('fotosRegistre')
        .select('id')
        .where('registreId', '=', created.body.id)
        .execute();
      expect(fotos).toEqual([]);
      const despres = await request(app).get('/api/v1/trofeus').set('Authorization', auth);
      expect(
        despres.body.find((f: { codi: string }) => f.codi === 'observador').nivellAssolit,
      ).toBe(1);
      const insigniesDespres = await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', auth);
      expect(insigniesDespres.body.descobertes).toBe(2);
    } finally {
      for (const user of users) await sql`delete from auth.users where id = ${user}`.execute(db);
    }
  });
});
