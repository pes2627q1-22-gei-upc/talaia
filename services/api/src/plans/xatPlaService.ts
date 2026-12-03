import { randomInt } from 'node:crypto';

import type { CodiPla, MissatgePla, ParticipantPla, UnioPla } from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import { createQuota } from './quota';
import { type CursorMissatges, MAX_PARTICIPANTS, type XatPlaRepository } from './xatPlaRepository';

/** Les lletres i xifres del codi: sense 0/O ni 1/I/L, com el `check` de la migració. */
export const ALFABET_CODI = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LLARGADA_CODI = 8;
/** El format del codi, el mateix que `plans_codi_invitacio_format`. */
export const CODI_PLA = /^[A-HJKMNP-Z2-9]{8}$/;

/** Missatges que pot enviar cada perfil per minut, entre tots els plans. */
export const MAX_MISSATGES_PER_MINUT = 20;
/** Intents d'unir-se amb un codi per perfil i hora: prou per a errors de picar, no per endevinar-ne. */
export const MAX_UNIONS_PER_HORA = 10;

const MINUT_MS = 60_000;
const HORA_MS = 60 * MINUT_MS;

/** Un codi nou amb `crypto`: no s'ha de poder deduire del d'un altre pla. */
export function generaCodi(): string {
  return Array.from(
    { length: LLARGADA_CODI },
    () => ALFABET_CODI[randomInt(ALFABET_CODI.length)],
  ).join('');
}

/**
 * El xat d'un pla (HU50, TG-302, ADR-0044). El perfil surt sempre del JWT. Qui no és el creador ni hi
 * participa rep un 404 `plan_not_found`, igual que si el pla no existís (no un 403).
 */
export type XatPlaService = {
  /** Només el creador: 403 `plan_creator_only` per a un participant. */
  codi(perfilId: string, plaId: string): Promise<CodiPla>;
  /**
   * 404 `invite_code_not_found`, 409 `participant_limit_reached` i 429 `too_many_requests`. `nou`:
   * si s'hi acaba d'afegir (el creador i qui ja hi era no canvien res).
   */
  unirSe(perfilId: string, codi: string): Promise<{ nou: boolean; unio: UnioPla }>;
  participants(perfilId: string, plaId: string): Promise<ParticipantPla[]>;
  missatges(perfilId: string, plaId: string, cursor?: CursorMissatges): Promise<MissatgePla[]>;
  /** 429 `too_many_requests` si el perfil ja n'ha enviat `MAX_MISSATGES_PER_MINUT` aquest minut. */
  envia(perfilId: string, plaId: string, text: string): Promise<MissatgePla>;
};

export type XatPlaServiceOptions = {
  /** Per fixar l'hora de les quotes als tests. */
  now?: () => number;
};

/** Un error de la base de dades arriba al client com a 503, i el detall queda al log. */
async function fromDatabase<T>(context: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (err) {
    console.error(`[xat] ${context}`, err);
    throw new ApiError(503, 'database_unavailable', 'Ara mateix no es pot accedir al xat del pla');
  }
}

/** El mateix error que `GET /plans/{id}`: qui no és del pla no en pot saber l'existència. */
const planNotFound = () => new ApiError(404, 'plan_not_found', 'No tens cap pla amb aquest id');

export function createXatPlaService(
  repository: XatPlaRepository,
  { now = Date.now }: XatPlaServiceOptions = {},
): XatPlaService {
  const quotaMissatges = createQuota({
    max: MAX_MISSATGES_PER_MINUT,
    finestraMs: MINUT_MS,
    missatge: `Com a molt pots enviar ${MAX_MISSATGES_PER_MINUT} missatges per minut`,
    now,
  });
  const quotaUnions = createQuota({
    max: MAX_UNIONS_PER_HORA,
    finestraMs: HORA_MS,
    missatge: `Has provat ${MAX_UNIONS_PER_HORA} codis aquesta hora: torna-ho a provar més tard`,
    now,
  });

  /** El rol al pla, o 404 si no n'és ni creador ni participant. */
  const rolAlPla = async (perfilId: string, plaId: string) => {
    const rol = await fromDatabase(`no s'ha pogut llegir el pla ${plaId}`, () =>
      repository.rol(perfilId, plaId),
    );
    if (!rol) throw planNotFound();
    return rol;
  };

  return {
    async codi(perfilId, plaId) {
      if ((await rolAlPla(perfilId, plaId)) !== 'creador') {
        throw new ApiError(
          403,
          'plan_creator_only',
          'Només qui ha creat el pla en pot veure el codi',
        );
      }
      const codi = await fromDatabase(`no s'ha pogut desar el codi del pla ${plaId}`, () =>
        repository.codi(perfilId, plaId, generaCodi),
      );
      if (!codi) throw planNotFound();
      return { codi };
    },

    async unirSe(perfilId, codi) {
      // Abans de mirar el codi: cada intent compta, també els que no troben cap pla.
      quotaUnions.consumeix(perfilId);
      const result = await fromDatabase("no s'ha pogut unir al pla", () =>
        repository.unirSe(perfilId, codi),
      );
      if (!result.ok) {
        throw result.reason === 'not_found'
          ? new ApiError(404, 'invite_code_not_found', 'Aquest codi no és de cap pla')
          : new ApiError(
              409,
              'participant_limit_reached',
              `Aquest pla ja té ${MAX_PARTICIPANTS} participants`,
            );
      }
      return { nou: result.nou, unio: { plaId: result.plaId, rol: result.rol } };
    },

    async participants(perfilId, plaId) {
      await rolAlPla(perfilId, plaId);
      const participants = await fromDatabase(
        `no s'han pogut llegir els participants del pla ${plaId}`,
        () => repository.participants(plaId),
      );
      if (participants.length === 0) throw planNotFound();
      return participants;
    },

    async missatges(perfilId, plaId, cursor) {
      await rolAlPla(perfilId, plaId);
      return fromDatabase(`no s'han pogut llegir els missatges del pla ${plaId}`, () =>
        repository.missatges(plaId, cursor),
      );
    },

    async envia(perfilId, plaId, text) {
      await rolAlPla(perfilId, plaId);
      quotaMissatges.consumeix(perfilId);
      const missatge = await fromDatabase(`no s'ha pogut desar el missatge al pla ${plaId}`, () =>
        repository.creaMissatge(perfilId, plaId, text),
      );
      if (!missatge) throw planNotFound();
      return missatge;
    },
  };
}
