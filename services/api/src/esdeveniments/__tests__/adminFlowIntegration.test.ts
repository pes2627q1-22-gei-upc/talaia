import { randomUUID } from 'node:crypto';
import { createDb } from '@talaia/db';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { sql } from 'kysely';
import request from 'supertest';
import { createApp } from '../../app';
import type { ProfileStore } from '../../services/profileService';
import { createPlansRepository } from '../../plans/plansRepository';
import { createPlansService } from '../../plans/plansService';
import { createEsdevenimentsAdminRepository } from '../esdevenimentsAdminRepository';
import { createEsdevenimentsAdminService } from '../esdevenimentsAdminService';
import { createEsdevenimentsRepository } from '../esdevenimentsRepository';
import { createEsdevenimentsService } from '../esdevenimentsService';

const url = process.env.TG198_TEST_DATABASE_URL;
const integration = url ? describe : describe.skip;
integration('flux HTTP amb calendari i plans a PostgreSQL aïllat', () => {
  const db = createDb(url ?? 'postgresql://invalid');
  const perfil = randomUUID(),
    punt = randomUUID();
  const codi = `tg198-http-${Date.now()}`;
  const origin = 'https://example.supabase.co';
  const unavailable = async (): Promise<never> => {
    throw new Error('No disponible');
  };
  const profileStore: ProfileStore = {
    ensureProfile: unavailable,
    getProfile: unavailable,
    updateProfile: unavailable,
    listProfiles: unavailable,
    setBlocked: unavailable,
    deleteAccount: unavailable,
    getAccountStatus: async (id) => ({
      perfilId: perfil,
      rol: id === 'admin' ? 'admin' : 'usuari',
      bloquejat: false,
    }),
  };
  const text = { notaVisibilitat: 'Visible', consellObservacio: 'Cel fosc' };
  afterAll(async () => {
    await db.destroy();
  });
  it('crea, publica, retira i restaura sense perdre el pla vinculat', async () => {
    await sql`insert into public.perfils(id) values (${perfil})`.execute(db);
    await sql`insert into public.punts_observacio(id,nom,municipi,estat) values (${punt}, 'Punt', 'Àger', 'PUBLICAT')`.execute(
      db,
    );
    const key = await generateKeyPair('ES256');
    const jwks = createLocalJWKSet({
      keys: [{ ...(await exportJWK(key.publicKey)), alg: 'ES256', kid: 'test' }],
    });
    const token = (id: string) =>
      new SignJWT({ role: 'authenticated' })
        .setProtectedHeader({ alg: 'ES256', kid: 'test' })
        .setSubject(id)
        .setIssuer(`${origin}/auth/v1`)
        .setAudience('authenticated')
        .setExpirationTime('1h')
        .sign(key.privateKey);
    const admin = await token('admin'),
      user = await token('usuari');
    const publicRepo = createEsdevenimentsRepository(db);
    const esdeveniments = createEsdevenimentsService({
      ...publicRepo,
      puntReferencia: async () => ({ nom: 'Punt', latitud: 42, longitud: 1 }),
    });
    const app = createApp({
      supabaseUrl: origin,
      jwks,
      profileStore,
      apropApiKey: 'clau-de-prova',
      esdeveniments,
      esdevenimentsAdmin: createEsdevenimentsAdminService(createEsdevenimentsAdminRepository(db)),
      plans: createPlansService(createPlansRepository(db), {
        now: () => new Date('2027-01-01T00:00:00Z'),
      }),
    });
    const nou = {
      codi,
      fenomenCodi: 'perseids',
      fontCodi: 'imo-2027',
      metodeCalcul: null,
      referenciaFont: null,
      inici: '2027-08-01T00:00:00Z',
      fi: '2027-08-15T00:00:00Z',
      maxim: '2027-08-12T00:00:00Z',
      precisio: { inici: 'dia', fi: 'dia', maxim: 'dia' },
      rellevancia: 'principal',
      dificultatObservacio: 'baixa',
      zhr: null,
      radiantMaxim: null,
      textos: { ca: text, es: text, en: text },
      publicat: true,
    };
    const created = await request(app)
      .post('/api/v1/admin/esdeveniments')
      .auth(admin, { type: 'bearer' })
      .send(nou);
    expect(created.status).toBe(201);
    const list = () =>
      request(app)
        .get('/api/v1/esdeveniments')
        .query({ des_de: '2027-08-01', fins_a: '2027-08-15' });
    expect(
      (await list().auth(user, { type: 'bearer' })).body.data.map((e: { id: string }) => e.id),
    ).toContain(codi);
    expect(
      (await list().set('X-API-Key', 'clau-de-prova')).body.data.map((e: { id: string }) => e.id),
    ).toContain(codi);
    const updatedTexts = {
      ca: { ...text, notaVisibilitat: 'Nota corregida' },
      es: { ...text, notaVisibilitat: 'Nota corregida en castellano' },
      en: { ...text, notaVisibilitat: 'Updated note' },
    };
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/esdeveniments/${codi}`)
          .auth(admin, { type: 'bearer' })
          .send({ textos: updatedTexts })
      ).status,
    ).toBe(200);
    const translated = await list().auth(user, { type: 'bearer' }).set('Accept-Language', 'es');
    expect(translated.body.data.find((e: { id: string }) => e.id === codi).descripcio).toContain(
      'Nota corregida en castellano',
    );
    const aprop = await list().set('X-API-Key', 'clau-de-prova');
    expect(aprop.body.data.find((e: { id: string }) => e.id === codi).descripcio).toContain(
      'Nota corregida',
    );
    const plan = await request(app)
      .post('/api/v1/plans')
      .auth(user, { type: 'bearer' })
      .send({ puntId: punt, esdevenimentId: codi, dataHoraInici: '2027-08-12T21:00:00Z' });
    expect(plan.status).toBe(201);
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/esdeveniments/${codi}`)
          .auth(admin, { type: 'bearer' })
          .send({ publicat: false })
      ).status,
    ).toBe(200);
    expect(
      (await list().set('X-API-Key', 'clau-de-prova')).body.data.map((e: { id: string }) => e.id),
    ).not.toContain(codi);
    expect(
      (await request(app).get(`/api/v1/esdeveniments/${codi}`).auth(user, { type: 'bearer' }))
        .status,
    ).toBe(404);
    const updated = await request(app)
      .patch(`/api/v1/plans/${plan.body.id}`)
      .auth(user, { type: 'bearer' })
      .send({ notes: 'Termo' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({
      esdevenimentId: codi,
      esdeveniment: { publicat: false },
      notes: 'Termo',
    });
    expect(
      (
        await request(app)
          .post('/api/v1/plans')
          .auth(user, { type: 'bearer' })
          .send({ puntId: punt, esdevenimentId: codi, dataHoraInici: '2027-08-13T21:00:00Z' })
      ).status,
    ).toBe(422);
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/esdeveniments/${codi}`)
          .auth(admin, { type: 'bearer' })
          .send({ publicat: true })
      ).status,
    ).toBe(200);
    expect(
      (await list().set('X-API-Key', 'clau-de-prova')).body.data.map((e: { id: string }) => e.id),
    ).toContain(codi);
  });
});
