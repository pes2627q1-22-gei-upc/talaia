import {
  MAX_MIRADORS_PERSONALS,
  MAX_NOM_MIRADOR,
  type MiradorPersonal,
  type MiradorPersonalNou,
} from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import type { MiradorsRepository } from '../miradors/miradorsRepository';
import { createMiradorsService } from '../miradors/miradorsService';
import type { ProfileStore } from '../services/profileService';

/**
 * `POST`, `GET`, `PATCH` i `DELETE /api/v1/perfil/miradors` (HU51, TG-309) amb JWT locals, perfils
 * en memòria i un repositori en memòria que, com la base de dades, filtra pel perfil, té el límit i
 * no deixa dos noms iguals (sense majúscules). L'SQL es prova a `miradorsRepository.test.ts`.
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const MARIA = { auth: 'maria-auth', perfil: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f' };
const PERE = { auth: 'pere-auth', perfil: '0b9f6a52-3c1d-4e8f-9a7b-2d5c6e7f8a90' };
const SENSE_PERFIL = 'sense-perfil-auth';

const TURO: MiradorPersonalNou = { nom: 'Turó de casa', lat: 41.6422, lon: 2.0187 };
const PRADES: MiradorPersonalNou = { nom: 'Prades', lat: 41.31, lon: 0.98 };
/** Andorra la Vella: dins del rang de WGS84, però fora del contorn de Catalunya. */
const ANDORRA = { lat: 42.5063, lon: 1.5218 };
const NO_EXISTEIX = '9c4f5ea1-4d5e-4f60-b12c-3d4e5f607182';

let bloquejats: Set<string>;
const profileStore = {
  getAccountStatus: async (authUserId: string) => {
    const perfil = [MARIA, PERE].find((u) => u.auth === authUserId);
    return perfil
      ? { perfilId: perfil.perfil, rol: 'usuari' as const, bloquejat: bloquejats.has(perfil.auth) }
      : null;
  },
} as ProfileStore;

/** Com la taula: files per perfil, `MAX_MIRADORS_PERSONALS` i l'índex únic `(perfil_id, lower(nom))`. */
function memoryRepository() {
  const files: (MiradorPersonal & { perfilId: string })[] = [];
  let rellotge = Date.parse('2026-12-06T19:00:00.000Z');
  let seguent = 0;
  const nomOcupat = (perfilId: string, nom: string, excepte?: string) =>
    files.some(
      (f) =>
        f.perfilId === perfilId && f.id !== excepte && f.nom.toLowerCase() === nom.toLowerCase(),
    );
  const sensePerfil = ({ perfilId: _perfilId, ...mirador }: (typeof files)[number]) => mirador;
  const repo: jest.Mocked<MiradorsRepository> = {
    list: jest.fn(async (perfilId: string) =>
      files
        .filter((f) => f.perfilId === perfilId)
        .sort((a, b) => b.dataCreacio.localeCompare(a.dataCreacio))
        .map(sensePerfil),
    ),
    create: jest.fn(async (perfilId: string, nou: MiradorPersonalNou) => {
      const meus = files.filter((f) => f.perfilId === perfilId);
      if (meus.length >= MAX_MIRADORS_PERSONALS) return { ok: false, reason: 'limit' } as const;
      if (meus.some((f) => f.lat === nou.lat && f.lon === nou.lon)) {
        return { ok: false, reason: 'nearby' } as const;
      }
      if (nomOcupat(perfilId, nou.nom)) return { ok: false, reason: 'name_taken' } as const;
      rellotge += 60_000;
      const data = new Date(rellotge).toISOString();
      const fila = {
        id: `00000000-0000-4000-8000-${String(++seguent).padStart(12, '0')}`,
        perfilId,
        ...nou,
        dataCreacio: data,
        dataActualitzacio: data,
      };
      files.push(fila);
      return { ok: true, mirador: sensePerfil(fila) } as const;
    }),
    rename: jest.fn(async (perfilId: string, id: string, nom: string) => {
      const fila = files.find((f) => f.perfilId === perfilId && f.id === id);
      if (!fila) return { ok: false, reason: 'not_found' } as const;
      if (nomOcupat(perfilId, nom, id)) return { ok: false, reason: 'name_taken' } as const;
      rellotge += 60_000;
      Object.assign(fila, { nom, dataActualitzacio: new Date(rellotge).toISOString() });
      return { ok: true, mirador: sensePerfil(fila) } as const;
    }),
    remove: jest.fn(async (perfilId: string, id: string) => {
      const i = files.findIndex((f) => f.perfilId === perfilId && f.id === id);
      if (i < 0) return false;
      files.splice(i, 1);
      return true;
    }),
  };
  return repo;
}

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let repo: ReturnType<typeof memoryRepository>;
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
  repo = memoryRepository();
  app = createApp({ supabaseUrl, jwks, profileStore, miradors: createMiradorsService(repo) });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const tokenFor = (sub: string) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(privateKey);

const URL = '/api/v1/perfil/miradors';

const desa = async (com: string, body: unknown) =>
  request(app)
    .post(URL)
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send(body as object);

const llista = async (com: string) =>
  request(app)
    .get(URL)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

const reanomena = async (com: string, id: string, body: unknown) =>
  request(app)
    .patch(`${URL}/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send(body as object);

const esborra = async (com: string, id: string) =>
  request(app)
    .delete(`${URL}/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

const noms = (res: request.Response) => (res.body as MiradorPersonal[]).map((m) => m.nom);

describe('POST /api/v1/perfil/miradors', () => {
  it('201 amb el mirador desat, sense memòria cau i amb el perfil del JWT', async () => {
    const res = await desa(MARIA.auth, TURO);

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: expect.any(String),
      ...TURO,
      dataCreacio: '2026-12-06T19:01:00.000Z',
      dataActualitzacio: '2026-12-06T19:01:00.000Z',
    });
    expect(repo.create).toHaveBeenCalledWith(MARIA.perfil, TURO);
  });

  it('treu els espais dels extrems del nom', async () => {
    const res = await desa(MARIA.auth, { ...TURO, nom: '  Turó de casa  ' });
    expect(res.status).toBe(201);
    expect(repo.create).toHaveBeenCalledWith(MARIA.perfil, TURO);
  });

  it(`accepta un nom de ${MAX_NOM_MIRADOR} caràcters`, async () => {
    const nom = 'a'.repeat(MAX_NOM_MIRADOR);
    expect((await desa(MARIA.auth, { ...TURO, nom })).status).toBe(201);
  });

  it.each<[string, unknown]>([
    ['falta el nom', { lat: TURO.lat, lon: TURO.lon }],
    ['el nom és buit', { ...TURO, nom: '   ' }],
    [`el nom passa de ${MAX_NOM_MIRADOR} caràcters`, { ...TURO, nom: 'a'.repeat(61) }],
    ['el nom no és un text', { ...TURO, nom: 42 }],
    ['el nom porta el caràcter nul', { ...TURO, nom: 'Turó\u0000' }],
    ['falta lat', { nom: TURO.nom, lon: TURO.lon }],
    ['lat és un text', { ...TURO, lat: '41.6422' }],
    ['lat és fora de rang', { ...TURO, lat: 91 }],
    ['lon és fora de rang', { ...TURO, lon: -181 }],
    ['porta perfilId (l’usuari només surt del JWT)', { ...TURO, perfilId: PERE.perfil }],
    ['porta un camp desconegut', { ...TURO, publica: true }],
    ['el cos és buit', undefined],
  ])('400 validation_error si %s', async (_cas, body) => {
    const res = await desa(MARIA.auth, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('422 fora_de_catalunya amb un punt d’Andorra', async () => {
    const res = await desa(MARIA.auth, { ...TURO, ...ANDORRA });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('fora_de_catalunya');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('409 viewpoint_name_taken amb el mateix nom en majúscules', async () => {
    expect((await desa(MARIA.auth, TURO)).status).toBe(201);
    const res = await desa(MARIA.auth, { ...PRADES, nom: 'TURÓ DE CASA' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('viewpoint_name_taken');
  });

  it('un altre usuari sí que pot fer servir el mateix nom i el mateix lloc', async () => {
    expect((await desa(MARIA.auth, TURO)).status).toBe(201);
    expect((await desa(PERE.auth, TURO)).status).toBe(201);
  });

  it('409 viewpoint_already_exists amb un altre mirador seu al mateix lloc', async () => {
    expect((await desa(MARIA.auth, TURO)).status).toBe(201);
    const res = await desa(MARIA.auth, { ...TURO, nom: 'Un altre nom' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('viewpoint_already_exists');
  });

  it(`409 viewpoint_limit_reached amb ${MAX_MIRADORS_PERSONALS} miradors`, async () => {
    for (let i = 0; i < MAX_MIRADORS_PERSONALS; i++) {
      const res = await desa(MARIA.auth, { nom: `Mirador ${i}`, lat: 41.5 + i / 1000, lon: 2 });
      expect(res.status).toBe(201);
    }
    const res = await desa(MARIA.auth, PRADES);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('viewpoint_limit_reached');
    // El límit és per usuari.
    expect((await desa(PERE.auth, PRADES)).status).toBe(201);
  });
});

describe('GET /api/v1/perfil/miradors', () => {
  it('[] si no en té cap', async () => {
    const res = await llista(MARIA.auth);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual([]);
  });

  it('només els de l’usuari del JWT, els més nous primer', async () => {
    await desa(MARIA.auth, TURO);
    await desa(MARIA.auth, PRADES);
    await desa(PERE.auth, { ...TURO, nom: 'El d’en Pere' });

    expect(noms(await llista(MARIA.auth))).toEqual(['Prades', 'Turó de casa']);
    expect(noms(await llista(PERE.auth))).toEqual(['El d’en Pere']);
    expect(repo.list).toHaveBeenCalledWith(MARIA.perfil);
  });
});

describe('PATCH /api/v1/perfil/miradors/{id}', () => {
  it('canvia el nom i torna el mirador amb dataActualitzacio nova', async () => {
    const { body: creat } = await desa(MARIA.auth, TURO);

    const res = await reanomena(MARIA.auth, creat.id, { nom: '  Turó del darrere  ' });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      ...creat,
      nom: 'Turó del darrere',
      dataActualitzacio: '2026-12-06T19:02:00.000Z',
    });
    expect(noms(await llista(MARIA.auth))).toEqual(['Turó del darrere']);
  });

  it('pot canviar només les majúscules del seu propi nom', async () => {
    const { body: creat } = await desa(MARIA.auth, TURO);
    const res = await reanomena(MARIA.auth, creat.id, { nom: 'TURÓ DE CASA' });
    expect(res.status).toBe(200);
  });

  it('409 viewpoint_name_taken amb el nom d’un altre mirador seu', async () => {
    await desa(MARIA.auth, TURO);
    const { body: prades } = await desa(MARIA.auth, PRADES);
    const res = await reanomena(MARIA.auth, prades.id, { nom: 'turó de casa' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('viewpoint_name_taken');
  });

  it('404 viewpoint_not_found amb el mirador d’un altre usuari, sense canviar-lo', async () => {
    const { body: delPere } = await desa(PERE.auth, TURO);
    const res = await reanomena(MARIA.auth, delPere.id, { nom: 'Robat' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('viewpoint_not_found');
    expect(noms(await llista(PERE.auth))).toEqual(['Turó de casa']);
  });

  it('404 viewpoint_not_found amb un id que no existeix', async () => {
    const res = await reanomena(MARIA.auth, NO_EXISTEIX, { nom: 'Nou' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('viewpoint_not_found');
  });

  it.each<[string, string, unknown]>([
    ['l’id no és un UUID', 'turo', { nom: 'Nou' }],
    ['el nom és buit', NO_EXISTEIX, { nom: '' }],
    ['el cos és buit', NO_EXISTEIX, {}],
    ['vol moure el mirador (lat i lon no es poden canviar)', NO_EXISTEIX, { nom: 'Nou', lat: 41 }],
  ])('400 validation_error si %s', async (_cas, id, body) => {
    const res = await reanomena(MARIA.auth, id, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.rename).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/v1/perfil/miradors/{id}', () => {
  it('204 i ja no surt a la llista; un segon DELETE respon 404', async () => {
    const { body: creat } = await desa(MARIA.auth, TURO);

    const res = await esborra(MARIA.auth, creat.id);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect((await llista(MARIA.auth)).body).toEqual([]);

    const segon = await esborra(MARIA.auth, creat.id);
    expect(segon.status).toBe(404);
    expect(segon.body.error.code).toBe('viewpoint_not_found');
  });

  it('404 viewpoint_not_found amb el mirador d’un altre usuari, sense esborrar-lo', async () => {
    const { body: delPere } = await desa(PERE.auth, TURO);
    const res = await esborra(MARIA.auth, delPere.id);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('viewpoint_not_found');
    expect(noms(await llista(PERE.auth))).toEqual(['Turó de casa']);
  });

  it('400 validation_error si l’id no és un UUID', async () => {
    const res = await esborra(MARIA.auth, 'turo');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('autenticació i disponibilitat', () => {
  const rutes: [string, (r: ReturnType<typeof request>) => request.Test][] = [
    ['POST /perfil/miradors', (r) => r.post(URL).send(TURO)],
    ['GET /perfil/miradors', (r) => r.get(URL)],
    ['PATCH /perfil/miradors/{id}', (r) => r.patch(`${URL}/${NO_EXISTEIX}`).send({ nom: 'Nou' })],
    ['DELETE /perfil/miradors/{id}', (r) => r.delete(`${URL}/${NO_EXISTEIX}`)],
  ];

  it.each(rutes)('%s: 401 unauthorized sense token', async (_ruta, crida) => {
    const res = await crida(request(app));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
  });

  it.each(rutes)('%s: 403 account_blocked amb el compte bloquejat', async (_ruta, crida) => {
    bloquejats.add(MARIA.auth);
    const res = await crida(request(app)).set(
      'Authorization',
      `Bearer ${await tokenFor(MARIA.auth)}`,
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('account_blocked');
  });

  it.each(rutes)('%s: 404 profile_not_found sense perfil', async (_ruta, crida) => {
    const res = await crida(request(app)).set(
      'Authorization',
      `Bearer ${await tokenFor(SENSE_PERFIL)}`,
    );
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });

  it.each(rutes)('%s: 503 database_unavailable sense DATABASE_URL', async (_ruta, crida) => {
    const senseBd = createApp({ supabaseUrl, jwks, profileStore });
    const res = await crida(request(senseBd)).set(
      'Authorization',
      `Bearer ${await tokenFor(MARIA.auth)}`,
    );
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it('503 database_unavailable si la base de dades cau', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    repo.list.mockRejectedValueOnce(new Error('connection terminated'));
    const res = await llista(MARIA.auth);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it('PATCH sense id: 404 not_found, la ruta no existeix', async () => {
    const res = await request(app)
      .patch(URL)
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`)
      .send({ nom: 'Nou' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
});

describe('OpenAPI', () => {
  it('documenta les quatre rutes amb els codis d’error', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    const coleccio = res.body.paths['/perfil/miradors'];
    const element = res.body.paths['/perfil/miradors/{id}'];

    expect(Object.keys(coleccio.post.responses)).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '404', '409', '422']),
    );
    expect(Object.keys(coleccio.get.responses)).toEqual(
      expect.arrayContaining(['200', '401', '403', '404']),
    );
    expect(Object.keys(element.patch.responses)).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '404', '409']),
    );
    expect(Object.keys(element.delete.responses)).toEqual(
      expect.arrayContaining(['204', '400', '401', '403', '404']),
    );
    expect(res.body.components.schemas).toEqual(
      expect.objectContaining({
        MiradorPersonal: expect.any(Object),
        MiradorPersonalNou: expect.any(Object),
        MiradorPersonalCanvis: expect.any(Object),
      }),
    );
  });
});
