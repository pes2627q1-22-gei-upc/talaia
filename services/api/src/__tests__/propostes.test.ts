import type { EstatPunt, PuntProposatNou } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import { MAX_PROPOSTES_PENDENTS, type PropostesRepository } from '../punts/propostesRepository';
import { createPropostesService } from '../punts/propostesService';
import type { PuntMapa, PuntsRepository } from '../punts/puntsRepository';
import { createDefaultPuntsService } from '../punts/puntsService';
import type { ProfileStore } from '../services/profileService';

/**
 * `POST /api/v1/punts` (HU28, TG-214) amb JWT locals, perfils en memòria i un catàleg en memòria
 * que comparteixen el repositori de propostes i el de `GET /punts`, que, com la consulta, només
 * llegeix els `PUBLICAT`. L'SQL es prova a `propostesRepository.test.ts`.
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const MARIA = { auth: 'maria-auth', perfil: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f' };
const SENSE_PERFIL = 'sense-perfil-auth';

const MOLA: PuntProposatNou = {
  nom: 'Mirador de la Mola',
  municipi: 'Matadepera',
  descripcio: "Esplanada amb l'horitzó obert al sud.",
  lat: 41.6422,
  lon: 2.0187,
};
/** Andorra la Vella: dins de la caixa de Catalunya, però fora del contorn de l'ICGC. */
const ANDORRA = { lat: 42.5063, lon: 1.5218 };

let bloquejats: Set<string>;
const profileStore = {
  getAccountStatus: async (authUserId: string) =>
    authUserId === MARIA.auth
      ? { perfilId: MARIA.perfil, rol: 'usuari' as const, bloquejat: bloquejats.has(authUserId) }
      : null,
} as ProfileStore;

type Fila = PuntMapa & { estat: EstatPunt; creadorId: string | null };

/** El catàleg: un punt oficial publicat i el que hi afegeixin les propostes. */
function memoryCatalog() {
  const files: Fila[] = [
    {
      id: 'montsec',
      nom: 'Observatori del Montsec',
      municipi: 'Àger',
      lat: 42.0244,
      lon: 0.7364,
      index: null,
      estat: 'PUBLICAT',
      creadorId: null,
    },
  ];
  const punts: PuntsRepository = {
    listPublished: async () => files.filter((f) => f.estat === 'PUBLICAT'),
    indexVersion: async () => null,
    findPublished: async () => undefined,
    indexHores: async () => [],
    findPublishedMany: async () => [],
    valoracioLloc: async () => null,
    indexHoresMany: async () => [],
  };
  const propostes: jest.Mocked<PropostesRepository> = {
    create: jest.fn(async (perfilId: string, nou: PuntProposatNou) => {
      const pendents = files.filter((f) => f.creadorId === perfilId && f.estat === 'PENDENT');
      if (pendents.length >= MAX_PROPOSTES_PENDENTS) return { ok: false, reason: 'limit' } as const;
      if (pendents.some((f) => f.nom.toLowerCase() === nou.nom.toLowerCase())) {
        return { ok: false, reason: 'duplicate' } as const;
      }
      const id = `00000000-0000-4000-8000-${String(files.length).padStart(12, '0')}`;
      files.push({ id, ...nou, index: null, estat: 'PENDENT', creadorId: perfilId });
      return {
        ok: true,
        punt: { id, ...nou, estat: 'PENDENT', dataCreacio: '2026-11-29T10:00:00.000Z' },
      } as const;
    }),
  };
  return { files, punts, propostes };
}

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let catalog: ReturnType<typeof memoryCatalog>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
});

beforeEach(() => {
  bloquejats = new Set();
  catalog = memoryCatalog();
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    punts: createDefaultPuntsService(catalog.punts),
    propostes: createPropostesService(catalog.propostes),
  });
});

const tokenFor = (sub: string) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(privateKey);

const proposa = async (body: unknown, com = MARIA.auth) =>
  request(app)
    .post('/api/v1/punts')
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send(body as object);

describe('POST /api/v1/punts', () => {
  it('201 amb la proposta PENDENT, sense Location (GET /punts/{id} no la trobaria)', async () => {
    const res = await proposa(MOLA);

    expect(res.status).toBe(201);
    expect(res.headers.location).toBeUndefined();
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: expect.any(String),
      ...MOLA,
      estat: 'PENDENT',
      dataCreacio: '2026-11-29T10:00:00.000Z',
    });
    expect(catalog.propostes.create).toHaveBeenCalledWith(MARIA.perfil, MOLA);
  });

  it('treu els espais dels extrems dels textos', async () => {
    const res = await proposa({ ...MOLA, nom: '  Mirador de la Mola  ' });
    expect(res.status).toBe(201);
    expect(catalog.propostes.create).toHaveBeenCalledWith(MARIA.perfil, MOLA);
  });

  it('la proposta no surt al GET /punts, que continua sent públic', async () => {
    expect((await proposa(MOLA)).status).toBe(201);

    const res = await request(app).get('/api/v1/punts');
    expect(res.status).toBe(200);
    expect(res.body.features.map((f: { properties: { nom: string } }) => f.properties.nom)).toEqual(
      ['Observatori del Montsec'],
    );
  });

  it.each([
    ['falta el nom', { municipi: MOLA.municipi, descripcio: MOLA.descripcio, lat: 41.6, lon: 2 }],
    ['el nom és buit', { ...MOLA, nom: '   ' }],
    ['la descripció passa de 1000 caràcters', { ...MOLA, descripcio: 'a'.repeat(1001) }],
    ['lat és un text', { ...MOLA, lat: '41.6422' }],
    ['lat i lon són intercanviades (fora de la caixa)', { ...MOLA, lat: MOLA.lon, lon: MOLA.lat }],
    ['porta estat', { ...MOLA, estat: 'PUBLICAT' }],
    ['porta origen', { ...MOLA, origen: 'OFICIAL' }],
    ['porta creadorId', { ...MOLA, creadorId: MARIA.perfil }],
  ])('400 validation_error si %s', async (_cas, body) => {
    const res = await proposa(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(catalog.propostes.create).not.toHaveBeenCalled();
  });

  it("422 fora_de_catalunya amb un punt d'Andorra, que és dins de la caixa", async () => {
    const res = await proposa({ ...MOLA, ...ANDORRA });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('fora_de_catalunya');
    expect(catalog.propostes.create).not.toHaveBeenCalled();
  });

  it('401 sense token, i el GET /punts del mateix camí no en demana', async () => {
    const res = await request(app).post('/api/v1/punts').send(MOLA);
    expect(res.status).toBe(401);
    expect((await request(app).get('/api/v1/punts')).status).toBe(200);
  });

  it('403 account_blocked si el compte està bloquejat', async () => {
    bloquejats.add(MARIA.auth);
    const res = await proposa(MOLA);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('account_blocked');
    expect(catalog.propostes.create).not.toHaveBeenCalled();
  });

  it('404 profile_not_found si encara no té perfil', async () => {
    const res = await proposa(MOLA, SENSE_PERFIL);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });

  it('409 proposal_already_exists amb una altra proposta pendent del mateix nom', async () => {
    expect((await proposa(MOLA)).status).toBe(201);
    const res = await proposa({ ...MOLA, nom: 'MIRADOR DE LA MOLA', lat: 41.7 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('proposal_already_exists');
  });

  it(`409 proposal_limit_reached amb ${MAX_PROPOSTES_PENDENTS} propostes pendents`, async () => {
    for (let i = 0; i < MAX_PROPOSTES_PENDENTS; i++) {
      expect((await proposa({ ...MOLA, nom: `Punt ${i}` })).status).toBe(201);
    }
    const res = await proposa({ ...MOLA, nom: 'Un de més' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('proposal_limit_reached');
  });

  it('500 internal_error si la base de dades falla per un motiu inesperat', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    catalog.propostes.create.mockRejectedValueOnce(new Error('connection terminated'));
    const res = await proposa(MOLA);
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
  });

  it('503 database_unavailable sense DATABASE_URL', async () => {
    const senseBd = createApp({ supabaseUrl, jwks, profileStore });
    const res = await request(senseBd)
      .post('/api/v1/punts')
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`)
      .send(MOLA);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it("surt a l'OpenAPI amb els codis d'error", async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    const post = res.body.paths['/punts'].post;
    expect(Object.keys(post.responses)).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '409', '422']),
    );
    expect(post.responses['201'].headers).toBeUndefined();
    expect(res.body.paths['/punts'].get).toBeDefined();
  });
});
