import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import { createDatabaseProfileStore } from '../services/profileService';
import { fakeDb } from '../testing/fakeDb';

/**
 * `/api/v1/perfil` quan l'API no té base de dades, i el seu contracte a l'OpenAPI. El flux amb
 * perfil (201/200, GET, PATCH, 401 i 503 del JWKS) és a `app.test.ts`.
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

let token: string;
let jwks: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('ES256');
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
  token = await new SignJWT({ email: 'maria@example.com', role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setSubject('user-123')
    .setIssuer(issuer)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(privateKey);
});

describe('/api/v1/perfil sense DATABASE_URL', () => {
  it.each(['post', 'get', 'patch', 'delete'] as const)(
    'amb un JWT vàlid, %s respon 503 database_unavailable',
    async (method) => {
      const res = await request(createApp({ supabaseUrl, jwks }))
        [method]('/api/v1/perfil')
        .set('Authorization', `Bearer ${token}`)
        .send({ nom: 'Maria' });
      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        error: { code: 'database_unavailable', message: expect.any(String) },
      });
    },
  );

  it('sense JWT continua sent un 401: el token es mira abans que la base de dades', async () => {
    const res = await request(createApp({ supabaseUrl, jwks })).post('/api/v1/perfil');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
  });
});

describe('POST /api/v1/perfil a l’OpenAPI', () => {
  it('documenta el cos opcional, les dues respostes bones i els errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const perfil = res.body.paths['/perfil'].post;
    expect(perfil.tags).toEqual(['Auth']);
    expect(perfil.requestBody.required).toBe(false);
    expect(perfil.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/ProfileEnsureBody',
    );
    expect(Object.keys(perfil.responses).sort()).toEqual(['200', '201', '401', '403', '503']);
    expect(perfil.responses['201'].content['application/json'].schema.$ref).toBe(
      '#/components/schemas/ProfileEnsureResponse',
    );

    const { ProfileEnsureBody, ProfileEnsureResponse, Perfil } = res.body.components.schemas;
    expect(ProfileEnsureBody.properties.nom).toMatchObject({ type: 'string', maxLength: 100 });
    expect(ProfileEnsureBody.required).toBeUndefined();
    expect(ProfileEnsureResponse.required).toEqual(['created', 'profile']);
    expect(ProfileEnsureResponse.properties.profile.$ref).toBe('#/components/schemas/Perfil');
    expect(Object.keys(Perfil.properties)).toEqual([
      'id',
      'rol',
      'authUserId',
      'email',
      'nom',
      'avatarUrl',
      'dataCreacio',
      'dataActualitzacio',
    ]);
  });
});

describe('GET i PATCH /api/v1/perfil a l’OpenAPI', () => {
  it('documenten el perfil, el cos del PATCH i els errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const { get, patch } = res.body.paths['/perfil'];
    expect(Object.keys(get.responses).sort()).toEqual(['200', '401', '403', '404', '503']);
    expect(get.responses['200'].content['application/json'].schema.$ref).toBe(
      '#/components/schemas/Perfil',
    );
    expect(Object.keys(patch.responses).sort()).toEqual(['200', '400', '401', '403', '404', '503']);
    expect(patch.requestBody.required).toBe(true);

    const { PerfilCanvis } = res.body.components.schemas;
    expect(PerfilCanvis).toMatchObject({
      required: ['nom'],
      additionalProperties: false,
      properties: { nom: { type: 'string', minLength: 1, maxLength: 100 } },
    });
  });
});

describe('DELETE /api/v1/perfil a l’OpenAPI', () => {
  it('documenta el 204 sense cos i els errors de les rutes autenticades', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const operation = res.body.paths['/perfil'].delete;
    expect(operation.tags).toEqual(['Auth']);
    expect(operation.security).toEqual([{ BearerSupabase: [] }]);
    expect(Object.keys(operation.responses).sort()).toEqual(['204', '401', '403', '503']);
    expect(operation.responses['204'].content).toBeUndefined();
  });
});

describe('DELETE /api/v1/perfil amb fotos privades (TG-200)', () => {
  it('si les fotos s’esborren però després falla la base de dades, respon 500 i el compte es queda', async () => {
    const { db, queries } = fakeDb([[{ name: 'perfil-1/registre-1/foto-1.jpg' }]], {
      failOn: /^delete from auth\.users/,
    });
    const storage = {
      signedUploadUrls: jest.fn(),
      signedUrls: jest.fn(),
      remove: jest.fn(async (_paths: string[]) => undefined),
    };
    const store = createDatabaseProfileStore(db, { storage });
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await request(
      createApp({
        supabaseUrl,
        jwks,
        profileStore: {
          ...store,
          getAccountStatus: async () => ({ perfilId: 'perfil-1', rol: 'usuari', bloquejat: false }),
        },
      }),
    )
      .delete('/api/v1/perfil')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    expect(storage.remove).toHaveBeenCalledWith(['perfil-1/registre-1/foto-1.jpg']);
    // L'esborrat d'Auth (el que fa caure el perfil en cascada) ha fallat: el compte no s'ha tocat.
    expect(queries.map((q) => q.sql)).toEqual([
      expect.stringContaining('from storage.objects'),
      // El bucket `fotos-punts` (TG-216): sense fotos, no cal Storage.
      expect.stringContaining('from storage.objects'),
      'delete from auth.users where id = $1',
    ]);
    errorLog.mockRestore();
  });
});
