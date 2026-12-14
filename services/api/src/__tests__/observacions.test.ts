import type { RegistreObservacioCreat } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import { ApiError } from '../middleware/errors';
import {
  MAX_REGISTRES,
  primeraPosicioLliure,
  type ObservacionsRepository,
  type RegistreDesat,
} from '../observacions/observacionsRepository';
import { createObservacionsService } from '../observacions/observacionsService';
import { unavailableStorage, type StorageGateway } from '../observacions/storageGateway';
import type { ProfileStore } from '../services/profileService';

/**
 * `/api/v1/observacions` (HU21, TG-200) amb JWT locals, el servei de debò, un repositori en
 * memòria que, com la base de dades, filtra pel perfil, i un Storage fals. L'SQL del repositori es
 * prova a `observacionsRepository.test.ts` i les regles de la taula, amb pgTAP
 * (`supabase/tests/registres_observacio.test.sql`).
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const MARIA = { auth: 'maria-auth', perfil: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f' };
const PERE = { auth: 'pere-auth', perfil: '0b9f6a52-3c1d-4e8f-9a7b-2d5c6e7f8a90' };
const SENSE_PERFIL = 'sense-perfil-auth';

const MONTSEC = '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const NO_EXISTEIX = '9c4f5ea1-4d5e-4f60-b12c-3d4e5f607182';
const GEMINIDES = 'geminides-2026';
/** Un mirador personal de la Maria (TG-321). */
const CASA = '3a7c9e11-2b4d-4f6a-8c1e-5d7f9a0b2c3d';

const ARA = new Date('2026-11-29T12:00:00.000Z');
const HORA = 60 * 60 * 1000;

let bloquejats: Set<string>;
const profileStore = {
  getAccountStatus: async (authUserId: string) => {
    const perfil = [MARIA, PERE].find((u) => u.auth === authUserId);
    return perfil
      ? { perfilId: perfil.perfil, rol: 'usuari' as const, bloquejat: bloquejats.has(perfil.auth) }
      : null;
  },
} as ProfileStore;

type Fila = { perfilId: string; registre: RegistreDesat };

/** Com les taules: cada registre és d'un perfil, i una foto és «pujada» si és a `objectes`. */
function memoryRepository(objectes: Set<string>) {
  const files: Fila[] = [];
  const delPerfil = (perfilId: string, id: string) =>
    files.find((f) => f.perfilId === perfilId && f.registre.id === id);
  /** Com `purgaPendents`: fora les fotos sense fitxer d'abans de `abansDe`. */
  const purga = (fila: Fila, abansDe: Date) => {
    fila.registre.fotos = fila.registre.fotos.filter(
      (f) => objectes.has(f.path) || Date.parse(f.dataCreacio) >= +abansDe,
    );
  };
  const ambPujades = (r: RegistreDesat): RegistreDesat => ({
    ...r,
    fotos: r.fotos.map((f) => ({ ...f, pujada: objectes.has(f.path) })),
  });

  const repo: jest.Mocked<ObservacionsRepository> = {
    create: jest.fn(async (perfilId, nou) => {
      if (nou.miradorId !== null) {
        // Només la Maria té el mirador CASA.
        if (nou.miradorId !== CASA || perfilId !== MARIA.perfil) {
          return { ok: false, reason: 'viewpoint_not_found' } as const;
        }
      } else if (nou.puntId !== MONTSEC) return { ok: false, reason: 'punt_not_found' } as const;
      if (nou.esdevenimentId && nou.esdevenimentId !== GEMINIDES) {
        return { ok: false, reason: 'event_not_found' } as const;
      }
      const propis = files.filter((f) => f.perfilId === perfilId);
      if (propis.length >= MAX_REGISTRES) return { ok: false, reason: 'limit' } as const;
      const mateixaHora = (f: Fila) =>
        (f.registre.punt?.id ?? f.registre.mirador?.id) === (nou.puntId ?? nou.miradorId) &&
        f.registre.dataHora === nou.dataHora.toISOString();
      if (propis.some(mateixaHora)) {
        return { ok: false, reason: 'duplicate' } as const;
      }
      const registre: RegistreDesat = {
        id: nou.id,
        punt: nou.puntId
          ? { id: MONTSEC, nom: 'Observatori del Montsec', municipi: 'Àger', publicat: true }
          : null,
        mirador: nou.miradorId ? { id: CASA, nom: 'Turó de casa', esborrat: false } : null,
        esdevenimentId: nou.esdevenimentId,
        dataHora: nou.dataHora.toISOString(),
        nit: nou.nit,
        valoracio: nou.valoracio,
        notes: nou.notes,
        fotos: nou.fotos.map((f) => ({ ...f, pujada: false, dataCreacio: ARA.toISOString() })),
        dataCreacio: ARA.toISOString(),
        dataActualitzacio: ARA.toISOString(),
      };
      files.push({ perfilId, registre });
      return {
        ok: true as const,
        registre: ambPujades(registre),
        trofeusNous: [],
        insigniesNoves: [],
      };
    }),
    addFoto: jest.fn(async (perfilId, registreId, foto, abansDe) => {
      const fila = delPerfil(perfilId, registreId);
      if (!fila) return { ok: false, reason: 'not_found' } as const;
      purga(fila, abansDe);
      const ordre = primeraPosicioLliure(fila.registre.fotos.map((f) => f.ordre));
      if (ordre === undefined) return { ok: false, reason: 'limit' } as const;
      fila.registre.fotos.push({ ...foto, ordre, pujada: false, dataCreacio: ARA.toISOString() });
      fila.registre.fotos.sort((a, b) => a.ordre - b.ordre);
      return { ok: true, foto: { ...foto, ordre } } as const;
    }),
    list: jest.fn(async (perfilId) =>
      files
        .filter((f) => f.perfilId === perfilId)
        .map((f) => ambPujades(f.registre))
        .sort((a, b) => b.dataHora.localeCompare(a.dataHora)),
    ),
    exists: jest.fn(async (perfilId, id) => delPerfil(perfilId, id) !== undefined),
    findFoto: jest.fn(async (perfilId, registreId, fotoId) => {
      const fila = delPerfil(perfilId, registreId);
      if (!fila) return 'not_found' as const;
      return fila.registre.fotos.some((f) => f.id === fotoId) ? 'ok' : 'photo_not_found';
    }),
    findById: jest.fn(async (perfilId, id, abansDe) => {
      const fila = delPerfil(perfilId, id);
      if (!fila) return undefined;
      purga(fila, abansDe);
      return ambPujades(fila.registre);
    }),
    update: jest.fn(async (perfilId, id, canvis, abansDe) => {
      const fila = delPerfil(perfilId, id);
      if (!fila) return { ok: false, reason: 'not_found' } as const;
      const r = fila.registre;
      if (canvis.esdevenimentId && canvis.esdevenimentId !== GEMINIDES) {
        return {
          ok: false,
          reason: 'event_not_found',
          esdevenimentId: canvis.esdevenimentId,
        } as const;
      }
      const dataHora = canvis.dataHora?.toISOString();
      const lloc = r.punt?.id ?? r.mirador?.id;
      if (
        dataHora &&
        files.some(
          (f) =>
            f.perfilId === perfilId &&
            f.registre.id !== id &&
            (f.registre.punt?.id ?? f.registre.mirador?.id) === lloc &&
            f.registre.dataHora === dataHora,
        )
      ) {
        return { ok: false, reason: 'duplicate' } as const;
      }
      if (dataHora) Object.assign(r, { dataHora, nit: canvis.nit });
      if (canvis.valoracio !== undefined) r.valoracio = canvis.valoracio;
      if (canvis.notes !== undefined) r.notes = canvis.notes;
      if (canvis.esdevenimentId !== undefined) r.esdevenimentId = canvis.esdevenimentId;
      purga(fila, abansDe);
      return { ok: true, registre: ambPujades(r) } as const;
    }),
    // Com la transacció: primer el fitxer i, només si va bé, fora la fila.
    removeFoto: jest.fn(async (perfilId, registreId, fotoId, removeFile) => {
      const fila = delPerfil(perfilId, registreId);
      if (!fila) return { ok: false, reason: 'not_found' } as const;
      const foto = fila.registre.fotos.find((f) => f.id === fotoId);
      if (!foto) return { ok: false, reason: 'photo_not_found' } as const;
      await removeFile(foto.path);
      fila.registre.fotos = fila.registre.fotos.filter((f) => f.id !== fotoId);
      return { ok: true } as const;
    }),
    // Com el real: fora el registre (i les fotos, en cascada) i els camins per a Storage.
    remove: jest.fn(async (perfilId, id) => {
      const fila = delPerfil(perfilId, id);
      if (!fila) return { ok: false, reason: 'not_found' } as const;
      files.splice(files.indexOf(fila), 1);
      return { ok: true, paths: fila.registre.fotos.map((f) => f.path) } as const;
    }),
  };
  return { repo, files };
}

function fakeStorage(objectes: Set<string>) {
  const storage: jest.Mocked<StorageGateway> = {
    signedUploadUrls: jest.fn(async (paths) =>
      paths.map((path) => ({ path, token: `token-${path}` })),
    ),
    signedUrls: jest.fn(
      async (paths) =>
        new Map(paths.map((p) => [p, objectes.has(p) ? `https://signed.example/${p}` : null])),
    ),
    remove: jest.fn(async (_paths: string[]) => undefined),
  };
  return storage;
}

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let objectes: Set<string>;
let memory: ReturnType<typeof memoryRepository>;
let storage: ReturnType<typeof fakeStorage>;
let ara: Date;
let app: ReturnType<typeof createApp>;
let observationEvents: { list: jest.Mock };

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
});

beforeEach(() => {
  bloquejats = new Set();
  objectes = new Set();
  memory = memoryRepository(objectes);
  storage = fakeStorage(objectes);
  observationEvents = { list: jest.fn(async () => ({ data: [] })) };
  ara = ARA;
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    observacions: createObservacionsService(memory.repo, storage, { now: () => ara }),
    observationEvents,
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

const NOU = {
  puntId: MONTSEC,
  dataHora: '2026-11-28T21:00:00Z',
  valoracio: 4,
  notes: 'Cel net',
};

const crea = async (com: string, body: unknown) =>
  request(app)
    .post('/api/v1/observacions')
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send(body as object);

const llegeix = async (com: string, path: string) =>
  request(app)
    .get(`/api/v1/observacions${path}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

describe('GET /observacions/esdeveniments-disponibles', () => {
  it('retorna la llista amb la data i idioma demanats', async () => {
    const res = await request(app)
      .get('/api/v1/observacions/esdeveniments-disponibles')
      .query({ dataHora: '2026-10-10T23:00:00+02:00' })
      .set('Accept-Language', 'es')
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [] });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(observationEvents.list).toHaveBeenCalledWith(new Date('2026-10-10T21:00:00Z'), 'es');
  });

  it('rebutja dates sense zona i requereix autenticació', async () => {
    const invalid = await llegeix(MARIA.auth, '/esdeveniments-disponibles?dataHora=2026-10-10');
    expect(invalid.status).toBe(400);
    expect(
      (
        await request(app)
          .get('/api/v1/observacions/esdeveniments-disponibles')
          .query({ dataHora: '2026-10-10T21:00:00Z' })
      ).status,
    ).toBe(401);
    expect(observationEvents.list).not.toHaveBeenCalled();
  });

  it('rebutja comptes bloquejats', async () => {
    bloquejats.add(MARIA.auth);
    expect(
      (await llegeix(MARIA.auth, '/esdeveniments-disponibles?dataHora=2026-10-10T21%3A00%3A00Z'))
        .status,
    ).toBe(403);
  });

  it('requereix perfil i documenta la ruta a OpenAPI', async () => {
    const res = await llegeix(
      SENSE_PERFIL,
      '/esdeveniments-disponibles?dataHora=2026-10-10T21%3A00%3A00Z',
    );
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
    const spec = await request(app).get('/api/v1/openapi.json');
    expect(spec.body.paths['/observacions/esdeveniments-disponibles'].get).toBeDefined();
  });
});

const afegeixFoto = async (com: string, id: string, tipus = 'image/jpeg') =>
  request(app)
    .post(`/api/v1/observacions/${id}/fotos`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send({ tipus });

describe('POST /api/v1/observacions', () => {
  it('201 amb el registre i una pujada per foto demanada', async () => {
    const res = await crea(MARIA.auth, {
      ...NOU,
      esdevenimentId: GEMINIDES,
      fotos: [{ tipus: 'image/jpeg' }, { tipus: 'image/heic' }],
    });

    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.body as RegistreObservacioCreat;
    expect(body).toMatchObject({
      punt: { id: MONTSEC, nom: 'Observatori del Montsec', publicat: true },
      esdevenimentId: GEMINIDES,
      dataHora: '2026-11-28T21:00:00.000Z',
      nit: '2026-11-28',
      valoracio: 4,
      notes: 'Cel net',
    });
    expect(body.pujades).toHaveLength(2);
    expect(body.pujades.map((p) => p.ordre)).toEqual([0, 1]);
    expect(body.pujades[0]!.path).toMatch(new RegExp(`^${MARIA.perfil}/${body.id}/[^/]+\\.jpg$`));
    expect(body.pujades[1]!.path).toMatch(/\.heic$/);
    expect(body.pujades[0]!.token).toBe(`token-${body.pujades[0]!.path}`);
    expect(body.fotos.map((f) => f.url)).toEqual([null, null]);
  });

  it('accepta la valoració del lloc en un punt, a part de la de la nit (HU53)', async () => {
    const res = await crea(MARIA.auth, { ...NOU, valoracioLloc: 2 });
    expect(res.status).toBe(201);
    expect(res.body.valoracio).toBe(4);
    expect(memory.repo.create.mock.calls[0]![1]).toMatchObject({ valoracio: 4, valoracioLloc: 2 });
  });

  it('sense fotos, cap pujada', async () => {
    const res = await crea(MARIA.auth, NOU);
    expect(res.status).toBe(201);
    expect(res.body.pujades).toEqual([]);
  });

  it.each([
    ['valoracio = 0', { ...NOU, valoracio: 0 }],
    ['valoracio = 6', { ...NOU, valoracio: 6 }],
    ['valoracio decimal', { ...NOU, valoracio: 3.5 }],
    ['valoracioLloc = 0', { ...NOU, valoracioLloc: 0 }],
    ['valoracioLloc = 6', { ...NOU, valoracioLloc: 6 }],
    ['valoracioLloc decimal', { ...NOU, valoracioLloc: 3.5 }],
    ['valoracioLloc null', { ...NOU, valoracioLloc: null }],
    [
      'valoracioLloc en un mirador personal',
      { ...NOU, puntId: undefined, miradorId: CASA, valoracioLloc: 4 },
    ],
    ['6 fotos', { ...NOU, fotos: Array.from({ length: 6 }, () => ({ tipus: 'image/jpeg' })) }],
    ['un tipus que el bucket no accepta', { ...NOU, fotos: [{ tipus: 'image/gif' }] }],
    ['un perfilId al cos', { ...NOU, perfilId: PERE.perfil }],
    ['dataHora sense zona', { ...NOU, dataHora: '2026-11-28T21:00:00' }],
    ['notes de més de 2000 caràcters', { ...NOU, notes: 'x'.repeat(2001) }],
    ['notes amb el caràcter nul', { ...NOU, notes: 'Cel\u0000net' }],
    ['un punt i un mirador alhora', { ...NOU, miradorId: CASA }],
    ['cap lloc', { ...NOU, puntId: undefined }],
    ['un miradorId que no és un UUID', { ...NOU, puntId: undefined, miradorId: 'casa' }],
  ])('400 validation_error amb %s', async (_cas, body) => {
    const res = await crea(MARIA.auth, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(memory.repo.create).not.toHaveBeenCalled();
  });

  it('400 si dataHora és a més d’1 h en el futur (1 h exacta, sí)', async () => {
    const futur = (ms: number) => new Date(+ARA + ms).toISOString();
    expect((await crea(MARIA.auth, { ...NOU, dataHora: futur(HORA + 1000) })).status).toBe(400);
    expect((await crea(MARIA.auth, { ...NOU, dataHora: futur(HORA) })).status).toBe(201);
  });

  // L'app (`validationErrorKey`, TG-338) només diu «revisa la data» si alguna incidència del
  // missatge, separades per «; », comença per `dataHora`: si canvia aquest format, cal canviar-la.
  it('el missatge d’un error de dataHora comença pel camp, i el d’un altre camp no', async () => {
    const futur = new Date(+ARA + 2 * HORA).toISOString();
    const missatge = async (body: object) => (await crea(MARIA.auth, body)).body.error.message;
    expect(await missatge({ ...NOU, dataHora: futur })).toMatch(/^dataHora/);
    expect(await missatge({ ...NOU, dataHora: '2026-11-28T21:00:00' })).toMatch(/^dataHora/);
    expect((await missatge({ ...NOU, valoracio: 0, dataHora: 'ahir' })).split('; ')).toEqual(
      expect.arrayContaining([expect.stringMatching(/^dataHora/)]),
    );
    expect(await missatge({ ...NOU, perfilId: PERE.perfil })).not.toMatch(/dataHora/);
  });

  it('400 amb una dataHora d’abans del 2000, sense signar cap pujada; el 2000 sí', async () => {
    const vella = await crea(MARIA.auth, {
      ...NOU,
      dataHora: '1850-01-01T00:00:00Z',
      fotos: [{ tipus: 'image/jpeg' }],
    });
    expect(vella.status).toBe(400);
    expect(vella.body.error).toMatchObject({ code: 'validation_error' });
    expect(vella.body.error.message).toContain('entre el 2000 i el 2100');
    expect(storage.signedUploadUrls).not.toHaveBeenCalled();
    expect(memory.repo.create).not.toHaveBeenCalled();

    const res = await crea(MARIA.auth, { ...NOU, dataHora: '2000-01-01T00:00:00Z' });
    expect(res.status).toBe(201);
    expect(res.body.nit).toBe('1999-12-31');
  });

  it('401 sense JWT', async () => {
    const res = await request(app).post('/api/v1/observacions').send(NOU);
    expect(res.status).toBe(401);
  });

  it('403 account_blocked amb un compte bloquejat', async () => {
    bloquejats.add(MARIA.auth);
    const res = await crea(MARIA.auth, NOU);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('account_blocked');
  });

  it('404 profile_not_found sense perfil', async () => {
    const res = await crea(SENSE_PERFIL, NOU);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });

  it('al mateix punt i nit, una posta (17:30) i una sortida de sol (07:30) es desen totes dues', async () => {
    const posta = await crea(MARIA.auth, { ...NOU, dataHora: '2026-11-28T16:30:00Z' });
    const sortida = await crea(MARIA.auth, { ...NOU, dataHora: '2026-11-29T06:30:00Z' });
    expect([posta.status, sortida.status]).toEqual([201, 201]);
    expect([posta.body.nit, sortida.body.nit]).toEqual(['2026-11-28', '2026-11-28']);
  });

  it('409 observation_already_exists al mateix punt i la mateixa dataHora (doble toc)', async () => {
    expect((await crea(MARIA.auth, NOU)).status).toBe(201);
    // La mateixa hora escrita amb una altra zona és el mateix instant.
    const res = await crea(MARIA.auth, { ...NOU, dataHora: '2026-11-28T22:00:00+01:00' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('observation_already_exists');
    // Un altre usuari sí que hi pot registrar la seva.
    expect((await crea(PERE.auth, NOU)).status).toBe(201);
  });

  it('409 observation_limit_reached amb 500 registres', async () => {
    memory.repo.create.mockResolvedValueOnce({ ok: false, reason: 'limit' });
    const res = await crea(MARIA.auth, NOU);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('observation_limit_reached');
  });

  it('422 punt_not_found i event_not_found', async () => {
    const punt = await crea(MARIA.auth, { ...NOU, puntId: NO_EXISTEIX });
    expect(punt.status).toBe(422);
    expect(punt.body.error.code).toBe('punt_not_found');
    const event = await crea(MARIA.auth, { ...NOU, esdevenimentId: 'no-hi-es-2026' });
    expect(event.status).toBe(422);
    expect(event.body.error.code).toBe('event_not_found');
  });

  describe('en un mirador personal (TG-321)', () => {
    const aCasa = { ...NOU, puntId: undefined, miradorId: CASA };

    it('201 amb el mirador i sense punt', async () => {
      const res = await crea(MARIA.auth, aCasa);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        punt: null,
        mirador: { id: CASA, nom: 'Turó de casa', esborrat: false },
        nit: '2026-11-28',
      });
      expect(memory.repo.create).toHaveBeenCalledWith(
        MARIA.perfil,
        expect.objectContaining({ puntId: null, miradorId: CASA }),
      );
    });

    it('422 viewpoint_not_found amb el mirador d’un altre usuari', async () => {
      const res = await crea(PERE.auth, aCasa);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('viewpoint_not_found');
    });

    it('409 observation_already_exists amb un doble toc al mateix mirador', async () => {
      expect((await crea(MARIA.auth, aCasa)).status).toBe(201);
      const res = await crea(MARIA.auth, aCasa);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('observation_already_exists');
      // Al Montsec, a la mateixa hora, sí: és un altre lloc.
      expect((await crea(MARIA.auth, NOU)).status).toBe(201);
    });
  });

  it('422 si l’esdeveniment és fora de la finestra, sense desar el registre', async () => {
    memory.repo.create.mockResolvedValueOnce({
      ok: false,
      reason: 'event_outside_observation_window',
    });
    const res = await crea(MARIA.auth, {
      ...NOU,
      esdevenimentId: GEMINIDES,
      fotos: [{ tipus: 'image/png' }],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('event_outside_observation_window');
    expect((await llegeix(MARIA.auth, '')).body).toEqual([]);
  });

  it('503 storage_unavailable si Storage falla, i no desa cap registre', async () => {
    storage.signedUploadUrls.mockRejectedValueOnce(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const res = await crea(MARIA.auth, { ...NOU, fotos: [{ tipus: 'image/png' }] });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
    expect(memory.repo.create).not.toHaveBeenCalled();
  });

  it('503 storage_unavailable sense SUPABASE_SERVICE_ROLE_KEY (unavailableStorage)', async () => {
    app = createApp({
      supabaseUrl,
      jwks,
      profileStore,
      observacions: createObservacionsService(memory.repo, unavailableStorage, { now: () => ara }),
    });
    const res = await crea(MARIA.auth, { ...NOU, fotos: [{ tipus: 'image/jpeg' }] });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
    expect(memory.repo.create).not.toHaveBeenCalled();
  });

  it('500 internal_error si la base de dades falla de manera inesperada', async () => {
    memory.repo.create.mockRejectedValueOnce(new Error('connection reset'));
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await crea(MARIA.auth, NOU);
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('internal_error');
    errorLog.mockRestore();
  });

  it('503 database_unavailable sense DATABASE_URL', async () => {
    const res = await request(createApp({ supabaseUrl, jwks, profileStore }))
      .post('/api/v1/observacions')
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`)
      .send(NOU);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });
});

describe('GET /api/v1/observacions', () => {
  it('les de l’usuari, de la més recent a la més antiga, amb la miniatura signada', async () => {
    const vella = await crea(MARIA.auth, { ...NOU, dataHora: '2026-11-20T21:00:00Z' });
    const nova = await crea(MARIA.auth, {
      ...NOU,
      fotos: [{ tipus: 'image/jpeg' }, { tipus: 'image/jpeg' }],
    });
    await crea(PERE.auth, NOU);
    // Només s'ha pujat la segona foto: és la miniatura.
    objectes.add(nova.body.pujades[1].path);

    const res = await llegeix(MARIA.auth, '');
    expect(res.status).toBe(200);
    expect(res.body.map((r: { id: string }) => r.id)).toEqual([nova.body.id, vella.body.id]);
    expect(res.body[0]).toMatchObject({
      miniatura: `https://signed.example/${nova.body.pujades[1].path}`,
      nombreFotos: 1,
    });
    expect(res.body[0].fotos).toBeUndefined();
    expect(res.body[1]).toMatchObject({ miniatura: null, nombreFotos: 0 });
    expect(memory.repo.list).toHaveBeenCalledWith(MARIA.perfil);
  });
});

describe('GET /api/v1/observacions/{id}', () => {
  it('totes les fotos amb URL signades; null per a les que encara no s’han pujat', async () => {
    const creat = await crea(MARIA.auth, {
      ...NOU,
      fotos: [{ tipus: 'image/jpeg' }, { tipus: 'image/webp' }],
    });
    objectes.add(creat.body.pujades[0].path);

    const res = await llegeix(MARIA.auth, `/${creat.body.id}`);
    expect(res.status).toBe(200);
    expect(res.body.fotos.map((f: { url: string | null }) => f.url)).toEqual([
      `https://signed.example/${creat.body.pujades[0].path}`,
      null,
    ]);
  });

  it('404 observation_not_found si és d’un altre usuari', async () => {
    const creat = await crea(MARIA.auth, NOU);
    const res = await llegeix(PERE.auth, `/${creat.body.id}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('observation_not_found');
  });

  it('400 si l’id no és un UUID', async () => {
    expect((await llegeix(MARIA.auth, '/no-es-un-uuid')).status).toBe(400);
  });
});

describe('lectures amb Storage caigut', () => {
  it('GET /observacions i GET /observacions/{id} responen 200 amb les URL a null', async () => {
    const creat = await crea(MARIA.auth, { ...NOU, fotos: [{ tipus: 'image/jpeg' }] });
    objectes.add(creat.body.pujades[0].path);
    storage.signedUrls.mockRejectedValue(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const llista = await llegeix(MARIA.auth, '');
    expect(llista.status).toBe(200);
    expect(llista.body[0]).toMatchObject({ id: creat.body.id, notes: 'Cel net', miniatura: null });
    expect(llista.body[0].nombreFotos).toBe(1);

    const fitxa = await llegeix(MARIA.auth, `/${creat.body.id}`);
    expect(fitxa.status).toBe(200);
    expect(fitxa.body).toMatchObject({ id: creat.body.id, valoracio: 4 });
    expect(fitxa.body.fotos.map((f: { url: string | null }) => f.url)).toEqual([null]);

    expect(errorLog).toHaveBeenCalled();
    errorLog.mockRestore();
  });

  it('sense SUPABASE_SERVICE_ROLE_KEY, les lectures també responen 200', async () => {
    const creat = await crea(MARIA.auth, { ...NOU, fotos: [{ tipus: 'image/jpeg' }] });
    objectes.add(creat.body.pujades[0].path);
    app = createApp({
      supabaseUrl,
      jwks,
      profileStore,
      observacions: createObservacionsService(memory.repo, unavailableStorage, { now: () => ara }),
    });
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const fitxa = await llegeix(MARIA.auth, `/${creat.body.id}`);
    expect(fitxa.status).toBe(200);
    expect(fitxa.body.fotos[0].url).toBeNull();
    errorLog.mockRestore();
  });
});

describe('fotos que no s’han pujat mai (la URL de pujada dura 2 h)', () => {
  it('el GET esborra les de més de 2 h i el POST /fotos en reaprofita la posició', async () => {
    const creat = await crea(MARIA.auth, {
      ...NOU,
      fotos: Array.from({ length: 5 }, () => ({ tipus: 'image/jpeg' })),
    });
    const { id, pujades } = creat.body as RegistreObservacioCreat;
    // Totes pujades menys la de la posició 2.
    for (const p of pujades) if (p.ordre !== 2) objectes.add(p.path);

    // Abans de 2 h, la pendent encara ocupa la seva posició.
    ara = new Date(+ARA + 2 * HORA - 1000);
    expect((await afegeixFoto(MARIA.auth, id)).body.error.code).toBe('photo_limit_reached');
    expect((await llegeix(MARIA.auth, `/${id}`)).body.fotos).toHaveLength(5);

    // Passades 2 h, el GET l'esborra…
    ara = new Date(+ARA + 2 * HORA + 1000);
    const llegit = await llegeix(MARIA.auth, `/${id}`);
    expect(llegit.body.fotos.map((f: { ordre: number }) => f.ordre)).toEqual([0, 1, 3, 4]);
    expect(memory.repo.findById).toHaveBeenLastCalledWith(
      MARIA.perfil,
      id,
      new Date(+ara - 2 * HORA),
    );

    // …i la foto nova va a la primera posició lliure.
    const nova = await afegeixFoto(MARIA.auth, id, 'image/png');
    expect(nova.status).toBe(201);
    expect(nova.body).toMatchObject({ ordre: 2, token: expect.any(String) });
    expect(nova.body.path).toMatch(new RegExp(`^${MARIA.perfil}/${id}/[^/]+\\.png$`));
  });
});

describe('POST /api/v1/observacions/{id}/fotos', () => {
  it('404 si el registre és d’un altre usuari', async () => {
    const creat = await crea(MARIA.auth, NOU);
    const res = await afegeixFoto(PERE.auth, creat.body.id);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('observation_not_found');
    expect(storage.signedUploadUrls).toHaveBeenCalledTimes(1); // només el de la creació
  });

  it('404 amb un id que no existeix, sense cridar Storage', async () => {
    const res = await afegeixFoto(MARIA.auth, NO_EXISTEIX);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('observation_not_found');
    expect(storage.signedUploadUrls).not.toHaveBeenCalled();
    expect(memory.repo.addFoto).not.toHaveBeenCalled();
  });

  it('400 amb un tipus que el bucket no accepta', async () => {
    const creat = await crea(MARIA.auth, NOU);
    const res = await afegeixFoto(MARIA.auth, creat.body.id, 'application/pdf');
    expect(res.status).toBe(400);
    expect(memory.repo.addFoto).not.toHaveBeenCalled();
  });
});

const modifica = async (com: string, id: string, body: unknown) =>
  request(app)
    .patch(`/api/v1/observacions/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`)
    .send(body as object);

const treuFoto = async (com: string, id: string, fotoId: string) =>
  request(app)
    .delete(`/api/v1/observacions/${id}/fotos/${fotoId}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

describe('PATCH /api/v1/observacions/{id} (HU23, TG-204)', () => {
  it('200 amb el registre sencer i les URL signades, com el GET', async () => {
    const creat = await crea(MARIA.auth, { ...NOU, fotos: [{ tipus: 'image/jpeg' }] });
    const { id, pujades } = creat.body as RegistreObservacioCreat;
    objectes.add(pujades[0]!.path);
    const res = await modifica(MARIA.auth, id, { valoracio: 2, notes: 'Al final, núvols' });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      id,
      valoracio: 2,
      notes: 'Al final, núvols',
      dataHora: '2026-11-28T21:00:00.000Z',
      punt: { id: MONTSEC },
      fotos: [{ ordre: 0, url: `https://signed.example/${pujades[0]!.path}` }],
    });
    expect(res.body).toEqual((await llegeix(MARIA.auth, `/${id}`)).body);
  });

  it('una dataHora nova recalcula la nit; notes i esdevenimentId a null els treuen', async () => {
    const creat = await crea(MARIA.auth, { ...NOU, esdevenimentId: GEMINIDES });
    const res = await modifica(MARIA.auth, creat.body.id, {
      dataHora: '2026-11-29T02:00:00+01:00',
      notes: null,
      esdevenimentId: null,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      dataHora: '2026-11-29T01:00:00.000Z',
      nit: '2026-11-28',
      notes: null,
      esdevenimentId: null,
    });
    expect(memory.repo.update).toHaveBeenCalledWith(
      MARIA.perfil,
      creat.body.id,
      {
        dataHora: new Date('2026-11-29T01:00:00.000Z'),
        nit: '2026-11-28',
        notes: null,
        esdevenimentId: null,
      },
      new Date(+ARA - 2 * HORA),
    );
  });

  it('400 validation_error amb el cos buit', async () => {
    const creat = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, creat.body.id, {});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(memory.repo.update).not.toHaveBeenCalled();
  });

  it.each([{ color: 'blau' }, { puntId: MONTSEC }, { miradorId: CASA }, { fotos: [] }])(
    '400 validation_error amb un camp desconegut o el lloc (%o)',
    async (extra) => {
      const creat = await crea(MARIA.auth, NOU);
      const res = await modifica(MARIA.auth, creat.body.id, { valoracio: 3, ...extra });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('validation_error');
      expect(memory.repo.update).not.toHaveBeenCalled();
    },
  );

  it.each([{ valoracio: 0 }, { valoracio: 2.5 }, { notes: '' }, { dataHora: '2026-11-28' }])(
    '400 validation_error amb un valor fora de rang (%o)',
    async (body) => {
      const creat = await crea(MARIA.auth, NOU);
      expect((await modifica(MARIA.auth, creat.body.id, body)).status).toBe(400);
    },
  );

  it('400 si la dataHora nova és a més d’1 h en el futur, sense tocar la base de dades', async () => {
    const creat = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, creat.body.id, {
      dataHora: new Date(+ARA + HORA + 1000).toISOString(),
    });
    expect(res.status).toBe(400);
    expect(memory.repo.update).not.toHaveBeenCalled();
  });

  it('404 observation_not_found si és d’un altre usuari o no existeix', async () => {
    const creat = await crea(MARIA.auth, NOU);
    for (const [com, id] of [
      [PERE.auth, creat.body.id],
      [MARIA.auth, NO_EXISTEIX],
    ]) {
      const res = await modifica(com, id, { valoracio: 1 });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('observation_not_found');
    }
    expect((await llegeix(MARIA.auth, `/${creat.body.id}`)).body.valoracio).toBe(4);
  });

  it('409 observation_already_exists si la dataHora nova coincideix amb una altra al mateix punt', async () => {
    await crea(MARIA.auth, NOU);
    const altra = await crea(MARIA.auth, { ...NOU, dataHora: '2026-11-28T22:00:00Z' });
    const res = await modifica(MARIA.auth, altra.body.id, { dataHora: NOU.dataHora });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('observation_already_exists');
    // La mateixa hora que ja tenia no és cap duplicat.
    expect(
      (await modifica(MARIA.auth, altra.body.id, { dataHora: '2026-11-28T22:00:00Z' })).status,
    ).toBe(200);
  });

  it('422 event_not_found i event_outside_observation_window', async () => {
    const creat = await crea(MARIA.auth, NOU);
    const fals = await modifica(MARIA.auth, creat.body.id, { esdevenimentId: 'no-existeix' });
    expect(fals.status).toBe(422);
    expect(fals.body.error).toMatchObject({
      code: 'event_not_found',
      message: 'No hi ha cap esdeveniment amb id no-existeix',
    });
    memory.repo.update.mockResolvedValueOnce({
      ok: false,
      reason: 'event_outside_observation_window',
      esdevenimentId: GEMINIDES,
    });
    const fora = await modifica(MARIA.auth, creat.body.id, { esdevenimentId: GEMINIDES });
    expect(fora.status).toBe(422);
    expect(fora.body.error.code).toBe('event_outside_observation_window');
  });

  describe('en un mirador personal (TG-321)', () => {
    const aCasa = { ...NOU, puntId: undefined, miradorId: CASA };

    it('200: es modifica i el mirador no canvia', async () => {
      const creat = await crea(MARIA.auth, aCasa);
      const res = await modifica(MARIA.auth, creat.body.id, { valoracio: 5 });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ punt: null, mirador: { id: CASA }, valoracio: 5 });
    });

    it('409 amb la dataHora d’una altra al mateix mirador; al Montsec no compta', async () => {
      await crea(MARIA.auth, aCasa);
      await crea(MARIA.auth, NOU); // Montsec, mateixa hora: un altre lloc
      const altra = await crea(MARIA.auth, { ...aCasa, dataHora: '2026-11-28T23:00:00Z' });
      const res = await modifica(MARIA.auth, altra.body.id, { dataHora: NOU.dataHora });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('observation_already_exists');
    });

    it('un mirador esborrat després no impedeix modificar l’observació', async () => {
      const creat = await crea(MARIA.auth, aCasa);
      memory.files[0]!.registre.mirador!.esborrat = true;
      const res = await modifica(MARIA.auth, creat.body.id, { notes: 'Encara la recordo' });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        mirador: { id: CASA, esborrat: true },
        notes: 'Encara la recordo',
      });
    });
  });
});

describe('DELETE /api/v1/observacions/{id}/fotos/{fotoId} (HU23, TG-204)', () => {
  const ambFotos = async (n: number) => {
    const creat = await crea(MARIA.auth, {
      ...NOU,
      fotos: Array.from({ length: n }, () => ({ tipus: 'image/jpeg' })),
    });
    const body = creat.body as RegistreObservacioCreat;
    for (const p of body.pujades) objectes.add(p.path);
    return body;
  };

  it('204: esborra el fitxer i la foto', async () => {
    const { id, pujades } = await ambFotos(2);
    const res = await treuFoto(MARIA.auth, id, pujades[0]!.fotoId);
    expect(res.status).toBe(204);
    expect(storage.remove).toHaveBeenCalledWith([pujades[0]!.path]);
    const llegit = await llegeix(MARIA.auth, `/${id}`);
    expect(llegit.body.fotos.map((f: { id: string }) => f.id)).toEqual([pujades[1]!.fotoId]);
  });

  it('la posició queda lliure: amb 5 fotos, en treure la 2 la nova hi va', async () => {
    const { id, pujades } = await ambFotos(5);
    expect((await afegeixFoto(MARIA.auth, id)).body.error.code).toBe('photo_limit_reached');
    const segona = pujades.find((p) => p.ordre === 2)!;
    expect((await treuFoto(MARIA.auth, id, segona.fotoId)).status).toBe(204);
    const nova = await afegeixFoto(MARIA.auth, id);
    expect(nova.status).toBe(201);
    expect(nova.body.ordre).toBe(2);
  });

  it('503 storage_unavailable si Storage falla: la foto continua i el remove s’ha cridat', async () => {
    const { id, pujades } = await ambFotos(1);
    storage.remove.mockRejectedValueOnce(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const res = await treuFoto(MARIA.auth, id, pujades[0]!.fotoId);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('storage_unavailable');
    expect(storage.remove).toHaveBeenCalledWith([pujades[0]!.path]);
    expect(memory.files[0]!.registre.fotos.map((f) => f.id)).toEqual([pujades[0]!.fotoId]);
  });

  it('404 observation_not_found (d’un altre usuari) i photo_not_found, sense tocar Storage', async () => {
    const { id, pujades } = await ambFotos(1);
    const aliena = await treuFoto(PERE.auth, id, pujades[0]!.fotoId);
    expect(aliena.status).toBe(404);
    expect(aliena.body.error.code).toBe('observation_not_found');
    const cap = await treuFoto(MARIA.auth, id, NO_EXISTEIX);
    expect(cap.status).toBe(404);
    expect(cap.body.error.code).toBe('photo_not_found');
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('400 si el fotoId no és un UUID', async () => {
    const { id } = await ambFotos(1);
    expect((await treuFoto(MARIA.auth, id, 'foto-1')).status).toBe(400);
  });
});

const esborra = async (com: string, id: string) =>
  request(app)
    .delete(`/api/v1/observacions/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

describe('DELETE /api/v1/observacions/{id} (HU24, TG-205)', () => {
  const ambFotos = async (n: number) => {
    const creat = await crea(MARIA.auth, {
      ...NOU,
      fotos: Array.from({ length: n }, () => ({ tipus: 'image/jpeg' })),
    });
    const body = creat.body as RegistreObservacioCreat;
    for (const p of body.pujades) objectes.add(p.path);
    return body;
  };

  it('204: esborra els fitxers de totes les fotos i l’observació', async () => {
    const { id, pujades } = await ambFotos(2);
    const res = await esborra(MARIA.auth, id);
    expect(res.status).toBe(204);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(storage.remove).toHaveBeenCalledWith(pujades.map((p) => p.path));
    expect((await llegeix(MARIA.auth, `/${id}`)).status).toBe(404);
    expect((await llegeix(MARIA.auth, '')).body).toEqual([]);
  });

  it('204 sense fotos, sense tocar Storage', async () => {
    const { id } = await ambFotos(0);
    expect((await esborra(MARIA.auth, id)).status).toBe(204);
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('204 encara que Storage falli: l’observació ja no hi és i els camins van al log', async () => {
    const { id, pujades } = await ambFotos(1);
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    storage.remove.mockRejectedValueOnce(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const res = await esborra(MARIA.auth, id);
    expect(res.status).toBe(204);
    expect((await llegeix(MARIA.auth, `/${id}`)).status).toBe(404);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(pujades[0]!.path), expect.anything());
    log.mockRestore();
  });

  it('503 service_unavailable si la base de dades falla, sense tocar Storage', async () => {
    const { id } = await ambFotos(1);
    memory.repo.remove.mockRejectedValueOnce(
      new ApiError(503, 'service_unavailable', 'Ara mateix no es pot esborrar l’observació.'),
    );
    const res = await esborra(MARIA.auth, id);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('service_unavailable');
    expect(storage.remove).not.toHaveBeenCalled();
    expect((await llegeix(MARIA.auth, `/${id}`)).status).toBe(200);
  });

  it('404 observation_not_found si és d’un altre usuari o no existeix, sense tocar Storage', async () => {
    const { id } = await ambFotos(1);
    const aliena = await esborra(PERE.auth, id);
    expect(aliena.status).toBe(404);
    expect(aliena.body.error.code).toBe('observation_not_found');
    const cap = await esborra(MARIA.auth, NO_EXISTEIX);
    expect(cap.status).toBe(404);
    expect(cap.body.error.code).toBe('observation_not_found');
    expect(storage.remove).not.toHaveBeenCalled();
    expect((await llegeix(MARIA.auth, `/${id}`)).status).toBe(200);
  });

  it('una segona vegada és un 404', async () => {
    const { id } = await ambFotos(0);
    expect((await esborra(MARIA.auth, id)).status).toBe(204);
    expect((await esborra(MARIA.auth, id)).body.error.code).toBe('observation_not_found');
  });

  it('400 si l’id no és un UUID', async () => {
    expect((await esborra(MARIA.auth, 'registre-1')).status).toBe(400);
  });
});

const confirma = async (com: string, id: string, fotoId: string) =>
  request(app)
    .post(`/api/v1/observacions/${id}/fotos/${fotoId}/pujada`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

describe('POST /api/v1/observacions/{id}/fotos/{fotoId}/pujada (TG-205)', () => {
  const ambFoto = async () => {
    const creat = await crea(MARIA.auth, { ...NOU, fotos: [{ tipus: 'image/png' }] });
    return creat.body as RegistreObservacioCreat;
  };
  const possibles = (id: string, fotoId: string) =>
    ['jpg', 'png', 'webp', 'heic'].map((ext) => `${MARIA.perfil}/${id}/${fotoId}.${ext}`);

  it('204 si la foto existeix, sense tocar Storage', async () => {
    const { id, pujades } = await ambFoto();
    objectes.add(pujades[0]!.path);
    const res = await confirma(MARIA.auth, id, pujades[0]!.fotoId);
    expect(res.status).toBe(204);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('l’observació s’ha esborrat mentre es pujava: esborra el fitxer orfe i 404', async () => {
    const { id, pujades } = await ambFoto();
    expect((await esborra(MARIA.auth, id)).status).toBe(204);
    // La pujada, amb el token encara vàlid, acaba després de l'esborrat.
    objectes.add(pujades[0]!.path);
    const res = await confirma(MARIA.auth, id, pujades[0]!.fotoId);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('observation_not_found');
    expect(storage.remove).toHaveBeenLastCalledWith(possibles(id, pujades[0]!.fotoId));
    expect(possibles(id, pujades[0]!.fotoId)).toContain(pujades[0]!.path);
  });

  it('la foto s’ha tret: esborra el fitxer i 404 photo_not_found', async () => {
    const { id, pujades } = await ambFoto();
    expect((await treuFoto(MARIA.auth, id, pujades[0]!.fotoId)).status).toBe(204);
    const res = await confirma(MARIA.auth, id, pujades[0]!.fotoId);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('photo_not_found');
    expect(storage.remove).toHaveBeenLastCalledWith(possibles(id, pujades[0]!.fotoId));
  });

  it('si Storage falla en esborrar-lo, el 404 no canvia', async () => {
    const { id, pujades } = await ambFoto();
    await esborra(MARIA.auth, id);
    storage.remove.mockRejectedValueOnce(
      new ApiError(503, 'storage_unavailable', 'Storage no respon'),
    );
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await confirma(MARIA.auth, id, pujades[0]!.fotoId);
    log.mockRestore();
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('observation_not_found');
  });

  it('una observació d’un altre usuari: 404, i només esborra dins del prefix de qui crida', async () => {
    const { id, pujades } = await ambFoto();
    const res = await confirma(PERE.auth, id, pujades[0]!.fotoId);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('observation_not_found');
    const [paths] = storage.remove.mock.lastCall!;
    expect(paths.every((p) => p.startsWith(`${PERE.perfil}/`))).toBe(true);
    expect(paths).not.toContain(pujades[0]!.path);
  });

  it('400 si el fotoId no és un UUID', async () => {
    const { id } = await ambFoto();
    expect((await confirma(MARIA.auth, id, 'foto-1')).status).toBe(400);
  });
});

describe('les vuit rutes', () => {
  const ID = '00000000-0000-4000-8000-000000000001';
  const rutes = [
    ['POST /observacions', 'post', '', NOU],
    ['POST /observacions/{id}/fotos', 'post', `/${ID}/fotos`, { tipus: 'image/jpeg' }],
    ['GET /observacions', 'get', '', undefined],
    ['GET /observacions/{id}', 'get', `/${ID}`, undefined],
    ['PATCH /observacions/{id}', 'patch', `/${ID}`, { valoracio: 3 }],
    ['DELETE /observacions/{id}', 'delete', `/${ID}`, undefined],
    ['DELETE /observacions/{id}/fotos/{fotoId}', 'delete', `/${ID}/fotos/${ID}`, undefined],
    [
      'POST /observacions/{id}/fotos/{fotoId}/pujada',
      'post',
      `/${ID}/fotos/${ID}/pujada`,
      undefined,
    ],
  ] as const;

  const crida = async (
    target: ReturnType<typeof createApp>,
    com: string,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) => {
    const req = request(target)
      [method](`/api/v1/observacions${path}`)
      .set('Authorization', `Bearer ${await tokenFor(com)}`);
    return body ? req.send(body) : req;
  };

  it.each(rutes)(
    '%s: 503 database_unavailable sense DATABASE_URL',
    async (_r, method, path, body) => {
      const res = await crida(
        createApp({ supabaseUrl, jwks, profileStore }),
        MARIA.auth,
        method,
        path,
        body,
      );
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('database_unavailable');
    },
  );

  it.each(rutes)('%s: 404 profile_not_found sense perfil', async (_r, method, path, body) => {
    const res = await crida(app, SENSE_PERFIL, method, path, body);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });

  it.each([
    ['POST /observacions', ''],
    ['POST /observacions/{id}/fotos', `/${ID}/fotos`],
  ])('%s: 400 validation_error sense cos', async (_r, path) => {
    const res = await request(app)
      .post(`/api/v1/observacions${path}`)
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('/observacions a l’OpenAPI', () => {
  it('el PATCH i el DELETE de les fotos, amb els trofeus i els errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const patch = res.body.paths['/observacions/{id}'].patch;
    expect(Object.keys(patch.responses)).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '404', '409', '422']),
    );
    expect(patch.description).toContain('no se’n treu cap');
    expect(res.body.components.schemas.RegistreObservacioCanvis.additionalProperties).toBe(false);
    const del = res.body.paths['/observacions/{id}/fotos/{fotoId}'].delete;
    expect(Object.keys(del.responses)).toEqual(
      expect.arrayContaining(['204', '400', '404', '503']),
    );
    expect(del.responses['404'].description).toContain('photo_not_found');
  });

  it('el DELETE de l’observació diu que els trofeus no canvien (HU24, TG-205)', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const del = res.body.paths['/observacions/{id}'].delete;
    expect(Object.keys(del.responses)).toEqual(
      expect.arrayContaining(['204', '400', '401', '403', '404', '503']),
    );
    expect(del.description).toContain('no treu cap trofeu ni insígnia');
    expect(del.responses['404'].description).toContain('observation_not_found');
    // El 503 només ve de la base de dades: si Storage falla després del commit, és un 204.
    expect(del.responses['503'].description).not.toContain('storage_unavailable');
    expect(del.responses['503'].description).toContain('service_unavailable');
    expect(del.description).toContain('respon 204 igualment');
    expect(del.description).toContain('s’escriuen al log');
  });

  it('la confirmació de la pujada (TG-205)', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const post = res.body.paths['/observacions/{id}/fotos/{fotoId}/pujada'].post;
    expect(Object.keys(post.responses)).toEqual(
      expect.arrayContaining(['204', '400', '401', '403', '404', '503']),
    );
    expect(post.description).toContain('esborra el fitxer de Storage');
    expect(post.responses['404'].description).toContain('photo_not_found');
  });

  it('documenta les quatre rutes amb els seus errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const paths = res.body.paths;
    expect(Object.keys(paths['/observacions'])).toEqual(['post', 'get']);
    expect(Object.keys(paths['/observacions/{id}'])).toEqual(['get', 'patch', 'delete']);
    expect(Object.keys(paths['/observacions/{id}/fotos'])).toEqual(['post']);
    expect(Object.keys(paths['/observacions'].post.responses)).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '404', '409', '422', '503']),
    );
    expect(paths['/observacions'].post.responses['503'].description).toContain(
      'storage_unavailable',
    );
    expect(paths['/observacions'].post.responses['422'].description).toContain(
      'viewpoint_not_found',
    );
    const nou = res.body.components.schemas.RegistreObservacioNou;
    expect(Object.keys(nou.properties)).toEqual(expect.arrayContaining(['puntId', 'miradorId']));
    expect(nou.required ?? []).not.toContain('puntId');
    const tipus = res.body.components.schemas.FotoNova.properties.tipus.enum;
    expect(tipus).toEqual(['image/jpeg', 'image/png', 'image/webp', 'image/heic']);
  });
});
