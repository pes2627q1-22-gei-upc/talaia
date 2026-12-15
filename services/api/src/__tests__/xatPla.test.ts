import type { MissatgePla, ParticipantPla, RolAlPla } from '@talaia/shared';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';

import { createApp } from '../app';
import {
  type CursorMissatges,
  MARGE_CURSOR_MS,
  MAX_PARTICIPANTS,
  type XatPlaRepository,
} from '../plans/xatPlaRepository';
import {
  CODI_PLA,
  createXatPlaService,
  MAX_MISSATGES_PER_MINUT,
  MAX_UNIONS_PER_HORA,
} from '../plans/xatPlaService';
import type { ProfileStore } from '../services/profileService';

/**
 * El xat d'un pla (HU50, TG-302, ADR-0044): `POST /plans/{id}/codi`, `POST /plans/unir-se`,
 * `GET /plans/{id}/participants` i `GET`/`POST /plans/{id}/missatges`, amb JWT locals, perfils en
 * memòria, el servei de debò i un repositori en memòria que fa com les taules. L'SQL es prova a
 * `plans/__tests__/xatPlaRepository.test.ts`.
 */
const supabaseUrl = 'https://example.supabase.co';
const issuer = `${supabaseUrl}/auth/v1`;

const MARIA = { auth: 'maria-auth', perfil: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f', nom: 'Maria' };
const PERE = { auth: 'pere-auth', perfil: '0b9f6a52-3c1d-4e8f-9a7b-2d5c6e7f8a90', nom: 'Pere' };
const ANNA = { auth: 'anna-auth', perfil: '1c0a7b63-4d2e-4f9a-8b8c-3e6d7f8a9b01', nom: null };
const SENSE_PERFIL = 'sense-perfil-auth';
const USUARIS = [MARIA, PERE, ANNA];

/** El pla de la Maria, amb codi; en Pere ja hi participa i l'Anna no hi és. */
const PLA = '3d1e2f40-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const CODI = 'K7QM4XPA';
/** Un altre pla de la Maria, encara sense codi. */
const SENSE_CODI = '4e2f3a51-6b7c-4d8e-9f0a-1b2c3d4e5f60';
const NO_EXISTEIX = '9c4f5ea1-4d5e-4f60-b12c-3d4e5f607182';

const INICI = Date.parse('2026-12-13T20:00:00.000Z');
let ara: number;

let bloquejats: Set<string>;
const profileStore = {
  getAccountStatus: async (authUserId: string) => {
    const usuari = USUARIS.find((u) => u.auth === authUserId);
    return usuari
      ? { perfilId: usuari.perfil, rol: 'usuari' as const, bloquejat: bloquejats.has(usuari.auth) }
      : null;
  },
} as ProfileStore;

const nomDe = (perfilId: string) => USUARIS.find((u) => u.perfil === perfilId)?.nom ?? null;

/** Com les taules: `plans` (creador i codi), `plans_participants` i `plans_missatges`. */
function memoryRepository() {
  const plans = new Map<string, { creadorId: string; codi: string | null }>([
    [PLA, { creadorId: MARIA.perfil, codi: CODI }],
    [SENSE_CODI, { creadorId: MARIA.perfil, codi: null }],
  ]);
  const unions = new Map<string, { perfilId: string; dataUnio: string }[]>([
    [PLA, [{ perfilId: PERE.perfil, dataUnio: '2026-12-12T18:00:00.000Z' }]],
  ]);
  const missatges: (MissatgePla & { plaId: string })[] = [];
  let seguent = 1;

  const rolDe = (perfilId: string, plaId: string): RolAlPla | null => {
    const pla = plans.get(plaId);
    if (!pla) return null;
    if (pla.creadorId === perfilId) return 'creador';
    return unions.get(plaId)?.some((u) => u.perfilId === perfilId) ? 'participant' : null;
  };

  const repo: jest.Mocked<XatPlaRepository> = {
    rol: jest.fn(async (perfilId: string, plaId: string) => rolDe(perfilId, plaId)),
    codi: jest.fn(async (perfilId: string, plaId: string, nou: () => string) => {
      const pla = plans.get(plaId);
      if (!pla || pla.creadorId !== perfilId) return undefined;
      pla.codi ??= nou();
      return pla.codi;
    }),
    unirSe: jest.fn(async (perfilId: string, codi: string) => {
      const [plaId, pla] = [...plans].find(([, p]) => p.codi === codi) ?? [];
      if (!plaId || !pla) return { ok: false, reason: 'not_found' } as const;
      if (pla.creadorId === perfilId)
        return { ok: true, plaId, rol: 'creador', nou: false } as const;
      const delPla = unions.get(plaId) ?? [];
      if (delPla.some((u) => u.perfilId === perfilId)) {
        return { ok: true, plaId, rol: 'participant', nou: false } as const;
      }
      if (delPla.length >= MAX_PARTICIPANTS) return { ok: false, reason: 'full' } as const;
      unions.set(plaId, [...delPla, { perfilId, dataUnio: new Date(ara).toISOString() }]);
      return { ok: true, plaId, rol: 'participant', nou: true } as const;
    }),
    participants: jest.fn(async (plaId: string) => {
      const pla = plans.get(plaId);
      if (!pla) return [];
      const persona = (perfilId: string, rol: RolAlPla, dataUnio: string): ParticipantPla => ({
        perfilId,
        nom: nomDe(perfilId),
        avatarUrl: null,
        rol,
        dataUnio,
      });
      return [
        persona(pla.creadorId, 'creador', '2026-12-10T10:00:00.000Z'),
        ...(unions.get(plaId) ?? []).map((u) => persona(u.perfilId, 'participant', u.dataUnio)),
      ];
    }),
    missatges: jest.fn(async (plaId: string, cursor?: CursorMissatges) => {
      const delPla = missatges.filter((m) => m.plaId === plaId);
      const abans =
        cursor && 'abans' in cursor ? delPla.findIndex((m) => m.id === cursor.abans) : -1;
      return (
        cursor && 'des' in cursor
          ? delPla.filter((m) => Date.parse(m.dataCreacio) > +cursor.des - MARGE_CURSOR_MS)
          : cursor
            ? delPla.slice(0, Math.max(0, abans))
            : delPla
      ).map(({ plaId: _pla, ...m }) => m);
    }),
    creaMissatge: jest.fn(async (perfilId: string, plaId: string, text: string) => {
      if (!plans.has(plaId)) return undefined;
      const missatge = {
        id: `00000000-0000-4000-8000-${String(seguent++).padStart(12, '0')}`,
        autor: { perfilId, nom: nomDe(perfilId) },
        text,
        dataCreacio: new Date(ara).toISOString(),
      };
      missatges.push({ ...missatge, plaId });
      return missatge;
    }),
  };
  return { repo, plans, unions };
}

let privateKey: CryptoKey;
let jwks: ReturnType<typeof createLocalJWKSet>;
let memoria: ReturnType<typeof memoryRepository>;
let repo: jest.Mocked<XatPlaRepository>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(keyPair.publicKey)), alg: 'ES256', kid: 'test-key' }],
  });
});

beforeEach(() => {
  ara = INICI;
  bloquejats = new Set();
  memoria = memoryRepository();
  repo = memoria.repo;
  app = createApp({
    supabaseUrl,
    jwks,
    profileStore,
    xatPla: createXatPlaService(repo, { now: () => ara }),
  });
});

const tokenFor = (sub: string, key: CryptoKey = privateKey) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(key);

const auth = async (qui: string) => `Bearer ${await tokenFor(qui)}`;

const demanaCodi = async (qui: string, plaId: string) =>
  request(app)
    .post(`/api/v1/plans/${plaId}/codi`)
    .set('Authorization', await auth(qui));
const uneix = async (qui: string, body: unknown) =>
  request(app)
    .post('/api/v1/plans/unir-se')
    .set('Authorization', await auth(qui))
    .send(body as object);
const participantsDe = async (qui: string, plaId: string) =>
  request(app)
    .get(`/api/v1/plans/${plaId}/participants`)
    .set('Authorization', await auth(qui));
const llegeix = async (qui: string, plaId: string, query = '') =>
  request(app)
    .get(`/api/v1/plans/${plaId}/missatges${query}`)
    .set('Authorization', await auth(qui));
const escriu = async (qui: string, plaId: string, body: unknown) =>
  request(app)
    .post(`/api/v1/plans/${plaId}/missatges`)
    .set('Authorization', await auth(qui))
    .send(body as object);

describe('POST /api/v1/plans/{id}/codi', () => {
  it('el creador rep el codi del pla, sempre el mateix', async () => {
    const res = await demanaCodi(MARIA.auth, PLA);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ codi: CODI });
    expect(repo.codi).toHaveBeenCalledWith(MARIA.perfil, PLA, expect.any(Function));
  });

  it('la primera vegada el genera amb el format del check de la migració, i després no canvia', async () => {
    const primer = await demanaCodi(MARIA.auth, SENSE_CODI);
    expect(primer.status).toBe(200);
    expect(primer.body.codi).toMatch(CODI_PLA);
    expect((await demanaCodi(MARIA.auth, SENSE_CODI)).body).toEqual(primer.body);
    // Qui el té s'hi pot unir.
    expect((await uneix(ANNA.auth, primer.body)).status).toBe(201);
  });

  it('un participant rep 403 plan_creator_only i no el veu', async () => {
    const res = await demanaCodi(PERE.auth, PLA);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('plan_creator_only');
    expect(JSON.stringify(res.body)).not.toContain(CODI);
    expect(repo.codi).not.toHaveBeenCalled();
  });

  it('qualsevol altre rep 404 plan_not_found, igual que si el pla no existís', async () => {
    const aliè = await demanaCodi(ANNA.auth, PLA);
    const noExisteix = await demanaCodi(ANNA.auth, NO_EXISTEIX);
    expect(aliè.status).toBe(404);
    expect(aliè.body).toEqual(noExisteix.body);
    expect(aliè.body.error.code).toBe('plan_not_found');
    expect(repo.codi).not.toHaveBeenCalled();
  });

  it('400 validation_error si l’id no és un UUID', async () => {
    const res = await demanaCodi(MARIA.auth, 'el-meu-pla');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.rol).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/plans/unir-se', () => {
  it('s’hi uneix (201) amb el pla i el rol, i ja surt als participants', async () => {
    const res = await uneix(ANNA.auth, { codi: CODI });
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual({ plaId: PLA, rol: 'participant' });
    // El perfil surt del JWT.
    expect(repo.unirSe).toHaveBeenCalledWith(ANNA.perfil, CODI);
    const { body } = await participantsDe(ANNA.auth, PLA);
    expect(body.map((p: ParticipantPla) => p.perfilId)).toEqual([
      MARIA.perfil,
      PERE.perfil,
      ANNA.perfil,
    ]);
  });

  it('unir-s’hi dues vegades no fa res: 200 amb la mateixa resposta i cap fila nova', async () => {
    const primera = await uneix(ANNA.auth, { codi: CODI });
    const segona = await uneix(ANNA.auth, { codi: CODI });
    expect(segona.status).toBe(200);
    expect(segona.body).toEqual(primera.body);
    expect(memoria.unions.get(PLA)).toHaveLength(2);
  });

  it('el creador amb el seu codi: 200 amb rol creador, i no s’afegeix als participants', async () => {
    const res = await uneix(MARIA.auth, { codi: CODI });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ plaId: PLA, rol: 'creador' });
    expect(memoria.unions.get(PLA)?.map((u) => u.perfilId)).toEqual([PERE.perfil]);
  });

  it('normalitza el codi: espais als extrems i minúscules', async () => {
    const res = await uneix(ANNA.auth, { codi: '  k7qm4xpa\n' });
    expect(res.status).toBe(201);
    expect(repo.unirSe).toHaveBeenCalledWith(ANNA.perfil, CODI);
  });

  it.each<[string, unknown]>([
    ['un codi amb un 0', { codi: 'K7QM4XP0' }],
    ['un codi amb una I', { codi: 'K7QM4XPI' }],
    ['un codi de 7 caràcters', { codi: 'K7QM4XP' }],
    ['un codi amb un espai al mig', { codi: 'K7QM 4XPA' }],
    ['un codi que no és un text', { codi: 12345678 }],
    ['un cos sense codi', {}],
    ['un camp de més', { codi: CODI, perfilId: ANNA.perfil }],
  ])('rebutja %s amb 400 validation_error sense mirar cap pla', async (_cas, body) => {
    const res = await uneix(ANNA.auth, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.unirSe).not.toHaveBeenCalled();
  });

  it('un codi que no és de cap pla: 404 invite_code_not_found', async () => {
    const res = await uneix(ANNA.auth, { codi: 'ZZZZZZZZ' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('invite_code_not_found');
  });

  it(`amb ${MAX_PARTICIPANTS} participants, 409 participant_limit_reached; qui ja hi és, 200`, async () => {
    memoria.unions.set(PLA, [
      { perfilId: PERE.perfil, dataUnio: '2026-12-12T18:00:00.000Z' },
      ...Array.from({ length: MAX_PARTICIPANTS - 1 }, (_, i) => ({
        perfilId: `ffffffff-0000-4000-8000-${String(i).padStart(12, '0')}`,
        dataUnio: '2026-12-12T19:00:00.000Z',
      })),
    ]);
    const res = await uneix(ANNA.auth, { codi: CODI });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('participant_limit_reached');
    expect((await uneix(PERE.auth, { codi: CODI })).status).toBe(200);
  });

  it(`a partir de ${MAX_UNIONS_PER_HORA} intents l’hora (també els fallits), 429 amb Retry-After`, async () => {
    for (let i = 0; i < MAX_UNIONS_PER_HORA - 1; i++) {
      expect((await uneix(ANNA.auth, { codi: 'ZZZZZZZZ' })).status).toBe(404);
    }
    expect((await uneix(ANNA.auth, { codi: CODI })).status).toBe(201);

    ara += 15 * 60_000;
    const res = await uneix(ANNA.auth, { codi: 'ZZZZZZZZ' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_requests');
    expect(res.headers['retry-after']).toBe(String(45 * 60));
    expect(repo.unirSe).toHaveBeenCalledTimes(MAX_UNIONS_PER_HORA);
    // La quota és per perfil.
    expect((await uneix(PERE.auth, { codi: CODI })).status).toBe(200);
    // Passada l'hora, es pot tornar a provar.
    ara = INICI + 60 * 60_000;
    expect((await uneix(ANNA.auth, { codi: CODI })).status).toBe(200);
  });

  it('un codi mal format no compta per a la quota', async () => {
    for (let i = 0; i < MAX_UNIONS_PER_HORA; i++) {
      expect((await uneix(ANNA.auth, { codi: 'curt' })).status).toBe(400);
    }
    expect((await uneix(ANNA.auth, { codi: CODI })).status).toBe(201);
  });
});

describe('GET /api/v1/plans/{id}/participants', () => {
  it.each([
    ['el creador', MARIA.auth],
    ['un participant', PERE.auth],
  ])('%s veu el creador primer i després els participants', async (_qui, auth) => {
    const res = await participantsDe(auth, PLA);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toEqual([
      {
        perfilId: MARIA.perfil,
        nom: 'Maria',
        avatarUrl: null,
        rol: 'creador',
        dataUnio: '2026-12-10T10:00:00.000Z',
      },
      {
        perfilId: PERE.perfil,
        nom: 'Pere',
        avatarUrl: null,
        rol: 'participant',
        dataUnio: '2026-12-12T18:00:00.000Z',
      },
    ]);
  });

  it('qualsevol altre rep 404 plan_not_found, igual que si el pla no existís', async () => {
    const aliè = await participantsDe(ANNA.auth, PLA);
    const noExisteix = await participantsDe(ANNA.auth, NO_EXISTEIX);
    expect(aliè.status).toBe(404);
    expect(aliè.body).toEqual(noExisteix.body);
    expect(aliè.body.error.code).toBe('plan_not_found');
    expect(repo.participants).not.toHaveBeenCalled();
  });
});

describe('GET i POST /api/v1/plans/{id}/missatges', () => {
  it('un participant escriu (201) i tots dos el llegeixen, en ordre, amb el nom de l’autor', async () => {
    const enviat = await escriu(PERE.auth, PLA, { text: 'Porto el trípode' });
    expect(enviat.status).toBe(201);
    expect(enviat.headers['cache-control']).toBe('no-store');
    expect(enviat.body).toEqual({
      id: expect.any(String),
      autor: { perfilId: PERE.perfil, nom: 'Pere' },
      text: 'Porto el trípode',
      dataCreacio: new Date(INICI).toISOString(),
    });
    // El perfil surt del JWT i el text es desa tal com arriba.
    expect(repo.creaMissatge).toHaveBeenCalledWith(PERE.perfil, PLA, 'Porto el trípode');

    ara += 1_000;
    await escriu(MARIA.auth, PLA, { text: '  Perfecte!\n' });

    for (const auth of [MARIA.auth, PERE.auth]) {
      const res = await llegeix(auth, PLA);
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.map((m: MissatgePla) => [m.autor.nom, m.text])).toEqual([
        ['Pere', 'Porto el trípode'],
        ['Maria', '  Perfecte!\n'],
      ]);
    }
  });

  it('amb ?des=, els des del cursor menys el marge: l’app hi descarta els repetits per id', async () => {
    const primer = (await escriu(PERE.auth, PLA, { text: 'Primer' })).body as MissatgePla;
    ara += 30_000;
    await escriu(MARIA.auth, PLA, { text: 'Segon' });

    const res = await llegeix(MARIA.auth, PLA, `?des=${encodeURIComponent(primer.dataCreacio)}`);
    expect(res.status).toBe(200);
    expect(repo.missatges).toHaveBeenCalledWith(PLA, { des: new Date(primer.dataCreacio) });
    // El primer torna pel marge de 10 s; el segon és nou.
    expect(res.body.map((m: MissatgePla) => m.text)).toEqual(['Primer', 'Segon']);

    const desDelSegon = new Date(INICI + 30_000 + MARGE_CURSOR_MS).toISOString();
    expect((await llegeix(MARIA.auth, PLA, `?des=${desDelSegon}`)).body).toEqual([]);
  });

  it('?des= buit és com no enviar-lo; amb zona +01:00 també val', async () => {
    await llegeix(PERE.auth, PLA, '?des=');
    expect(repo.missatges).toHaveBeenLastCalledWith(PLA, undefined);
    const res = await llegeix(
      PERE.auth,
      PLA,
      `?des=${encodeURIComponent('2026-12-13T21:00:00+01:00')}`,
    );
    expect(res.status).toBe(200);
    expect(repo.missatges).toHaveBeenLastCalledWith(PLA, { des: new Date('2026-12-13T20:00:00Z') });
  });

  it.each(['ahir', '2026-12-13T20:00:00', '2026-12-13'])(
    '?des=%s (sense zona o no és una data) respon 400 validation_error',
    async (des) => {
      const res = await llegeix(PERE.auth, PLA, `?des=${des}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('validation_error');
      expect(repo.missatges).not.toHaveBeenCalled();
    },
  );

  it('amb ?abans=, l’historial anterior a aquell missatge', async () => {
    await escriu(PERE.auth, PLA, { text: 'Primer' });
    ara += 1_000;
    const segon = (await escriu(MARIA.auth, PLA, { text: 'Segon' })).body as MissatgePla;

    const res = await llegeix(MARIA.auth, PLA, `?abans=${segon.id}`);
    expect(res.status).toBe(200);
    expect(repo.missatges).toHaveBeenLastCalledWith(PLA, { abans: segon.id });
    expect(res.body.map((m: MissatgePla) => m.text)).toEqual(['Primer']);
  });

  it.each([
    ['?abans=no-es-un-uuid', 'abans que no és un id'],
    [`?abans=${NO_EXISTEIX}&des=2026-12-13T20:00:00Z`, 'des i abans alhora'],
  ])('%s (%s) respon 400 validation_error', async (query) => {
    const res = await llegeix(PERE.auth, PLA, query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.missatges).not.toHaveBeenCalled();
  });

  it('qui no és del pla rep 404 plan_not_found, en llegir i en escriure, i no es desa res', async () => {
    const llegir = await llegeix(ANNA.auth, PLA);
    const escriure = await escriu(ANNA.auth, PLA, { text: 'Hola?' });
    const noExisteix = await llegeix(ANNA.auth, NO_EXISTEIX);
    for (const res of [llegir, escriure]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual(noExisteix.body);
      expect(res.body.error.code).toBe('plan_not_found');
    }
    expect(repo.missatges).not.toHaveBeenCalled();
    expect(repo.creaMissatge).not.toHaveBeenCalled();
  });

  it('si el pla s’esborra entre la comprovació i l’insert, 404 plan_not_found', async () => {
    repo.creaMissatge.mockResolvedValueOnce(undefined);
    const res = await escriu(PERE.auth, PLA, { text: 'Hola' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('plan_not_found');
  });

  it.each<[string, unknown]>([
    ['un text buit', { text: '' }],
    ['un text només d’espais, tabuladors i salts de línia', { text: ' \t\r\n ' }],
    ['un text de 1.001 caràcters', { text: 'a'.repeat(1001) }],
    ['un text amb el caràcter nul, que Postgres no desa', { text: 'Hola\u0000' }],
    ['un text que no és un text', { text: 42 }],
    ['un cos sense text', {}],
    ['un camp de més', { text: 'Hola', perfilId: MARIA.perfil }],
  ])('rebutja %s amb 400 validation_error sense tocar la base de dades', async (_cas, body) => {
    const res = await escriu(PERE.auth, PLA, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(repo.rol).not.toHaveBeenCalled();
    expect(repo.creaMissatge).not.toHaveBeenCalled();
  });

  it('1.000 caràcters es compten com Postgres (char_length), no en unitats UTF-16', async () => {
    // 1.000 emojis són 2.000 unitats UTF-16 i 1.000 caràcters per al `check`.
    expect((await escriu(PERE.auth, PLA, { text: '🔭'.repeat(1000) })).status).toBe(201);
    expect((await escriu(PERE.auth, PLA, { text: '🔭'.repeat(1001) })).status).toBe(400);
  });

  it(`a partir de ${MAX_MISSATGES_PER_MINUT} missatges en un minut, 429 amb Retry-After`, async () => {
    for (let i = 0; i < MAX_MISSATGES_PER_MINUT; i++) {
      expect((await escriu(PERE.auth, PLA, { text: `Missatge ${i}` })).status).toBe(201);
    }
    ara += 20_000;
    const res = await escriu(PERE.auth, PLA, { text: 'Un de més' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_requests');
    expect(res.headers['retry-after']).toBe('40');
    expect(repo.creaMissatge).toHaveBeenCalledTimes(MAX_MISSATGES_PER_MINUT);
    // Llegir no hi compta, i la quota és per perfil.
    expect((await llegeix(PERE.auth, PLA)).status).toBe(200);
    expect((await escriu(MARIA.auth, PLA, { text: 'Calma!' })).status).toBe(201);
    // Passat el minut, ja pot tornar a escriure.
    ara = INICI + 60_000;
    expect((await escriu(PERE.auth, PLA, { text: 'Ja hi soc' })).status).toBe(201);
  });
});

describe('el xat d’un pla sense un usuari vàlid', () => {
  const peticions = [
    ['POST codi', () => request(app).post(`/api/v1/plans/${PLA}/codi`)],
    ['POST unir-se', () => request(app).post('/api/v1/plans/unir-se').send({ codi: CODI })],
    ['GET participants', () => request(app).get(`/api/v1/plans/${PLA}/participants`)],
    ['GET missatges', () => request(app).get(`/api/v1/plans/${PLA}/missatges`)],
    [
      'POST missatges',
      () => request(app).post(`/api/v1/plans/${PLA}/missatges`).send({ text: 'Hola' }),
    ],
  ] as const;

  const capCrida = () => {
    for (const metode of Object.values(repo)) expect(metode).not.toHaveBeenCalled();
  };

  it.each(peticions)('%s sense Authorization respon 401', async (_m, peticio) => {
    const res = await peticio();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthorized');
    capCrida();
  });

  it.each(peticions)('%s amb un token d’una altra clau respon 401', async (_m, peticio) => {
    const altra = (await generateKeyPair('ES256')).privateKey;
    const res = await peticio().set('Authorization', `Bearer ${await tokenFor(PERE.auth, altra)}`);
    expect(res.status).toBe(401);
    capCrida();
  });

  it.each(peticions)(
    '%s amb un compte bloquejat respon 403 account_blocked i no hi arriba',
    async (_m, peticio) => {
      bloquejats.add(PERE.auth);
      const res = await peticio().set('Authorization', await auth(PERE.auth));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('account_blocked');
      capCrida();
    },
  );

  it.each(peticions)('%s sense perfil respon 404 profile_not_found', async (_m, peticio) => {
    const res = await peticio().set('Authorization', await auth(SENSE_PERFIL));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('profile_not_found');
    capCrida();
  });

  it.each(peticions)(
    '%s sense DATABASE_URL respon 503 database_unavailable',
    async (_m, peticio) => {
      app = createApp({ supabaseUrl, jwks, profileStore });
      const res = await peticio().set('Authorization', await auth(PERE.auth));
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('database_unavailable');
    },
  );
});

describe('el xat d’un pla a l’OpenAPI', () => {
  it('documenta les cinc rutes amb els esquemes i tots els errors', async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const { paths, components } = res.body;
    const codi = paths['/plans/{id}/codi'].post;
    const unirSe = paths['/plans/unir-se'].post;
    const participants = paths['/plans/{id}/participants'].get;
    const { get: missatges, post: envia } = paths['/plans/{id}/missatges'];

    for (const operacio of [codi, unirSe, participants, missatges, envia]) {
      expect(operacio.tags).toEqual(['Plans']);
      expect(operacio.security).toEqual([{ BearerSupabase: [] }]);
      expect(operacio.responses['401']).toBeDefined();
      expect(operacio.responses['403'].description).toContain('account_blocked');
      expect(operacio.responses['503']).toBeDefined();
    }
    const codis = (operacio: { responses: object }) => Object.keys(operacio.responses).sort();
    expect(codis(codi)).toEqual(['200', '400', '401', '403', '404', '503']);
    expect(codi.responses['403'].description).toContain('plan_creator_only');
    expect(codis(unirSe)).toEqual(['200', '201', '400', '401', '403', '404', '409', '429', '503']);
    expect(unirSe.responses['404'].description).toContain('invite_code_not_found');
    expect(unirSe.responses['409'].description).toContain('participant_limit_reached');
    expect(unirSe.responses['429'].headers).toHaveProperty('Retry-After');
    expect(codis(participants)).toEqual(['200', '400', '401', '403', '404', '503']);
    expect(codis(missatges)).toEqual(['200', '400', '401', '403', '404', '503']);
    expect(missatges.parameters.map((p: { name: string }) => p.name)).toEqual(
      expect.arrayContaining(['des', 'abans']),
    );
    expect(codis(envia)).toEqual(['201', '400', '401', '403', '404', '429', '503']);
    expect(envia.responses['429'].headers).toHaveProperty('Retry-After');
    for (const operacio of [codi, participants, missatges, envia]) {
      expect(operacio.responses['404'].description).toContain('plan_not_found');
    }
    for (const esquema of ['CodiPla', 'UnirSePla', 'UnioPla', 'ParticipantPla', 'MissatgePla']) {
      expect(components.schemas).toHaveProperty(esquema);
    }
    expect(components.schemas.UnirSePla.properties.codi.pattern).toBe(CODI_PLA.source);
    expect(components.schemas.MissatgePlaNou.required).toEqual(['text']);
  });
});
