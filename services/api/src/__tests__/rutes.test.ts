import type { RutesPunt } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import type { RutesService } from '../mobilicat/rutesService';
import type { ProfileStore } from '../services/profileService';

const SUPABASE_URL = 'https://example.supabase.co';
const ISSUER = `${SUPABASE_URL}/auth/v1`;
const USUARI_ID = 'usuari-rutes';
const ID = '6f1c2b7e-3a9d-4c58-9e0b-2d7f1a4c8b35';
const RESPOSTA: RutesPunt = {
  estat: 'no_disponible',
  destacada: null,
  alternatives: [],
};

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let token: string;

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
  token = await tokenFor();
});

const tokenFor = (sub = USUARI_ID) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(privateKey);

function appWithRutes() {
  const getRutes = jest.fn(async () => RESPOSTA);
  const service: RutesService = { getRutes };
  const profileStore = { getAccountStatus: async () => null } as unknown as ProfileStore;
  return {
    app: createApp({ rutes: service, supabaseUrl: SUPABASE_URL, jwks, profileStore }),
    getRutes,
  };
}

const getAsUser = (app: ReturnType<typeof createApp>, path: string) =>
  request(app).get(path).set('Authorization', `Bearer ${token}`);

describe('GET /api/v1/punts/{id}/rutes', () => {
  it('retorna la resposta parcial a l’usuari autenticat', async () => {
    const { app, getRutes } = appWithRutes();

    const response = await getAsUser(app, `/api/v1/punts/${ID}/rutes`).query({
      lat: '41.3851',
      lon: '2.1734',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(RESPOSTA);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(getRutes).toHaveBeenCalledWith(ID, { lat: 41.3851, lon: 2.1734 }, USUARI_ID, undefined);
  });

  it('retorna els efectes del tram a la destacada i a la primera alternativa', async () => {
    const { app, getRutes } = appWithRutes();
    const alternativa = {
      sortida: '2026-11-18T10:00:00.000Z',
      arribada: '2026-11-18T10:27:00.000Z',
      duradaSegons: 1620,
      distanciaMetres: 9400,
      transbordaments: 0,
      trams: [
        {
          sequence: 0,
          mode: 'PUBLIC_TRANSPORT' as const,
          efectesAvisos: ['DETOUR' as const, 'UNKNOWN_EFFECT' as const],
        },
      ],
    };
    getRutes.mockResolvedValueOnce({
      estat: 'disponible',
      destacada: alternativa,
      alternatives: [alternativa],
    });

    const response = await getAsUser(app, `/api/v1/punts/${ID}/rutes`).query({ lat: 41, lon: 2 });
    expect(response.status).toBe(200);
    expect(response.body.destacada).toEqual(response.body.alternatives[0]);
    expect(response.body.destacada.trams[0].efectesAvisos).toEqual(['DETOUR', 'UNKNOWN_EFFECT']);
  });

  it('respon 401 sense autenticació', async () => {
    const { app, getRutes } = appWithRutes();

    const response = await request(app).get(`/api/v1/punts/${ID}/rutes?lat=41&lon=2`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthorized');
    expect(getRutes).not.toHaveBeenCalled();
  });

  it('passa l’hora de sortida triada al servei', async () => {
    const { app, getRutes } = appWithRutes();
    const sortida = '2026-11-23T18:30:00.000Z';
    const response = await getAsUser(app, `/api/v1/punts/${ID}/rutes`).query({
      lat: '41.3851',
      lon: '2.1734',
      sortida,
    });

    expect(response.status).toBe(200);
    expect(getRutes).toHaveBeenCalledWith(ID, { lat: 41.3851, lon: 2.1734 }, USUARI_ID, sortida);
  });

  it.each([
    ['id invàlid', '/api/v1/punts/no-es-un-uuid/rutes?lat=41&lon=2'],
    ['lat absent', `/api/v1/punts/${ID}/rutes?lon=2`],
    ['lat buida', `/api/v1/punts/${ID}/rutes?lat=&lon=2`],
    ['lat fora de rang', `/api/v1/punts/${ID}/rutes?lat=91&lon=2`],
    ['lon no numèrica', `/api/v1/punts/${ID}/rutes?lat=41&lon=est`],
    ['lon fora de rang', `/api/v1/punts/${ID}/rutes?lat=41&lon=181`],
    ['sortida invàlida', `/api/v1/punts/${ID}/rutes?lat=41&lon=2&sortida=dema`],
  ])('respon 400 validation_error amb %s', async (_case, path) => {
    const { app, getRutes } = appWithRutes();

    const response = await getAsUser(app, path);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(getRutes).not.toHaveBeenCalled();
  });

  it('respon 503 si el servei de rutes no està configurat', async () => {
    const app = createApp({
      supabaseUrl: SUPABASE_URL,
      jwks,
      profileStore: { getAccountStatus: async () => null } as unknown as ProfileStore,
    });
    const response = await getAsUser(app, `/api/v1/punts/${ID}/rutes?lat=41&lon=2`);

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('database_unavailable');
  });

  it('documenta la ruta i els estats parcials a l’OpenAPI', async () => {
    const response = await request(createApp()).get('/api/v1/openapi.json');
    const operation = response.body.paths['/punts/{id}/rutes'].get;

    expect(response.status).toBe(200);
    expect(operation.responses).toHaveProperty('200');
    expect(operation.responses).toHaveProperty('401');
    expect(operation.responses).toHaveProperty('403');
    expect(operation.responses).toHaveProperty('400');
    expect(operation.responses).toHaveProperty('404');
    expect(operation.responses).toHaveProperty('429');
    expect(operation.responses).toHaveProperty('503');
    expect(operation.security).toEqual([{ BearerSupabase: [] }]);
    expect(response.body.components.schemas.RutesPunt.properties.estat.enum).toEqual([
      'disponible',
      'sense_rutes',
      'no_disponible',
    ]);
    const tram =
      response.body.components.schemas.RutesPunt.properties.alternatives.items.properties.trams
        .items;
    expect(tram.properties.efectesAvisos.items.enum).toContain('UNKNOWN_EFFECT');
    expect(tram.properties.efectesAvisos.items.enum).toContain('DETOUR');
    expect(tram.required).not.toContain('efectesAvisos');
  });
});
