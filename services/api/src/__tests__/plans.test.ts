import type { Pla, PlaCanvis, PlaNou } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import { defaultNight, nightWindow } from '../index/night';
import {
  MAX_PLANS_FUTURS,
  type PlaAmbTextos,
  type PlansRepository,
} from '../plans/plansRepository';
import { createPlansService } from '../plans/plansService';
import type { ProfileStore } from '../services/profileService';

/**
 * `POST` i `GET /api/v1/plans`, i `GET` i `DELETE /api/v1/plans/{id}` (HU12, TG-156; HU15, TG-162) amb JWT locals, perfils en
 * memòria i un repositori en memòria que, com la base de dades, filtra pel perfil (o, al `GET` d'un
 * pla, pels participants, TG-302). L'SQL del repositori (el `where perfil_id`) es prova a
 * `plansRepository.test.ts`.
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const MARIA = { auth: 'maria-auth', perfil: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f' };
const PERE = { auth: 'pere-auth', perfil: '0b9f6a52-3c1d-4e8f-9a7b-2d5c6e7f8a90' };
const SENSE_PERFIL = 'sense-perfil-auth';

const MONTSEC = '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const PRADES = '7a2d3c8f-2b3c-4d4e-9f0a-1b2c3d4e5f60';
const NO_EXISTEIX = '9c4f5ea1-4d5e-4f60-b12c-3d4e5f607182';
const LEONIDES = 'leonides-2026';

/** Les 12:00 UTC del 16/11: el que separa els plans futurs dels passats. */
const ARA = new Date('2026-11-16T12:00:00.000Z');

const PUNTS: Record<string, { nom: string; municipi: string; textos?: unknown }> = {
  [MONTSEC]: {
    nom: 'Observatori del Montsec',
    municipi: 'Àger',
    textos: { ca: { nom: 'Observatori del Montsec' }, es: { nom: 'Observatorio del Montsec' } },
  },
  [PRADES]: { nom: 'Prades', municipi: 'Prades' },
};
let retirats: Set<string>;
/** `plans_participants`: qui s'ha unit a cada pla amb el codi (HU50, TG-302). */
let participants: Map<string, Set<string>>;

let bloquejats: Set<string>;
const profileStore = {
  getAccountStatus: async (authUserId: string) => {
    const perfil = [MARIA, PERE].find((u) => u.auth === authUserId);
    return perfil
      ? { perfilId: perfil.perfil, rol: 'usuari' as const, bloquejat: bloquejats.has(perfil.auth) }
      : null;
  },
} as ProfileStore;

/** Com la taula: cada pla és d'un perfil i només es llegeix amb aquest perfil. */
function memoryRepository() {
  const files: { perfilId: string; pla: Omit<PlaAmbTextos, 'punt'> & { puntId: string } }[] = [];
  let seguent = 1;
  /** Com `fiEfectiu`: sense `dataHoraFi`, el pla dura fins al final de la nit de l'inici. */
  const fi = (p: (typeof files)[number]['pla']) =>
    p.dataHoraFi
      ? Date.parse(p.dataHoraFi)
      : +nightWindow(defaultNight(new Date(p.dataHoraInici))).to;
  const ambPunt = ({ puntId, ...pla }: (typeof files)[number]['pla']): PlaAmbTextos => ({
    ...pla,
    punt: { id: puntId, ...PUNTS[puntId]!, publicat: !retirats.has(puntId) },
  });
  const repo: jest.Mocked<PlansRepository> = {
    create: jest.fn(async (perfilId: string, nou: PlaNou, ara: Date) => {
      if (!PUNTS[nou.puntId] || retirats.has(nou.puntId)) {
        return { ok: false, reason: 'punt_not_found' } as const;
      }
      if (nou.esdevenimentId && nou.esdevenimentId !== LEONIDES) {
        return { ok: false, reason: 'event_not_found' } as const;
      }
      const delPerfil = files.filter((f) => f.perfilId === perfilId).map((f) => f.pla);
      if (delPerfil.filter((p) => fi(p) >= +ara).length >= MAX_PLANS_FUTURS) {
        return { ok: false, reason: 'limit' } as const;
      }
      const inici = new Date(nou.dataHoraInici).toISOString();
      if (delPerfil.some((p) => p.puntId === nou.puntId && p.dataHoraInici === inici)) {
        return { ok: false, reason: 'duplicate' } as const;
      }
      const pla = {
        id: `00000000-0000-4000-8000-${String(seguent++).padStart(12, '0')}`,
        puntId: nou.puntId,
        esdevenimentId: nou.esdevenimentId ?? null,
        dataHoraInici: new Date(nou.dataHoraInici).toISOString(),
        dataHoraFi: nou.dataHoraFi ? new Date(nou.dataHoraFi).toISOString() : null,
        calendariEventId: nou.calendariEventId ?? null,
        notes: nou.notes ?? null,
        dataCreacio: '2026-11-16T10:00:00.000Z',
        dataActualitzacio: '2026-11-16T10:00:00.000Z',
      };
      files.push({ perfilId, pla });
      return { ok: true, pla: ambPunt(pla) } as const;
    }),
    list: jest.fn(async (perfilId: string, quan, ara: Date) => {
      return files
        .filter((f) => f.perfilId === perfilId || participants.get(f.pla.id)?.has(perfilId))
        .filter(({ pla: p }) => !quan || (quan === 'futurs' ? fi(p) >= +ara : fi(p) < +ara))
        .sort(
          (a, b) =>
            (quan === 'passats' ? -1 : 1) * a.pla.dataHoraInici.localeCompare(b.pla.dataHoraInici),
        )
        .map((f) => ({
          ...ambPunt(f.pla),
          rol: f.perfilId === perfilId ? ('creador' as const) : ('participant' as const),
        }));
    }),
    findById: jest.fn(async (perfilId: string, id: string) => {
      const fila = files.find((f) => f.perfilId === perfilId && f.pla.id === id);
      return fila && ambPunt(fila.pla);
    }),
    findVisible: jest.fn(async (perfilId: string, id: string) => {
      const fila = files.find((f) => f.pla.id === id);
      if (!fila) return undefined;
      if (fila.perfilId === perfilId) return { ...ambPunt(fila.pla), rol: 'creador' as const };
      return participants.get(id)?.has(perfilId)
        ? { ...ambPunt(fila.pla), rol: 'participant' as const }
        : undefined;
    }),
    setCalendarEvent: jest.fn(async (perfilId: string, id: string, eventId: string) => {
      const fila = files.find((f) => f.perfilId === perfilId && f.pla.id === id);
      if (!fila) return false;
      fila.pla.calendariEventId = eventId;
      return true;
    }),
    delete: jest.fn(async (perfilId: string, id: string) => {
      const index = files.findIndex((f) => f.perfilId === perfilId && f.pla.id === id);
      if (index === -1) return false;
      files.splice(index, 1);
      return true;
    }),
    update: jest.fn(async (perfilId: string, id: string, canvis: PlaCanvis) => {
      const fila = files.find((f) => f.perfilId === perfilId && f.pla.id === id);
      if (!fila) return { ok: false, reason: 'not_found' } as const;
      const puntId = canvis.puntId ?? fila.pla.puntId;
      const esdevenimentId =
        canvis.esdevenimentId === undefined ? fila.pla.esdevenimentId : canvis.esdevenimentId;
      const inici = new Date(canvis.dataHoraInici ?? fila.pla.dataHoraInici).toISOString();
      if (!PUNTS[puntId] || retirats.has(puntId)) {
        return { ok: false, reason: 'punt_not_found' } as const;
      }
      if (esdevenimentId && esdevenimentId !== LEONIDES) {
        return { ok: false, reason: 'event_not_found' } as const;
      }
      const duplicat = files.some(
        (f) =>
          f.perfilId === perfilId &&
          f.pla.id !== id &&
          f.pla.puntId === puntId &&
          f.pla.dataHoraInici === inici,
      );
      if (duplicat) return { ok: false, reason: 'duplicate' } as const;
      Object.assign(fila.pla, {
        puntId,
        esdevenimentId,
        dataHoraInici: inici,
        ...(canvis.dataHoraFi !== undefined && {
          dataHoraFi: canvis.dataHoraFi && new Date(canvis.dataHoraFi).toISOString(),
        }),
        ...(canvis.notes !== undefined && { notes: canvis.notes }),
        // El trigger `plans_set_data_actualitzacio`.
        dataActualitzacio: ARA.toISOString(),
      });
      return { ok: true, pla: ambPunt(fila.pla) } as const;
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
  retirats = new Set();
  participants = new Map();
  repo = memoryRepository();
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    plans: createPlansService(repo, { now: () => ARA }),
  });
});

const tokenFor = (sub: string, key: CryptoKey = privateKey, exp: string | number = '1h') =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience('authenticated')
    .setExpirationTime(exp)
    .sign(key);

const crea = async (com: string, body: unknown, acceptLanguage?: string) => {
  const req = request(app)
    .post('/api/v1/plans')
    .set('Authorization', `Bearer ${await tokenFor(com)}`);
  return (acceptLanguage ? req.set('Accept-Language', acceptLanguage) : req).send(body as object);
};

const llista = async (com: string, query = '') =>
  request(app)
    .get(`/api/v1/plans${query}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

const llegeix = async (com: string, id: string) =>
  request(app)
    .get(`/api/v1/plans/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

const inicis = (res: request.Response) => (res.body as Pla[]).map((p) => p.dataHoraInici);

/** El `GET /plans/{id}` del creador: el mateix `Pla` que el `POST` i el `PATCH`, amb el rol (TG-302). */
const delCreador = (pla: Pla) => ({ ...pla, rol: 'creador' });

const NOU: PlaNou = {
  puntId: MONTSEC,
  esdevenimentId: LEONIDES,
  dataHoraInici: '2026-11-17T22:00:00+01:00',
  dataHoraFi: '2026-11-18T02:00:00+01:00',
  notes: 'Portar el trípode',
};

const modifica = async (com: string, id: string, body: unknown, acceptLanguage?: string) => {
  const req = request(app)
    .patch(`/api/v1/plans/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);
  return (acceptLanguage ? req.set('Accept-Language', acceptLanguage) : req).send(body as object);
};

describe('PATCH /api/v1/plans/{id}', () => {
  /** Un pla que ha començat a les 11:00 UTC i acaba a les 14:00: ARA (12:00) és al mig. */
  const COMENCAT: PlaNou = {
    puntId: PRADES,
    dataHoraInici: '2026-11-16T11:00:00Z',
    dataHoraFi: '2026-11-16T14:00:00Z',
  };
  /** Un pla de la nit del 14/11, ja acabat. */
  const ACABAT: PlaNou = { puntId: PRADES, dataHoraInici: '2026-11-14T21:00:00Z' };

  it('modifica l’hora i el punt (200) i retorna el mateix Pla que el GET', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const canvis = { puntId: PRADES, dataHoraInici: '2026-11-17T23:00:00+01:00' };

    const res = await modifica(MARIA.auth, pla.id, canvis);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      ...pla,
      punt: { id: PRADES, nom: 'Prades', municipi: 'Prades', publicat: true },
      dataHoraInici: '2026-11-17T22:00:00.000Z',
      dataActualitzacio: ARA.toISOString(),
    });
    // El perfil surt del JWT; al repositori només hi arriben els camps enviats.
    expect(repo.update).toHaveBeenCalledWith(MARIA.perfil, pla.id, canvis);
    expect((await llegeix(MARIA.auth, pla.id)).body).toEqual(delCreador(res.body));
  });

  it('esdevenimentId: null treu el fenomen i notes: null, les notes', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, pla.id, { esdevenimentId: null, notes: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      esdevenimentId: null,
      notes: null,
      dataHoraFi: pla.dataHoraFi,
    });
  });

  it('el nom del punt segueix Accept-Language', async () => {
    const { body: pla } = await crea(MARIA.auth, { ...NOU, puntId: PRADES });
    const res = await modifica(MARIA.auth, pla.id, { puntId: MONTSEC }, 'es-ES,es;q=0.9');
    expect(res.body.punt.nom).toBe('Observatorio del Montsec');
    expect(res.headers.vary).toContain('Accept-Language');
  });

  it.each([
    ['un cos buit', {}],
    ['un camp desconegut', { notes: 'x', perfilId: PERE.perfil }],
    ['el vincle al calendari (va pel PUT)', { calendariEventId: 'event-1' }],
    ['una data sense zona', { dataHoraInici: '2026-11-17T22:00:00' }],
    ['un puntId que no és un UUID', { puntId: 'montsec' }],
    ['unes notes buides', { notes: '' }],
  ])('rebutja %s amb 400 validation_error', async (_cas, body) => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, pla.id, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('400 si el final no és posterior a l’inici del pla resultant (inici nou amb el final antic)', async () => {
    // NOU acaba el 18/11 a les 01:00 UTC.
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, pla.id, { dataHoraInici: '2026-11-18T01:00:00Z' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(res.body.error.message).toContain('dataHoraFi');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('dataHoraFi: null treu el final, i llavors l’inici es pot moure més tard', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, pla.id, {
      dataHoraInici: '2026-11-18T02:00:00Z',
      dataHoraFi: null,
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ dataHoraInici: '2026-11-18T02:00:00.000Z', dataHoraFi: null });
  });

  it('422 punt_not_found si es canvia a un punt retirat o inexistent', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    retirats.add(PRADES);
    for (const puntId of [PRADES, NO_EXISTEIX]) {
      const res = await modifica(MARIA.auth, pla.id, { puntId });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('punt_not_found');
    }
  });

  it('422 punt_not_found si el punt del pla s’ha retirat, encara que no es canviï', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    retirats.add(MONTSEC);
    const res = await modifica(MARIA.auth, pla.id, { notes: 'Una altra nota' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('punt_not_found');
    // Triant-ne un de publicat, es desa.
    expect((await modifica(MARIA.auth, pla.id, { puntId: PRADES })).status).toBe(200);
  });

  it('422 event_not_found amb un esdeveniment que no existeix', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, pla.id, { esdevenimentId: 'no-existeix-2026' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('event_not_found');
  });

  it('409 plan_already_exists si coincideix en punt i hora amb un altre pla seu', async () => {
    const { body: primer } = await crea(MARIA.auth, NOU);
    const { body: segon } = await crea(MARIA.auth, { ...NOU, puntId: PRADES });
    const res = await modifica(MARIA.auth, segon.id, { puntId: MONTSEC });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('plan_already_exists');
    expect((await llegeix(MARIA.auth, primer.id)).body).toEqual(delCreador(primer));
  });

  it('el mateix pla amb la mateixa hora i punt no és un duplicat (200)', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await modifica(MARIA.auth, pla.id, {
      puntId: MONTSEC,
      dataHoraInici: NOU.dataHoraInici,
      notes: 'Ara amb termo',
    });
    expect(res.status).toBe(200);
    expect(res.body.notes).toBe('Ara amb termo');
  });

  it('el pla d’un altre usuari respon 404 plan_not_found, igual que un que no existeix', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const alie = await modifica(PERE.auth, pla.id, { notes: 'meu' });
    const inexistent = await modifica(PERE.auth, NO_EXISTEIX, { notes: 'meu' });
    expect(alie.status).toBe(404);
    expect(alie.body).toEqual(inexistent.body);
    expect(alie.body.error.code).toBe('plan_not_found');
    expect((await llegeix(MARIA.auth, pla.id)).body.notes).toBe(NOU.notes);
  });

  it('409 plan_finished amb un pla acabat', async () => {
    const { body: pla } = await crea(MARIA.auth, ACABAT);
    const res = await modifica(MARIA.auth, pla.id, { notes: 'Massa tard' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('plan_finished');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('un pla començat es pot desar si no es mou l’inici', async () => {
    const { body: pla } = await crea(MARIA.auth, COMENCAT);
    const res = await modifica(MARIA.auth, pla.id, {
      notes: 'Hi som',
      dataHoraInici: COMENCAT.dataHoraInici,
      dataHoraFi: '2026-11-16T15:00:00Z',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ notes: 'Hi som', dataHoraFi: '2026-11-16T15:00:00.000Z' });
  });

  it('400 si l’inici es mou a una hora que ja ha passat', async () => {
    const { body: pla } = await crea(MARIA.auth, COMENCAT);
    const res = await modifica(MARIA.auth, pla.id, { dataHoraInici: '2026-11-16T11:30:00Z' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(res.body.error.message).toContain('passada');
  });

  it('400 si l’id no és un UUID', async () => {
    const res = await modifica(MARIA.auth, 'el-meu-pla', { notes: 'x' });
    expect(res.status).toBe(400);
    expect(repo.findById).not.toHaveBeenCalled();
  });
});

describe('PUT /api/v1/plans/{id}/calendari', () => {
  const link = async (com: string, id: string, body: unknown = { calendariEventId: 'event-1' }) =>
    request(app)
      .put(`/api/v1/plans/${id}/calendari`)
      .set('Authorization', `Bearer ${await tokenFor(com)}`)
      .send(body as object);

  it('desa el vincle amb 204, és idempotent i conserva les altres dades del pla', async () => {
    const { body: plan } = await crea(MARIA.auth, NOU);
    expect((await link(MARIA.auth, plan.id)).status).toBe(204);
    expect((await link(MARIA.auth, plan.id)).status).toBe(204);
    const res = await llegeix(MARIA.auth, plan.id);
    expect(res.body).toEqual(delCreador({ ...plan, calendariEventId: 'event-1' }));
    expect(repo.setCalendarEvent).toHaveBeenCalledWith(MARIA.perfil, plan.id, 'event-1');
  });

  it('un usuari no pot modificar el vincle d’un pla aliè', async () => {
    const { body: plan } = await crea(MARIA.auth, NOU);
    const foreign = await link(PERE.auth, plan.id);
    const missing = await link(PERE.auth, NO_EXISTEIX);
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(missing.body);
    expect((await llegeix(MARIA.auth, plan.id)).body.calendariEventId).toBeNull();
  });

  it.each([
    {},
    { calendariEventId: null },
    { calendariEventId: ' ' },
    { calendariEventId: 'x'.repeat(256) },
    { calendariEventId: 'event-1', perfilId: PERE.perfil },
  ])('rebutja un cos invàlid: %j', async (body) => {
    const res = await link(MARIA.auth, NO_EXISTEIX, body);
    expect(res.status).toBe(400);
    expect(repo.setCalendarEvent).not.toHaveBeenCalled();
  });

  it('valida l’id i exigeix que l’usuari tingui perfil', async () => {
    expect((await link(MARIA.auth, 'incorrecte')).status).toBe(400);
    expect((await link(SENSE_PERFIL, NO_EXISTEIX)).body.error.code).toBe('profile_not_found');
  });

  it('sense base de dades retorna 503', async () => {
    const res = await request(createApp({ supabaseUrl, jwks, profileStore }))
      .put(`/api/v1/plans/${NO_EXISTEIX}/calendari`)
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`)
      .send({ calendariEventId: 'event-1' });
    expect(res.status).toBe(503);
  });
});

describe('POST /api/v1/plans', () => {
  it('crea el pla (201) amb el mateix Pla que el GET, el punt inclòs i les dates en UTC', async () => {
    const res = await crea(MARIA.auth, NOU);
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({
      id: expect.any(String),
      punt: { id: MONTSEC, nom: 'Observatori del Montsec', municipi: 'Àger', publicat: true },
      esdevenimentId: LEONIDES,
      dataHoraInici: '2026-11-17T21:00:00.000Z',
      dataHoraFi: '2026-11-18T01:00:00.000Z',
      calendariEventId: null,
      notes: 'Portar el trípode',
      dataCreacio: '2026-11-16T10:00:00.000Z',
      dataActualitzacio: '2026-11-16T10:00:00.000Z',
    });
    // El perfil surt del JWT (via requireUser), no de la petició.
    expect(repo.create).toHaveBeenCalledWith(MARIA.perfil, NOU, ARA);
    expect((await llegeix(MARIA.auth, res.body.id)).body).toEqual(delCreador(res.body));
  });

  it('només amb punt i data (sense fenomen): la resta, null', async () => {
    const res = await crea(MARIA.auth, { puntId: PRADES, dataHoraInici: '2026-11-20T21:00:00Z' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      esdevenimentId: null,
      dataHoraFi: null,
      calendariEventId: null,
      notes: null,
    });
  });

  it('accepta una data passada: ho controla l’app', async () => {
    const res = await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2020-01-01T21:00:00Z' });
    expect(res.status).toBe(201);
  });

  it('el nom del punt segueix Accept-Language', async () => {
    const res = await crea(MARIA.auth, NOU, 'es-ES,es;q=0.9');
    expect(res.headers.vary).toBe('Accept-Language');
    expect(res.body.punt.nom).toBe('Observatorio del Montsec');
    expect(res.body.punt).not.toHaveProperty('textos');
  });

  it.each([
    ['un punt que no existeix', { ...NOU, puntId: NO_EXISTEIX }, 'punt_not_found'],
    ['un punt retirat', { ...NOU, puntId: PRADES }, 'punt_not_found'],
    [
      'un esdeveniment que no existeix',
      { ...NOU, esdevenimentId: 'perseids-1900' },
      'event_not_found',
    ],
  ])('amb %s respon 422', async (_cas, body, code) => {
    retirats.add(PRADES);
    const res = await crea(MARIA.auth, body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe(code);
    expect((await llista(MARIA.auth)).body).toEqual([]);
  });

  it.each<[string, unknown]>([
    ['un puntId que no és un UUID', { ...NOU, puntId: 'montsec' }],
    ['sense dataHoraInici', { puntId: MONTSEC }],
    ['una data sense zona', { ...NOU, dataHoraInici: '2026-11-17T22:00:00' }],
    ['una data que no és ISO', { ...NOU, dataHoraInici: '17/11/2026 22:00' }],
    ['dataHoraFi igual que dataHoraInici', { ...NOU, dataHoraFi: NOU.dataHoraInici }],
    ['dataHoraFi abans de dataHoraInici', { ...NOU, dataHoraFi: '2026-11-17T20:00:00Z' }],
    ['un esdevenimentId mal format', { ...NOU, esdevenimentId: 'Leònides 2026' }],
    ['unes notes buides', { ...NOU, notes: '' }],
    ['un perfilId (l’usuari només surt del JWT)', { ...NOU, perfilId: PERE.perfil }],
    ['un cos buit', undefined],
  ])('amb %s respon 400 validation_error', async (_cas, body) => {
    const res = await crea(MARIA.auth, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.create).not.toHaveBeenCalled();
  });

  // Els límits de mida de `routes/plans.ts`: un valor al límit passa la validació i un caràcter
  // més és un 400.
  it.each<[string, Partial<PlaNou>]>([
    ['notes', { notes: 'x'.repeat(1000) }],
    ['calendariEventId', { calendariEventId: 'x'.repeat(255) }],
  ])('%s al límit de mida es desa sencer', async (camp, extra) => {
    const res = await crea(MARIA.auth, { ...NOU, ...extra });
    expect(res.status).toBe(201);
    expect(res.body[camp]).toBe(extra[camp as keyof PlaNou]);
  });

  it('un esdevenimentId de 200 caràcters passa la validació (i el repositori no el troba)', async () => {
    const res = await crea(MARIA.auth, { ...NOU, esdevenimentId: 'a'.repeat(200) });
    expect(repo.create).toHaveBeenCalled();
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('event_not_found');
  });

  it.each<[string, Partial<PlaNou>]>([
    ['notes', { notes: 'x'.repeat(1001) }],
    ['esdevenimentId', { esdevenimentId: 'a'.repeat(201) }],
    ['calendariEventId', { calendariEventId: 'x'.repeat(256) }],
  ])('%s un caràcter per sobre del límit respon 400 validation_error', async (_camp, extra) => {
    const res = await crea(MARIA.auth, { ...NOU, ...extra });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('el mateix punt a la mateixa hora (un doble toc) respon 409 plan_already_exists', async () => {
    expect((await crea(MARIA.auth, NOU)).status).toBe(201);
    const res = await crea(MARIA.auth, { ...NOU, dataHoraInici: '2026-11-17T21:00:00Z' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('plan_already_exists');
    expect((await llista(MARIA.auth)).body).toHaveLength(1);
    // Un altre usuari sí que el pot crear.
    expect((await crea(PERE.auth, NOU)).status).toBe(201);
  });

  it(`amb ${MAX_PLANS_FUTURS} plans pendents respon 409 plan_limit_reached; els passats no hi compten`, async () => {
    await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2026-11-01T21:00:00Z' });
    for (let dia = 1; dia <= MAX_PLANS_FUTURS; dia++) {
      const data = new Date(Date.UTC(2026, 11, dia, 21)).toISOString();
      expect((await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: data })).status).toBe(201);
    }
    const res = await crea(MARIA.auth, { puntId: PRADES, dataHoraInici: '2026-12-25T21:00:00Z' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('plan_limit_reached');
  });

  it("respon 404 profile_not_found si l'usuari no ha fet POST /perfil", async () => {
    const res = await crea(SENSE_PERFIL, NOU);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
    expect(repo.create).not.toHaveBeenCalled();
  });
});

describe('GET /api/v1/plans', () => {
  /** Un d'ahir, un que s'està fent ara (fins a la nit) i un de demà, creats desordenats. */
  const creaTres = async (com: string) => {
    await crea(com, { puntId: MONTSEC, dataHoraInici: '2026-11-17T21:00:00Z' });
    await crea(com, { puntId: MONTSEC, dataHoraInici: '2026-11-15T21:00:00Z' });
    await crea(com, {
      puntId: PRADES,
      dataHoraInici: '2026-11-16T11:00:00Z',
      dataHoraFi: '2026-11-16T23:00:00Z',
    });
  };

  it("només torna els plans de l'usuari del JWT, per data", async () => {
    await creaTres(MARIA.auth);
    await crea(PERE.auth, { puntId: PRADES, dataHoraInici: '2026-11-19T21:00:00Z' });

    const maria = await llista(MARIA.auth);
    expect(maria.status).toBe(200);
    expect(maria.headers['cache-control']).toBe('no-store');
    expect(inicis(maria)).toEqual([
      '2026-11-15T21:00:00.000Z',
      '2026-11-16T11:00:00.000Z',
      '2026-11-17T21:00:00.000Z',
    ]);
    expect(inicis(await llista(PERE.auth))).toEqual(['2026-11-19T21:00:00.000Z']);
    expect(repo.list).toHaveBeenCalledWith(MARIA.perfil, undefined, ARA);
    expect(maria.body.map((p: { rol: string }) => p.rol)).toEqual([
      'creador',
      'creador',
      'creador',
    ]);
  });

  it('també els plans on s’ha unit, amb rol: participant i sense el calendari del creador', async () => {
    const pla = (await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2026-11-17T21:00:00Z' }))
      .body;
    await crea(PERE.auth, { puntId: PRADES, dataHoraInici: '2026-11-19T21:00:00Z' });
    participants.set(pla.id, new Set([PERE.perfil]));

    const pere = (await llista(PERE.auth)).body;

    expect(pere).toEqual([
      { ...pla, calendariEventId: null, rol: 'participant' },
      expect.objectContaining({ dataHoraInici: '2026-11-19T21:00:00.000Z', rol: 'creador' }),
    ]);
  });

  it('?quan=futurs: els que no s’han acabat (també el que s’està fent), del més proper', async () => {
    await creaTres(MARIA.auth);
    const res = await llista(MARIA.auth, '?quan=futurs');
    expect(inicis(res)).toEqual(['2026-11-16T11:00:00.000Z', '2026-11-17T21:00:00.000Z']);
    expect(repo.list).toHaveBeenCalledWith(MARIA.perfil, 'futurs', ARA);
  });

  it('sense dataHoraFi, un pla és futur fins al migdia de després de la seva nit', async () => {
    // A les 03:00 locals del 16: de la nit del 15, que s'ha acabat a les 12:00 (ARA són les 13:00).
    await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2026-11-16T02:00:00Z' });
    // A les 12:30 locals del 16: ja ha començat, però és de la nit del 16, que dura fins demà a migdia.
    await crea(MARIA.auth, { puntId: PRADES, dataHoraInici: '2026-11-16T11:30:00Z' });

    expect(inicis(await llista(MARIA.auth, '?quan=futurs'))).toEqual(['2026-11-16T11:30:00.000Z']);
    expect(inicis(await llista(MARIA.auth, '?quan=passats'))).toEqual(['2026-11-16T02:00:00.000Z']);
  });

  // Aquests límits passen pel repositori en memòria: proven el servei i el doble, no l'SQL. El
  // límit real (`fiEfectiu >= ara` i el migdia de després de la nit) el protegeixen els tests de
  // futurs i passats de `plans/__tests__/plansRepository.test.ts`.
  it.each([
    ['acaba just ara', 'futurs', '2026-11-16T12:00:00.000Z'],
    ['acaba 1 ms abans d’ara', 'passats', '2026-11-16T11:59:59.999Z'],
    ['acaba d’aquí a 1 s', 'futurs', '2026-11-16T12:00:01.000Z'],
  ])('un pla que %s és dels %s', async (_cas, quan, dataHoraFi) => {
    await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2026-11-16T09:00:00Z', dataHoraFi });
    expect((await llista(MARIA.auth, `?quan=${quan}`)).body).toMatchObject([{ dataHoraFi }]);
  });

  it.each([
    ['les 12:00 locals', 'futurs', new Date('2026-11-16T11:00:00.000Z')],
    ['1 ms després de les 12:00 locals', 'passats', new Date('2026-11-16T11:00:00.001Z')],
  ])('sense dataHoraFi, a %s de després de la nit, el pla és dels %s', async (_c, quan, ara) => {
    app = createApp({
      supabaseUrl,
      jwks,
      profileStore,
      plans: createPlansService(repo, { now: () => ara }),
    });
    // Les 22:00 locals del 15: la nit del 15 s'acaba a les 12:00 locals del 16.
    await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2026-11-15T21:00:00Z' });
    expect(inicis(await llista(MARIA.auth, `?quan=${quan}`))).toEqual(['2026-11-15T21:00:00.000Z']);
  });

  it('?quan=passats: els acabats, del més recent al més antic', async () => {
    await creaTres(MARIA.auth);
    await crea(MARIA.auth, { puntId: MONTSEC, dataHoraInici: '2026-11-10T21:00:00Z' });
    const res = await llista(MARIA.auth, '?quan=passats');
    expect(inicis(res)).toEqual(['2026-11-15T21:00:00.000Z', '2026-11-10T21:00:00.000Z']);
  });

  it('el pla d’un punt retirat després de crear-lo continua sortint, amb publicat: false', async () => {
    await crea(MARIA.auth, { puntId: PRADES, dataHoraInici: '2026-11-20T21:00:00Z' });
    retirats.add(PRADES);
    const res = await llista(MARIA.auth);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].punt).toEqual({
      id: PRADES,
      nom: 'Prades',
      municipi: 'Prades',
      publicat: false,
    });
  });

  it('respon 400 validation_error si quan no és futurs ni passats', async () => {
    const res = await llista(MARIA.auth, '?quan=ahir');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.list).not.toHaveBeenCalled();
  });

  it('torna una llista buida si no en té cap', async () => {
    const res = await llista(MARIA.auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("respon 404 profile_not_found si l'usuari no té perfil", async () => {
    const res = await llista(SENSE_PERFIL);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });
});

describe('GET /api/v1/plans/{id}', () => {
  it('torna el pla de l’usuari amb rol: creador', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await llegeix(MARIA.auth, pla.id);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ ...pla, rol: 'creador' });
    expect(repo.findVisible).toHaveBeenCalledWith(MARIA.perfil, pla.id);
  });

  it('el pla d’un altre usuari respon 404 plan_not_found, igual que un que no existeix', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);

    const dePere = await llegeix(PERE.auth, pla.id);
    const noExisteix = await llegeix(PERE.auth, NO_EXISTEIX);
    expect(dePere.status).toBe(404);
    expect(dePere.body).toEqual(noExisteix.body);
    expect(dePere.body.error.code).toBe('plan_not_found');
    expect(repo.findVisible).toHaveBeenCalledWith(PERE.perfil, pla.id);
  });

  it('un participant el llegeix amb rol: participant i sense el vincle al calendari del creador', async () => {
    const { body: pla } = await crea(MARIA.auth, { ...NOU, calendariEventId: 'event-de-maria' });
    participants.set(pla.id, new Set([PERE.perfil]));

    const res = await llegeix(PERE.auth, pla.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...pla, calendariEventId: null, rol: 'participant' });
    // El creador continua veient el seu vincle.
    expect((await llegeix(MARIA.auth, pla.id)).body.calendariEventId).toBe('event-de-maria');
  });

  it('un participant no el pot modificar, vincular ni esborrar: 404 com un pla aliè', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    participants.set(pla.id, new Set([PERE.perfil]));
    const token = `Bearer ${await tokenFor(PERE.auth)}`;

    const peticions = [
      request(app)
        .patch(`/api/v1/plans/${pla.id}`)
        .set('Authorization', token)
        .send({ notes: 'x' }),
      request(app)
        .put(`/api/v1/plans/${pla.id}/calendari`)
        .set('Authorization', token)
        .send({ calendariEventId: 'event-de-pere' }),
      request(app).delete(`/api/v1/plans/${pla.id}`).set('Authorization', token),
    ];
    for (const res of await Promise.all(peticions)) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('plan_not_found');
    }
    expect((await llegeix(MARIA.auth, pla.id)).body).toEqual({ ...pla, rol: 'creador' });
  });

  it('el pla d’un punt retirat després de crear-lo respon 200 amb publicat: false', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    retirats.add(MONTSEC);
    const res = await llegeix(MARIA.auth, pla.id);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...pla, punt: { ...pla.punt, publicat: false }, rol: 'creador' });
  });

  it('respon 400 validation_error si l’id no és un UUID', async () => {
    const res = await llegeix(MARIA.auth, 'el-meu-pla');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.findVisible).not.toHaveBeenCalled();
  });
});

const esborra = async (com: string, id: string) =>
  request(app)
    .delete(`/api/v1/plans/${id}`)
    .set('Authorization', `Bearer ${await tokenFor(com)}`);

describe('DELETE /api/v1/plans/{id}', () => {
  it('esborra el pla (204) i ja no surt ni a la llista ni al GET', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const res = await esborra(MARIA.auth, pla.id);
    expect(res.status).toBe(204);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(repo.delete).toHaveBeenCalledWith(MARIA.perfil, pla.id);
    expect((await llista(MARIA.auth)).body).toEqual([]);
    expect((await llegeix(MARIA.auth, pla.id)).status).toBe(404);
  });

  it('el pla d’un altre usuari respon 404 plan_not_found, igual que un que no existeix, i no s’esborra', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    const dePere = await esborra(PERE.auth, pla.id);
    const noExisteix = await esborra(PERE.auth, NO_EXISTEIX);
    expect(dePere.status).toBe(404);
    expect(dePere.body).toEqual(noExisteix.body);
    expect(dePere.body.error.code).toBe('plan_not_found');
    expect((await llegeix(MARIA.auth, pla.id)).status).toBe(200);
  });

  it('esborrar-lo dues vegades: la segona respon 404', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    expect((await esborra(MARIA.auth, pla.id)).status).toBe(204);
    expect((await esborra(MARIA.auth, pla.id)).status).toBe(404);
  });

  it('el pla d’un punt retirat també es pot esborrar', async () => {
    const { body: pla } = await crea(MARIA.auth, NOU);
    retirats.add(MONTSEC);
    expect((await esborra(MARIA.auth, pla.id)).status).toBe(204);
  });

  it('respon 400 validation_error si l’id no és un UUID', async () => {
    const res = await esborra(MARIA.auth, 'el-meu-pla');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it("respon 404 profile_not_found si l'usuari no té perfil", async () => {
    const res = await esborra(SENSE_PERFIL, NO_EXISTEIX);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
  });
});

describe('/api/v1/plans sense un usuari vàlid', () => {
  const ambToken = (test: request.Test, token?: string) =>
    token ? test.set('Authorization', `Bearer ${token}`) : test;
  const peticions = [
    [
      'PUT calendari',
      (token?: string) =>
        ambToken(request(app).put(`/api/v1/plans/${NO_EXISTEIX}/calendari`), token).send({
          calendariEventId: 'event-1',
        }),
    ],
    ['POST', (token?: string) => ambToken(request(app).post('/api/v1/plans'), token).send(NOU)],
    ['GET', (token?: string) => ambToken(request(app).get('/api/v1/plans'), token)],
    [
      'GET {id}',
      (token?: string) => ambToken(request(app).get(`/api/v1/plans/${NO_EXISTEIX}`), token),
    ],
    [
      'DELETE {id}',
      (token?: string) => ambToken(request(app).delete(`/api/v1/plans/${NO_EXISTEIX}`), token),
    ],
    [
      'PATCH {id}',
      (token?: string) =>
        ambToken(request(app).patch(`/api/v1/plans/${NO_EXISTEIX}`), token).send({ notes: 'x' }),
    ],
  ] as const;

  it.each(peticions)('%s sense Authorization respon 401', async (_metode, peticio) => {
    const res = await peticio();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
  });

  it.each(peticions)('%s amb un token d’una altra clau respon 401', async (_m, peticio) => {
    const altra = (await generateKeyPair('ES256')).privateKey;
    expect((await peticio(await tokenFor(MARIA.auth, altra))).status).toBe(401);
  });

  it.each(peticions)(
    '%s amb un compte bloquejat respon 403 account_blocked',
    async (_m, peticio) => {
      bloquejats.add(MARIA.auth);
      const res = await peticio(await tokenFor(MARIA.auth));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('account_blocked');
      expect(repo.create).not.toHaveBeenCalled();
      expect(repo.list).not.toHaveBeenCalled();
      expect(repo.findById).not.toHaveBeenCalled();
      expect(repo.findVisible).not.toHaveBeenCalled();
      expect(repo.setCalendarEvent).not.toHaveBeenCalled();
      expect(repo.delete).not.toHaveBeenCalled();
      expect(repo.update).not.toHaveBeenCalled();
    },
  );
});

describe('/api/v1/plans sense DATABASE_URL', () => {
  it.each([
    ['post', '/api/v1/plans'],
    ['get', '/api/v1/plans'],
    ['get', `/api/v1/plans/${NO_EXISTEIX}`],
    ['delete', `/api/v1/plans/${NO_EXISTEIX}`],
    ['patch', `/api/v1/plans/${NO_EXISTEIX}`],
  ] as const)('amb un JWT vàlid, %s %s respon 503 database_unavailable', async (method, path) => {
    const res = await request(createApp({ supabaseUrl, jwks, profileStore }))
      [method](path)
      .set('Authorization', `Bearer ${await tokenFor(MARIA.auth)}`)
      .send(NOU);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });
});

describe('/plans a l’OpenAPI', () => {
  it('documenta POST, GET, GET {id} i DELETE {id} amb els esquemes Pla i PlaNou', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const { post, get } = res.body.paths['/plans'];
    const { get: getId, patch, delete: deleteId } = res.body.paths['/plans/{id}'];
    const { put: putCalendar } = res.body.paths['/plans/{id}/calendari'];

    for (const operacio of [post, get, getId, patch, deleteId, putCalendar]) {
      expect(operacio.tags).toEqual(['Plans']);
      expect(operacio.security).toEqual([{ BearerSupabase: [] }]);
      expect(operacio.responses['403'].description).toContain('account_blocked');
    }
    expect(Object.keys(post.responses).sort()).toEqual([
      '201',
      '400',
      '401',
      '403',
      '404',
      '409',
      '422',
      '503',
    ]);
    expect(post.responses['409'].description).toContain('plan_limit_reached');
    expect(post.responses['409'].description).toContain('plan_already_exists');
    expect(get.parameters.map((p: { name: string }) => p.name)).toContain('quan');
    expect(getId.responses['404'].description).toContain('plan_not_found');
    expect(getId.responses['200'].content['application/json'].schema.$ref).toBe(
      '#/components/schemas/PlaAmbRol',
    );
    expect(res.body.components.schemas.PlaAmbRol.properties.rol.enum).toEqual([
      'creador',
      'participant',
    ]);
    expect(res.body.components.schemas.PlaAmbRol.required).toContain('rol');
    expect(res.body.components.schemas.Pla.properties).not.toHaveProperty('rol');
    expect(res.body.components.schemas).toHaveProperty('Pla');
    expect(res.body.components.schemas).toHaveProperty('PlaNou');
    expect(res.body.components.schemas).toHaveProperty('CalendariPla');
    expect(putCalendar.responses['204']).toBeDefined();
    expect(Object.keys(deleteId.responses).sort()).toEqual([
      '204',
      '400',
      '401',
      '403',
      '404',
      '503',
    ]);
    expect(deleteId.responses['404'].description).toContain('plan_not_found');
  });

  it('documenta PATCH {id} amb PlaCanvis i tots els errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const { patch } = res.body.paths['/plans/{id}'];
    expect(Object.keys(patch.responses).sort()).toEqual([
      '200',
      '400',
      '401',
      '403',
      '404',
      '409',
      '422',
      '503',
    ]);
    expect(patch.responses['409'].description).toContain('plan_finished');
    expect(patch.responses['409'].description).toContain('plan_already_exists');
    expect(patch.responses['422'].description).toContain('punt_not_found');
    expect(patch.responses['404'].description).toContain('plan_not_found');
    expect(patch.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/PlaCanvis',
    );
    expect(res.body.components.schemas.PlaCanvis.properties).not.toHaveProperty('calendariEventId');
  });
});
