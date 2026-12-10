import { MAX_FOTOS_GALERIA, MAX_FOTOS_PENDENTS, type EstatFotoPunt } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import type { FotosPuntRepository } from '../fotosPunt/fotosPuntRepository';
import { createFotosPuntService } from '../fotosPunt/fotosPuntService';
import { ApiError } from '../middleware/errors';
import { primeraPosicioLliure } from '../observacions/observacionsRepository';
import type { StorageGateway } from '../observacions/storageGateway';
import type { ProfileStore } from '../services/profileService';

/**
 * `GET` (HU31, TG-218) i `POST /api/v1/punts/{id}/fotos` (HU30, TG-216) amb JWT locals, el servei de debò, un repositori
 * en memòria i un Storage fals. L'SQL es prova a `fotosPuntRepository.test.ts` i les regles de la
 * taula, amb pgTAP (`supabase/tests/fotos_punt.test.sql`).
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const MARIA = { auth: 'maria-auth', perfil: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f' };
const PERE = { auth: 'pere-auth', perfil: '0b9f6a52-3c1d-4e8f-9a7b-2d5c6e7f8a90' };
const SENSE_PERFIL = 'sense-perfil-auth';

const MONTSEC = '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const RETIRAT = '9c4f5ea1-4d5e-4f60-b12c-3d4e5f607182';
const ARA = new Date('2026-11-29T12:00:00.000Z');

let bloquejats: Set<string>;
const profileStore = {
  getAccountStatus: async (authUserId: string) => {
    const perfil = [MARIA, PERE].find((u) => u.auth === authUserId);
    return perfil
      ? { perfilId: perfil.perfil, rol: 'usuari' as const, bloquejat: bloquejats.has(perfil.auth) }
      : null;
  },
} as ProfileStore;

/** Les fotos que ja hi ha a la taula, amb el seu estat, per a la galeria. */
let galeria: { id: string; puntId: string; estat: EstatFotoPunt; dataCreacio: Date }[];

/**
 * Com la taula: les posicions són per perfil i punt, i només el Montsec és publicat. `pendents`
 * simula les fotos pendents que el perfil ja té en altres punts.
 */
function memoryRepository() {
  const fotos: { perfilId: string; puntId: string; ordre: number }[] = [];
  const repo: jest.Mocked<FotosPuntRepository> = {
    addFoto: jest.fn(async (perfilId, puntId, foto, _abansDe) => {
      if (puntId !== MONTSEC) return { ok: false, reason: 'punt_not_found' } as const;
      const ordre = primeraPosicioLliure(
        fotos.filter((f) => f.perfilId === perfilId && f.puntId === puntId).map((f) => f.ordre),
      );
      if (ordre === undefined) return { ok: false, reason: 'limit' } as const;
      const propies = fotos.filter((f) => f.perfilId === perfilId).length;
      if (propies + (pendents.get(perfilId) ?? 0) >= MAX_FOTOS_PENDENTS) {
        return { ok: false, reason: 'pending_limit' } as const;
      }
      fotos.push({ perfilId, puntId, ordre });
      return { ok: true, foto: { ...foto, ordre } } as const;
    }),
    listAprovades: jest.fn(async (puntId, limit) => {
      if (puntId !== MONTSEC) return null;
      return galeria
        .filter((f) => f.puntId === puntId && f.estat === 'APROVADA')
        .sort((a, b) => +b.dataCreacio - +a.dataCreacio)
        .slice(0, limit)
        .map((f) => ({ id: f.id, path: `${puntId}/${f.id}.jpg`, dataCreacio: f.dataCreacio }));
    }),
  };
  return repo;
}

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let repo: ReturnType<typeof memoryRepository>;
let storage: jest.Mocked<StorageGateway>;
let app: ReturnType<typeof createApp>;
let ids: number;
let pendents: Map<string, number>;

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
});

beforeEach(() => {
  bloquejats = new Set();
  pendents = new Map();
  galeria = [];
  repo = memoryRepository();
  storage = {
    signedUploadUrls: jest.fn(async (paths) =>
      paths.map((path) => ({ path, token: `token-${path}` })),
    ),
    signedUrls: jest.fn(
      async (paths) => new Map(paths.map((path) => [path, `https://signed.example/${path}`])),
    ),
    remove: jest.fn(),
  };
  ids = 0;
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    fotosPunt: createFotosPuntService(repo, storage, {
      now: () => ARA,
      newId: () => `foto-${++ids}`,
    }),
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

const puja = async (com: string, puntId = MONTSEC, body: unknown = { tipus: 'image/jpeg' }) =>
  request(app)
    .post(`/api/v1/punts/${puntId}/fotos`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send(body as object);

describe('POST /api/v1/punts/{id}/fotos', () => {
  it('201 amb la pujada a la carpeta del punt, pendent de moderació', async () => {
    const res = await puja(MARIA.auth, MONTSEC, { tipus: 'image/webp' });

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    // Sense el perfil al camí: surt a les URL de la galeria (TG-218).
    const path = `${MONTSEC}/foto-1.webp`;
    expect(res.body).toEqual({
      fotoId: 'foto-1',
      ordre: 0,
      path,
      token: `token-${path}`,
      estat: 'PENDENT',
    });
    expect(storage.signedUploadUrls).toHaveBeenCalledWith([path]);
    // Les fotos sense fitxer de fa més de 2 h deixen la posició lliure.
    expect(repo.addFoto).toHaveBeenCalledWith(
      MARIA.perfil,
      MONTSEC,
      { id: 'foto-1', path },
      new Date('2026-11-29T10:00:00.000Z'),
    );
  });

  it('409 photo_limit_reached a la sisena foto del mateix usuari al punt', async () => {
    for (let i = 0; i < 5; i++) expect((await puja(MARIA.auth)).status).toBe(201);

    const res = await puja(MARIA.auth);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('photo_limit_reached');
    // El límit és de cada usuari: un altre encara en pot pujar.
    expect((await puja(PERE.auth)).status).toBe(201);
  });

  it('409 pending_photo_limit_reached amb 20 fotos pendents entre tots els punts', async () => {
    pendents.set(MARIA.perfil, MAX_FOTOS_PENDENTS - 1);
    expect((await puja(MARIA.auth)).status).toBe(201);

    const res = await puja(MARIA.auth);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('pending_photo_limit_reached');
  });

  it('404 punt_not_found si el punt no és publicat', async () => {
    const res = await puja(MARIA.auth, RETIRAT);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('punt_not_found');
  });

  it('400 validation_error amb un tipus que el bucket no accepta o un id que no és UUID', async () => {
    expect((await puja(MARIA.auth, MONTSEC, { tipus: 'application/pdf' })).status).toBe(400);
    // HEIC no: la web de moderació no el pot mostrar.
    expect((await puja(MARIA.auth, MONTSEC, { tipus: 'image/heic' })).status).toBe(400);
    expect((await puja(MARIA.auth, 'montsec')).status).toBe(400);
    // Estricte: el perfil surt del JWT, mai del cos.
    expect(
      (await puja(MARIA.auth, MONTSEC, { tipus: 'image/png', perfilId: PERE.perfil })).status,
    ).toBe(400);
    expect(repo.addFoto).not.toHaveBeenCalled();
  });

  it('401 sense token', async () => {
    const res = await request(app)
      .post(`/api/v1/punts/${MONTSEC}/fotos`)
      .send({ tipus: 'image/jpeg' });
    expect(res.status).toBe(401);
  });

  it('403 account_blocked amb un compte bloquejat', async () => {
    bloquejats.add(MARIA.auth);
    const res = await puja(MARIA.auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('account_blocked');
  });

  it('404 profile_not_found si l’usuari encara no té perfil', async () => {
    const res = await puja(SENSE_PERFIL);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });

  it('503 storage_unavailable si Storage falla, i no ocupa cap posició', async () => {
    storage.signedUploadUrls.mockRejectedValue(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const res = await puja(MARIA.auth);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
    expect(repo.addFoto).not.toHaveBeenCalled();
  });

  it('503 database_unavailable sense DATABASE_URL', async () => {
    app = createApp({ supabaseUrl, jwks, profileStore });
    const res = await puja(MARIA.auth);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it('no demana token a les rutes públiques de /punts', async () => {
    const res = await request(createApp()).get(`/api/v1/punts/${MONTSEC}`);
    expect(res.status).not.toBe(401);
  });
});

describe('GET /api/v1/punts/{id}/fotos', () => {
  const galeriaDe = (puntId = MONTSEC) => request(app).get(`/api/v1/punts/${puntId}/fotos`);

  it('200 públic amb les aprovades, de la més nova a la més antiga i amb URL signades', async () => {
    galeria = [
      { id: 'antiga', puntId: MONTSEC, estat: 'APROVADA', dataCreacio: new Date('2026-11-01') },
      { id: 'pendent', puntId: MONTSEC, estat: 'PENDENT', dataCreacio: new Date('2026-11-20') },
      { id: 'rebutjada', puntId: MONTSEC, estat: 'REBUTJADA', dataCreacio: new Date('2026-11-21') },
      { id: 'nova', puntId: MONTSEC, estat: 'APROVADA', dataCreacio: new Date('2026-11-10') },
    ];
    const res = await galeriaDe();

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=300');
    expect(res.body).toEqual([
      {
        id: 'nova',
        url: `https://signed.example/${MONTSEC}/nova.jpg`,
        dataCreacio: '2026-11-10T00:00:00.000Z',
      },
      {
        id: 'antiga',
        url: `https://signed.example/${MONTSEC}/antiga.jpg`,
        dataCreacio: '2026-11-01T00:00:00.000Z',
      },
    ]);
    // Ni les pendents ni les rebutjades arriben a signar-se.
    expect(storage.signedUrls).toHaveBeenCalledWith([
      `${MONTSEC}/nova.jpg`,
      `${MONTSEC}/antiga.jpg`,
    ]);
    expect(repo.listAprovades).toHaveBeenCalledWith(MONTSEC, MAX_FOTOS_GALERIA);
  });

  it('200 amb una llista buida si el punt no té cap foto aprovada', async () => {
    galeria = [{ id: 'pendent', puntId: MONTSEC, estat: 'PENDENT', dataCreacio: ARA }];
    const res = await galeriaDe();
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('treu les fotos que Storage no troba', async () => {
    galeria = [
      { id: 'a', puntId: MONTSEC, estat: 'APROVADA', dataCreacio: ARA },
      { id: 'b', puntId: MONTSEC, estat: 'APROVADA', dataCreacio: ARA },
    ];
    storage.signedUrls.mockResolvedValue(
      new Map([
        [`${MONTSEC}/a.jpg`, null],
        [`${MONTSEC}/b.jpg`, 'https://signed.example/b'],
      ]),
    );
    const res = await galeriaDe();
    expect(res.body.map((f: { id: string }) => f.id)).toEqual(['b']);
  });

  it('404 punt_not_found si el punt no és publicat, encara que tingui fotos aprovades', async () => {
    galeria = [{ id: 'retirada', puntId: RETIRAT, estat: 'APROVADA', dataCreacio: ARA }];
    const res = await galeriaDe(RETIRAT);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('punt_not_found');
    expect(storage.signedUrls).not.toHaveBeenCalled();
  });

  it('400 validation_error si l’id no és un UUID', async () => {
    const res = await galeriaDe('montsec');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });

  it('503 storage_unavailable si Storage falla', async () => {
    galeria = [{ id: 'a', puntId: MONTSEC, estat: 'APROVADA', dataCreacio: ARA }];
    storage.signedUrls.mockRejectedValue(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const res = await galeriaDe();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
  });

  it('503 database_unavailable sense DATABASE_URL', async () => {
    app = createApp({ supabaseUrl, jwks, profileStore });
    const res = await galeriaDe();
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });
});

describe('/punts/{id}/fotos a l’OpenAPI', () => {
  it('documenta la ruta amb els seus errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const ruta = res.body.paths['/punts/{id}/fotos'];
    expect(Object.keys(ruta)).toEqual(['get', 'post']);
    // La galeria és pública; pujar-ne una, no.
    expect(ruta.get.security).toBeUndefined();
    expect(Object.keys(ruta.get.responses)).toEqual(['200', '400', '404', '503']);
    expect(Object.keys(res.body.components.schemas.FotoPunt.properties)).toEqual([
      'id',
      'url',
      'dataCreacio',
    ]);
    expect(ruta.post.security).toEqual([{ BearerSupabase: [] }]);
    expect(Object.keys(ruta.post.responses)).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '404', '409', '503']),
    );
    expect(res.body.components.schemas.FotoPuntNova.properties.tipus.enum).toEqual([
      'image/jpeg',
      'image/png',
      'image/webp',
    ]);
    expect(res.body.components.schemas.PujadaFotoPunt.properties.estat.enum).toEqual([
      'PENDENT',
      'APROVADA',
      'REBUTJADA',
    ]);
  });
});
