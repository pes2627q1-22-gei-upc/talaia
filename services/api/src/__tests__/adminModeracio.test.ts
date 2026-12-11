import type { PuntAdmin, PuntPendent, PuntProposatNou } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import type { ModeracioRepository } from '../moderacio/moderacioRepository';
import { createModeracioService } from '../moderacio/moderacioService';
import { unavailableStorage } from '../observacions/storageGateway';
import type { PropostesRepository } from '../punts/propostesRepository';
import { createPropostesService } from '../punts/propostesService';
import type { PuntsRepository } from '../punts/puntsRepository';
import { createDefaultPuntsService } from '../punts/puntsService';
import type { AccountStatus, ProfileStore } from '../services/profileService';

/**
 * `/admin/moderacio/punts` (HU40, TG-220). El catàleg viu en memòria i el comparteixen els
 * repositoris de les propostes (`POST /punts`), de la moderació i del mapa, com la taula
 * `punts_observacio`: així es veu que un punt aprovat surt a `/punts` a la petició següent. L'SQL es
 * prova a `moderacioRepository.test.ts`.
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
const NOMS: Record<string, string> = { [COMPTES.maria!.perfilId]: 'Maria' };

const profileStore = {
  getAccountStatus: async (authUserId: string) => COMPTES[authUserId] ?? null,
} as ProfileStore;

type Fila = PuntAdmin & { creadorId: string | null };

const base = {
  municipi: 'Matadepera',
  descripcio: "Esplanada amb l'horitzó obert al sud.",
  altitud: null,
  horitzoObert: null,
  accessibilitat: null,
  sqm: null,
  lat: 41.6422,
  lon: 2.0187,
  dataActualitzacio: '2026-11-20T10:00:00.000Z',
};
const MONTSEC: Fila = {
  ...base,
  id: '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d',
  slug: 'mirador-del-montsec',
  nom: 'Mirador del Montsec',
  estat: 'PUBLICAT',
  origen: 'OFICIAL',
  dataCreacio: '2026-10-12T10:00:00.000Z',
  creadorId: null,
};
const PUBLICAT: Fila = {
  ...base,
  id: '1a2b3c4d-0000-4000-8000-000000000001',
  slug: 'pla-de-la-calma-aaaaaa',
  nom: 'Pla de la Calma',
  estat: 'PUBLICAT',
  origen: 'COMUNITAT',
  dataCreacio: '2026-11-01T10:00:00.000Z',
  creadorId: COMPTES.maria!.perfilId,
};
const REBUTJAT: Fila = {
  ...PUBLICAT,
  id: '1a2b3c4d-0000-4000-8000-000000000002',
  slug: 'abocador-bbbbbb',
  nom: 'Abocador',
  estat: 'REBUTJAT',
};
const NO_EXISTEIX = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

const MOLA: PuntProposatNou = {
  nom: 'Mirador de la Mola',
  municipi: 'Matadepera',
  descripcio: "Esplanada amb l'horitzó obert al sud.",
  lat: 41.6422,
  lon: 2.0187,
};

const senseCreador = ({ creadorId: _creadorId, ...punt }: Fila): PuntAdmin => punt;

function memoryCatalog() {
  const files: Fila[] = [{ ...MONTSEC }, { ...PUBLICAT }, { ...REBUTJAT }];
  let seq = 0;

  const punts: PuntsRepository = {
    listPublished: async () =>
      files
        .filter((f) => f.estat === 'PUBLICAT')
        .map(({ id, nom, municipi, lat, lon }) => ({ id, nom, municipi, lat, lon, index: null })),
    indexVersion: async () => null,
    findPublished: async () => undefined,
    indexHores: async () => [],
    findPublishedMany: async () => [],
    valoracioLloc: async () => null,
    indexHoresMany: async () => [],
  };

  // Com l'índex únic parcial `punts_propostes_pendents_nom_key`: només els `PENDENT`.
  const propostes: PropostesRepository = {
    async create(perfilId, nou) {
      if (files.some((f) => f.estat === 'PENDENT' && f.nom === nou.nom)) {
        return { ok: false, reason: 'duplicate' } as const;
      }
      seq += 1;
      const dataCreacio = `2026-11-29T10:0${seq}:00.000Z`;
      const fila: Fila = {
        ...base,
        ...nou,
        id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
        slug: `proposta-${seq}`,
        estat: 'PENDENT',
        origen: 'COMUNITAT',
        dataCreacio,
        creadorId: perfilId,
      };
      files.push(fila);
      return { ok: true, punt: { id: fila.id, ...nou, estat: 'PENDENT', dataCreacio } } as const;
    },
  };

  const moderacio: ModeracioRepository = {
    listPuntsPendents: async () =>
      files
        .filter((f) => f.origen === 'COMUNITAT' && f.estat === 'PENDENT')
        .sort((a, b) => a.dataCreacio.localeCompare(b.dataCreacio))
        .map((f) => ({
          ...senseCreador(f),
          creador: f.creadorId ? { id: f.creadorId, nom: NOMS[f.creadorId] ?? null } : null,
        })),
    async moderaPunt(id, estat) {
      const fila = files.find((f) => f.id === id);
      if (fila?.estat !== 'PENDENT' || fila.origen !== 'COMUNITAT') return undefined;
      fila.estat = estat;
      return senseCreador(fila);
    },
    async estatPunt(id) {
      const fila = files.find((f) => f.id === id);
      return fila && { estat: fila.estat, origen: fila.origen };
    },
    // Les fotos es proven a `adminModeracioFotos.test.ts`.
    listFotosPendents: async () => [],
    aprovaFoto: async () => undefined,
    rebutjaFoto: async () => false,
    estatFoto: async () => undefined,
  };

  return { files, punts, propostes, moderacio };
}

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let catalog: ReturnType<typeof memoryCatalog>;
let invalidate: jest.SpyInstance;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
});

beforeEach(() => {
  catalog = memoryCatalog();
  // Com a `server.ts`: la moderació descarta el document del mapa de `punts`.
  const punts = createDefaultPuntsService(catalog.punts);
  invalidate = jest.spyOn(punts, 'invalidateMapDocument');
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    punts,
    propostes: createPropostesService(catalog.propostes),
    moderacio: createModeracioService(catalog.moderacio, {
      mapa: punts,
      fotos: unavailableStorage,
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

const proposa = async (body: PuntProposatNou = MOLA) => {
  const res = await com(request(app).post('/api/v1/punts').send(body), 'maria');
  expect(res.status).toBe(201);
  return res.body.id as string;
};

const modera = (id: string, body: unknown) =>
  com(
    request(app)
      .patch(`/api/v1/admin/moderacio/punts/${id}`)
      .send(body as object),
  );

const idsAlMapa = async () => {
  const res = await request(app).get('/api/v1/punts');
  expect(res.status).toBe(200);
  return res.body.features.map((f: { properties: { id: string } }) => f.properties.id);
};

describe('/admin/moderacio: només per a administradors', () => {
  it.each([
    ['get', '/api/v1/admin/moderacio/punts'],
    ['patch', `/api/v1/admin/moderacio/punts/${PUBLICAT.id}`],
  ] as const)('%s %s: 401 sense token, 403 a un usuari i a un admin bloquejat', async (m, url) => {
    let res = await request(app)[m](url).send({ estat: 'PUBLICAT' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');

    res = await com(request(app)[m](url).send({ estat: 'PUBLICAT' }), 'maria');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');

    res = await com(request(app)[m](url).send({ estat: 'PUBLICAT' }), 'admin-bloquejat');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('account_blocked');
  });

  it('sense DATABASE_URL, 503 database_unavailable (després de comprovar el rol)', async () => {
    const senseBd = createApp({ supabaseUrl, jwks, profileStore });
    const res = await com(request(senseBd).get('/api/v1/admin/moderacio/punts'));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });
});

describe('GET /api/v1/admin/moderacio/punts', () => {
  it('només llista els punts PENDENT, del més antic al més nou, amb el creador', async () => {
    const primer = await proposa();
    const segon = await proposa({ ...MOLA, nom: 'Turó de l’Home' });

    const res = await com(request(app).get('/api/v1/admin/moderacio/punts'));

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.map((p: PuntPendent) => p.id)).toEqual([primer, segon]);
    expect(res.body[0]).toMatchObject({
      ...MOLA,
      estat: 'PENDENT',
      origen: 'COMUNITAT',
      creador: { id: COMPTES.maria!.perfilId, nom: 'Maria' },
    });
  });

  it('un punt el creador del qual ha eliminat el compte surt amb creador null', async () => {
    const id = await proposa();
    catalog.files.find((f) => f.id === id)!.creadorId = null;

    const res = await com(request(app).get('/api/v1/admin/moderacio/punts'));
    expect(res.body).toEqual([expect.objectContaining({ id, creador: null })]);
  });
});

describe('PATCH /api/v1/admin/moderacio/punts/{id}', () => {
  it('PUBLICAT: 200 amb el punt, que surt al mapa a la petició següent', async () => {
    const id = await proposa();
    expect(await idsAlMapa()).not.toContain(id); // el document ja és a la memòria cau

    const res = await modera(id, { estat: 'PUBLICAT' });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ id, ...MOLA, estat: 'PUBLICAT', origen: 'COMUNITAT' });
    expect(res.body).not.toHaveProperty('creadorId');
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(await idsAlMapa()).toContain(id);
  });

  it('REBUTJAT: 200, no surt al mapa i no descarta el document', async () => {
    const id = await proposa();

    const res = await modera(id, { estat: 'REBUTJAT' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, estat: 'REBUTJAT' });
    expect(invalidate).not.toHaveBeenCalled();
    expect(await idsAlMapa()).not.toContain(id);
    const cua = await com(request(app).get('/api/v1/admin/moderacio/punts'));
    expect(cua.body).toEqual([]);
  });

  it('un segon PATCH respon 409 already_moderated', async () => {
    const id = await proposa();
    expect((await modera(id, { estat: 'PUBLICAT' })).status).toBe(200);

    for (const estat of ['PUBLICAT', 'REBUTJAT']) {
      const res = await modera(id, { estat });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('already_moderated');
    }
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['oficial', MONTSEC.id],
    ['ja rebutjat', REBUTJAT.id],
  ])('un punt %s respon 409 already_moderated i no canvia', async (_, id) => {
    const abans = catalog.files.find((f) => f.id === id)!.estat;
    const res = await modera(id, { estat: 'PUBLICAT' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('already_moderated');
    expect(catalog.files.find((f) => f.id === id)!.estat).toBe(abans);
  });

  it('un id que no existeix respon 404 punt_not_found', async () => {
    const res = await modera(NO_EXISTEIX, { estat: 'PUBLICAT' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('punt_not_found');
  });

  it.each([
    ['DESACTIVAT', { estat: 'DESACTIVAT' }],
    ['PENDENT', { estat: 'PENDENT' }],
    ['sense estat', {}],
    ['amb un camp de més', { estat: 'PUBLICAT', nom: 'Un altre nom' }],
  ])('400 validation_error: %s', async (_, body) => {
    const id = await proposa();
    const res = await modera(id, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(catalog.files.find((f) => f.id === id)!.estat).toBe('PENDENT');
  });

  it('400 validation_error si l’id no és un UUID', async () => {
    const res = await modera('mirador', { estat: 'PUBLICAT' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
  });
});

describe('De punta a punta', () => {
  it('una proposta rebutjada deixa el nom lliure per tornar-la a proposar', async () => {
    const id = await proposa();
    expect((await com(request(app).post('/api/v1/punts').send(MOLA), 'maria')).status).toBe(409);

    expect((await modera(id, { estat: 'REBUTJAT' })).status).toBe(200);

    const nova = await proposa();
    expect(nova).not.toBe(id);
    const cua = await com(request(app).get('/api/v1/admin/moderacio/punts'));
    expect(cua.body.map((p: PuntPendent) => p.id)).toEqual([nova]);
  });
});
