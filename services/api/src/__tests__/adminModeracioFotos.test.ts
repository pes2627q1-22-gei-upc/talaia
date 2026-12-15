import {
  MAX_FOTOS_PUNT,
  type EstatFotoPunt,
  type FotoPendent,
  type FotoPunt,
} from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import type { FotosPuntRepository } from '../fotosPunt/fotosPuntRepository';
import { createFotosPuntService } from '../fotosPunt/fotosPuntService';
import { ApiError } from '../middleware/errors';
import type { ModeracioRepository } from '../moderacio/moderacioRepository';
import { createModeracioService } from '../moderacio/moderacioService';
import { primeraPosicioLliure } from '../observacions/observacionsRepository';
import type { StorageGateway } from '../observacions/storageGateway';
import type { AccountStatus, ProfileStore } from '../services/profileService';

/**
 * `/admin/moderacio/fotos` (HU40, TG-220). La taula `fotos_punt` i el bucket `fotos-punts` viuen en
 * memòria i els comparteixen el servei de fotos de debò (`POST` i `GET /punts/{id}/fotos`, TG-216 i
 * TG-218) i el de moderació: així es fa el flux sencer, de la pujada a la galeria. L'SQL es prova a
 * `moderacioRepository.test.ts`.
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const COMPTES: Record<string, AccountStatus> = {
  admin: { perfilId: '0b9f6a52-3c1d-4e8f-9a7b-2d5c6e7f8a90', rol: 'admin', bloquejat: false },
  maria: { perfilId: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f', rol: 'usuari', bloquejat: false },
  'admin-bloquejat': {
    perfilId: '3c4d5e6f-0a2b-4c1d-8e9f-6a7b8c9d0e1f',
    rol: 'admin',
    bloquejat: true,
  },
};
const MARIA = COMPTES.maria!.perfilId;
const profileStore = {
  getAccountStatus: async (authUserId: string) => COMPTES[authUserId] ?? null,
} as ProfileStore;

const MONTSEC = { id: '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f', nom: 'Mirador del Montsec' };
const NO_EXISTEIX = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

type Fila = {
  id: string;
  puntId: string;
  perfilId: string;
  path: string;
  estat: EstatFotoPunt;
  ordre: number;
  dataCreacio: Date;
};

let taula: Fila[];
/** Els camins que tenen fitxer al bucket. */
let bucket: Set<string>;
let storage: jest.Mocked<StorageGateway>;
let app: ReturnType<typeof createApp>;
let seq: number;

/** `fotos_punt` des de la fitxa: com a la taula, totes les posicions compten, sigui quin sigui l'estat. */
const fotosRepository: FotosPuntRepository = {
  async addFoto(perfilId, puntId, foto) {
    if (puntId !== MONTSEC.id) return { ok: false, reason: 'punt_not_found' } as const;
    const ordre = primeraPosicioLliure(
      taula.filter((f) => f.perfilId === perfilId && f.puntId === puntId).map((f) => f.ordre),
      MAX_FOTOS_PUNT,
    );
    if (ordre === undefined) return { ok: false, reason: 'limit' } as const;
    taula.push({ ...foto, puntId, perfilId, estat: 'PENDENT', ordre, dataCreacio: new Date() });
    return { ok: true, foto: { ...foto, ordre } } as const;
  },
  async listAprovades(puntId, limit) {
    if (puntId !== MONTSEC.id) return null;
    return taula
      .filter((f) => f.puntId === puntId && f.estat === 'APROVADA' && bucket.has(f.path))
      .slice(0, limit)
      .map(({ id, path, dataCreacio }) => ({ id, path, dataCreacio }));
  },
};

/**
 * La mateixa taula des de la moderació, amb la condició `pujada` de les consultes reals: només es
 * modera una foto `PENDENT` que té el fitxer al bucket. `rebutjaFoto` desfà l'esborrat si
 * `removeFile` llança.
 */
const moderacioRepository: ModeracioRepository = {
  listPuntsPendents: async () => [],
  moderaPunt: async () => undefined,
  estatPunt: async () => undefined,
  listFotosPendents: async () =>
    taula
      .filter((f) => f.estat === 'PENDENT' && bucket.has(f.path))
      .sort((a, b) => +a.dataCreacio - +b.dataCreacio)
      .map((f) => ({
        id: f.id,
        puntId: f.puntId,
        puntNom: MONTSEC.nom,
        path: f.path,
        creadorId: f.perfilId,
        creadorNom: 'Maria',
        dataCreacio: f.dataCreacio,
      })),
  async aprovaFoto(id) {
    const fila = taula.find((f) => f.id === id && f.estat === 'PENDENT' && bucket.has(f.path));
    if (!fila) return undefined;
    fila.estat = 'APROVADA';
    return {
      id,
      puntId: fila.puntId,
      estat: 'APROVADA',
      dataCreacio: fila.dataCreacio.toISOString(),
    };
  },
  async rebutjaFoto(id, removeFile) {
    const abans = taula;
    const fila = taula.find((f) => f.id === id && f.estat === 'PENDENT' && bucket.has(f.path));
    if (!fila) return false;
    taula = taula.filter((f) => f !== fila);
    try {
      await removeFile(fila.path);
    } catch (err) {
      taula = abans; // rollback
      throw err;
    }
    return true;
  },
  estatFoto: async (id) => taula.find((f) => f.id === id)?.estat,
};

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
});

beforeEach(() => {
  taula = [];
  bucket = new Set();
  seq = 0;
  storage = {
    signedUploadUrls: jest.fn(async (paths) => paths.map((path) => ({ path, token: 'token' }))),
    signedUrls: jest.fn(
      async (paths) =>
        new Map(paths.map((p) => [p, bucket.has(p) ? `https://signed.example/${p}` : null])),
    ),
    remove: jest.fn(async (paths) => {
      for (const p of paths) bucket.delete(p);
    }),
  };
  // Un sol gateway del bucket `fotos-punts`, com a `server.ts`.
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    fotosPunt: createFotosPuntService(fotosRepository, storage, {
      newId: () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
    }),
    moderacio: createModeracioService(moderacioRepository, {
      // Moderar una foto no toca el mapa.
      mapa: { invalidateMapDocument: () => {} },
      fotos: storage,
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

const com = async (req: request.Test, compte = 'admin') =>
  req.set('Authorization', `Bearer ${await tokenFor(compte)}`);

/** La Maria demana la pujada i, si `fitxer`, l'app hi puja el fitxer amb el token. */
const puja = async (fitxer = true) => {
  const res = await com(
    request(app).post(`/api/v1/punts/${MONTSEC.id}/fotos`).send({ tipus: 'image/jpeg' }),
    'maria',
  );
  expect(res.status).toBe(201);
  if (fitxer) bucket.add(res.body.path);
  return res.body as { fotoId: string; path: string; ordre: number };
};

const cua = async () => {
  const res = await com(request(app).get('/api/v1/admin/moderacio/fotos'));
  expect(res.status).toBe(200);
  return res.body as FotoPendent[];
};

const modera = (id: string, body: unknown) =>
  com(
    request(app)
      .patch(`/api/v1/admin/moderacio/fotos/${id}`)
      .send(body as object),
  );

const galeria = async () => {
  const res = await request(app).get(`/api/v1/punts/${MONTSEC.id}/fotos`);
  expect(res.status).toBe(200);
  return (res.body as FotoPunt[]).map((f) => f.id);
};

describe('/admin/moderacio/fotos: només per a administradors', () => {
  it.each([
    ['get', '/api/v1/admin/moderacio/fotos'],
    ['patch', `/api/v1/admin/moderacio/fotos/${NO_EXISTEIX}`],
  ] as const)('%s %s: 401 sense token, 403 a un usuari i a un admin bloquejat', async (m, url) => {
    let res = await request(app)[m](url).send({ estat: 'APROVADA' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');

    res = await com(request(app)[m](url).send({ estat: 'APROVADA' }), 'maria');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');

    res = await com(request(app)[m](url).send({ estat: 'APROVADA' }), 'admin-bloquejat');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('account_blocked');
  });
});

describe('GET /api/v1/admin/moderacio/fotos', () => {
  it('només les PENDENT que s’han pujat, de la més antiga a la més nova, amb la URL signada', async () => {
    const primera = await puja();
    await puja(false); // encara no s'ha pujat: no hi ha res a mirar
    const tercera = await puja();
    const aprovada = await puja();
    taula.find((f) => f.id === aprovada.fotoId)!.estat = 'APROVADA';
    // La segona i la tercera es van demanar alhora: l'ordre és per data.
    taula.find((f) => f.id === primera.fotoId)!.dataCreacio = new Date('2026-12-01T10:00:00Z');

    const res = await com(request(app).get('/api/v1/admin/moderacio/fotos'));

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.map((f: FotoPendent) => f.id)).toEqual([primera.fotoId, tercera.fotoId]);
    expect(res.body[0]).toEqual({
      id: primera.fotoId,
      puntId: MONTSEC.id,
      puntNom: MONTSEC.nom,
      url: `https://signed.example/${primera.path}`,
      creador: { id: MARIA, nom: 'Maria' },
      dataCreacio: '2026-12-01T10:00:00.000Z',
    });
  });

  it('amb Storage caigut, la cua surt igual amb les URL a null', async () => {
    const foto = await puja();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    storage.signedUrls.mockRejectedValue(new ApiError(503, 'storage_unavailable', 'caigut'));

    expect(await cua()).toEqual([expect.objectContaining({ id: foto.fotoId, url: null })]);
  });
});

describe('PATCH /api/v1/admin/moderacio/fotos/{id}', () => {
  it('APROVADA: 200 amb la foto, que surt a la galeria a la petició següent', async () => {
    const foto = await puja();
    expect(await galeria()).toEqual([]);

    const res = await modera(foto.fotoId, { estat: 'APROVADA' });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: foto.fotoId,
      puntId: MONTSEC.id,
      estat: 'APROVADA',
      dataCreacio: expect.any(String),
    });
    expect(await galeria()).toEqual([foto.fotoId]);
    expect(await cua()).toEqual([]);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('REBUTJADA: 204, esborra la fila i el fitxer, i la posició queda lliure', async () => {
    const foto = await puja();

    const res = await modera(foto.fotoId, { estat: 'REBUTJADA' });

    expect(res.status).toBe(204);
    expect(res.body).toEqual({});
    expect(storage.remove).toHaveBeenCalledWith([foto.path]);
    expect(bucket.has(foto.path)).toBe(false);
    expect(taula).toEqual([]);
    expect(await cua()).toEqual([]);
    expect(await galeria()).toEqual([]);
    // La mateixa posició torna a estar lliure per a una foto nova.
    expect((await puja()).ordre).toBe(foto.ordre);
  });

  it('REBUTJADA amb Storage caigut: 503 storage_unavailable i la foto continua a la cua', async () => {
    const foto = await puja();
    storage.remove.mockRejectedValue(new ApiError(503, 'storage_unavailable', 'caigut'));

    const res = await modera(foto.fotoId, { estat: 'REBUTJADA' });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
    expect((await cua()).map((f) => f.id)).toEqual([foto.fotoId]);
  });

  it.each([
    ['APROVADA', 'APROVADA'],
    ['REBUTJADA', 'APROVADA'],
  ])('un segon PATCH (%s després de %s) respon 409 already_moderated', async (segon, primer) => {
    const foto = await puja();
    expect((await modera(foto.fotoId, { estat: primer })).status).toBe(200);

    const res = await modera(foto.fotoId, { estat: segon });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('already_moderated');
    expect(await galeria()).toEqual([foto.fotoId]);
  });

  it.each(['APROVADA', 'REBUTJADA'])(
    '%s sobre una foto reservada sense fitxer: 409 photo_not_uploaded i continua PENDENT',
    async (estat) => {
      const foto = await puja(false);

      const res = await modera(foto.fotoId, { estat });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('photo_not_uploaded');
      expect(taula.find((f) => f.id === foto.fotoId)?.estat).toBe('PENDENT');
      expect(storage.remove).not.toHaveBeenCalled();
      // Quan l'usuari hi puja el fitxer, ja surt a la cua i es pot moderar.
      bucket.add(foto.path);
      expect((await cua()).map((f) => f.id)).toEqual([foto.fotoId]);
      expect((await modera(foto.fotoId, { estat })).status).toBe(estat === 'APROVADA' ? 200 : 204);
    },
  );

  it('un id que no existeix respon 404 photo_not_found, també una foto ja rebutjada', async () => {
    let res = await modera(NO_EXISTEIX, { estat: 'APROVADA' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('photo_not_found');

    const foto = await puja();
    expect((await modera(foto.fotoId, { estat: 'REBUTJADA' })).status).toBe(204);
    res = await modera(foto.fotoId, { estat: 'REBUTJADA' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('photo_not_found');
  });

  it.each([
    ['PENDENT', { estat: 'PENDENT' }],
    ['PUBLICAT', { estat: 'PUBLICAT' }],
    ['sense estat', {}],
    ['amb un camp de més', { estat: 'APROVADA', puntId: MONTSEC.id }],
  ])('400 validation_error: %s', async (_, body) => {
    const foto = await puja();
    const res = await modera(foto.fotoId, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(taula[0]?.estat).toBe('PENDENT');
  });

  it('400 validation_error si l’id no és un UUID', async () => {
    const res = await modera('foto-1', { estat: 'APROVADA' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('/admin/moderacio/fotos a l’OpenAPI', () => {
  it('documenta el GET i el PATCH amb el 200 i el 204', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    const fotos = res.body.paths['/admin/moderacio/fotos'];
    const foto = res.body.paths['/admin/moderacio/fotos/{id}'];
    expect(fotos.get.tags).toEqual(['Admin']);
    expect(Object.keys(foto.patch.responses)).toEqual(
      expect.arrayContaining(['200', '204', '400', '401', '403', '404', '409', '503']),
    );
    expect(foto.patch.responses['503'].description).toContain('storage_unavailable');
  });
});
