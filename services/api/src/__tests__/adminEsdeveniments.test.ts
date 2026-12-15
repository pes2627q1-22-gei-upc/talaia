import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { createApp } from '../app';
import { createEsdevenimentsAdminService } from '../esdeveniments/esdevenimentsAdminService';
import type { EsdevenimentsAdminRepository } from '../esdeveniments/esdevenimentsAdminRepository';
import type { ProfileStore } from '../services/profileService';

const supabaseUrl = 'https://example.supabase.co';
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
    perfilId: id,
    rol: id === 'usuari' ? 'usuari' : 'admin',
    bloquejat: id === 'bloquejat',
  }),
};
const text = { notaVisibilitat: 'Visible', consellObservacio: 'Cel fosc' };
const nou = {
  codi: 'perseids-2028',
  fenomenCodi: 'perseids',
  fontCodi: 'imo-2027',
  metodeCalcul: null,
  referenciaFont: null,
  inici: '2028-08-01T00:00:00Z',
  fi: '2028-08-15T00:00:00Z',
  maxim: '2028-08-12T00:00:00Z',
  precisio: { inici: 'dia', fi: 'dia', maxim: 'dia' },
  rellevancia: 'principal',
  dificultatObservacio: 'baixa',
  zhr: null,
  radiantMaxim: null,
  textos: { ca: text, es: text, en: text },
  publicat: true,
};
let app: ReturnType<typeof createApp>;
let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
const repo: EsdevenimentsAdminRepository = {
  list: async () => [],
  find: async () => undefined,
  options: async () => ({ fenomens: [], fonts: [], metodesCalcul: [] }),
  create: async (v) => ({
    ...v,
    detallCalcul: null,
    dataActualitzacio: '2026-11-29T00:00:00.000Z',
  }),
  update: async () => undefined,
};
beforeAll(async () => {
  const key = await generateKeyPair('ES256');
  privateKey = key.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(key.publicKey)), alg: 'ES256', kid: 'test' }],
  });
});
beforeEach(() => {
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    esdevenimentsAdmin: createEsdevenimentsAdminService(repo),
  });
});
const auth = async (id: string) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test' })
    .setSubject(id)
    .setIssuer(`${supabaseUrl}/auth/v1`)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(privateKey);

describe('administració del calendari', () => {
  it('només permet l’accés a administradors actius', async () => {
    expect((await request(app).get('/api/v1/admin/esdeveniments')).status).toBe(401);
    expect(
      (
        await request(app)
          .get('/api/v1/admin/esdeveniments')
          .auth(await auth('usuari'), { type: 'bearer' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/v1/admin/esdeveniments')
          .auth(await auth('bloquejat'), { type: 'bearer' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get('/api/v1/admin/esdeveniments')
          .auth(await auth('admin'), { type: 'bearer' })
      ).status,
    ).toBe(200);
  });
  it('crea una ocurrència i documenta les rutes', async () => {
    const res = await request(app)
      .post('/api/v1/admin/esdeveniments')
      .auth(await auth('admin'), { type: 'bearer' })
      .send(nou);
    expect(res.status).toBe(201);
    expect(res.headers.location).toBe('/api/v1/admin/esdeveniments/perseids-2028');
    const spec = await request(app).get('/api/v1/openapi.json');
    expect(spec.body.paths['/admin/esdeveniments/{id}'].patch).toBeDefined();
  });
  it.each([
    { fi: '2028-07-01T00:00:00Z' },
    { maxim: null },
    { fontCodi: null },
    { codi: 'NO' },
    { textos: { ca: text } },
    { atributDesconegut: true },
  ])('rebutja dades invàlides: %p', async (change) => {
    const res = await request(app)
      .post('/api/v1/admin/esdeveniments')
      .auth(await auth('admin'), { type: 'bearer' })
      .send({ ...nou, ...change });
    expect(res.status).toBe(400);
  });
  it('retorna 404 per una ocurrència absent i 503 si falta la base', async () => {
    const token = await auth('admin');
    expect(
      (
        await request(app)
          .patch('/api/v1/admin/esdeveniments/inexistent')
          .auth(token, { type: 'bearer' })
          .send({ publicat: false })
      ).status,
    ).toBe(404);
    const sense = createApp({ supabaseUrl, jwks, profileStore });
    expect(
      (await request(sense).get('/api/v1/admin/esdeveniments').auth(token, { type: 'bearer' }))
        .status,
    ).toBe(503);
  });
});
