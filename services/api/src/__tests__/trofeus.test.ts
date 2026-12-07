import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import { createApp } from '../app';
import type { ProfileStore } from '../services/profileService';

const supabaseUrl = 'https://example.supabase.co';
const perfilId = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const profileStore = {
  getAccountStatus: async (id: string) =>
    id === 'missing' ? null : { perfilId, rol: 'usuari' as const, bloquejat: id === 'blocked' },
} as ProfileStore;
let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
beforeAll(async () => {
  const keys = await generateKeyPair('ES256');
  privateKey = keys.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keys.publicKey)), alg: 'ES256', kid: 'test' }],
  });
});
const token = (sub: string) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test' })
    .setSubject(sub)
    .setIssuer(`${supabaseUrl}/auth/v1`)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(privateKey);

it('retorna el catàleg privat amb el perfil del JWT, idioma i sense cache', async () => {
  const list = jest.fn().mockResolvedValue([{ codi: 'observador', progres: 2 }]);
  const app = createApp({ supabaseUrl, jwks, profileStore, trofeus: { list } });
  const response = await request(app)
    .get('/api/v1/trofeus')
    .set('Authorization', `Bearer ${await token('user')}`)
    .set('Accept-Language', 'es');
  expect(response.status).toBe(200);
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers.vary).toContain('Accept-Language');
  expect(response.body).toEqual([{ codi: 'observador', progres: 2 }]);
  expect(list).toHaveBeenCalledWith(perfilId, 'es');
  const spec = await request(app).get('/api/v1/openapi.json');
  expect(spec.body.paths['/trofeus'].get).toBeDefined();
  expect(spec.body.components.schemas.RegistreObservacioCreat.properties.trofeusNous).toBeDefined();
  expect(
    spec.body.components.schemas.RegistreObservacioCreat.properties.insigniesNoves,
  ).toBeDefined();
  expect(spec.body.paths['/insignies'].get).toBeDefined();
  expect(spec.body.components.schemas.InsigniaDescoberta).toBeDefined();
});

it('insígnies exigeix autenticació, perfil, compte actiu i servei', async () => {
  const app = createApp({ supabaseUrl, jwks, profileStore });
  expect((await request(app).get('/api/v1/insignies')).status).toBe(401);
  expect(
    (
      await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', `Bearer ${await token('blocked')}`)
    ).status,
  ).toBe(403);
  expect(
    (
      await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', `Bearer ${await token('missing')}`)
    ).status,
  ).toBe(404);
  expect(
    (
      await request(app)
        .get('/api/v1/insignies')
        .set('Authorization', `Bearer ${await token('user')}`)
    ).status,
  ).toBe(503);
});

it('exigeix autenticació, compte no bloquejat, perfil i base de dades', async () => {
  const app = createApp({ supabaseUrl, jwks, profileStore });
  expect((await request(app).get('/api/v1/trofeus')).status).toBe(401);
  expect(
    (
      await request(app)
        .get('/api/v1/trofeus')
        .set('Authorization', `Bearer ${await token('blocked')}`)
    ).status,
  ).toBe(403);
  expect(
    (
      await request(app)
        .get('/api/v1/trofeus')
        .set('Authorization', `Bearer ${await token('missing')}`)
    ).status,
  ).toBe(404);
  expect(
    (
      await request(app)
        .get('/api/v1/trofeus')
        .set('Authorization', `Bearer ${await token('user')}`)
    ).status,
  ).toBe(503);
});
