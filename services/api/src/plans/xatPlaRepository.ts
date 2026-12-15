import type { createDb } from '@talaia/db';
import type { MissatgePla, ParticipantPla, RolAlPla } from '@talaia/shared';
import { sql } from 'kysely';

import { rolAlPla } from './accesPla';

type Db = ReturnType<typeof createDb>;

/** Participants per pla, a part del creador (ADR-0044): com el màxim de plans futurs. */
export const MAX_PARTICIPANTS = 20;
/** Missatges per resposta de `GET /plans/{id}/missatges`. */
export const MAX_MISSATGES = 200;
/**
 * El marge del cursor (ADR-0044): `data_creacio` és l'inici de la transacció, no el commit, i un
 * missatge pot fer commit després d'un de posterior. Es tornen a enviar els dels últims 10 s.
 */
export const MARGE_CURSOR_MS = 10_000;
/** Codis nous que es proven si el generat ja és d'un altre pla (31^8 combinacions: gairebé mai). */
export const INTENTS_CODI = 5;

const INDEX_CODI = 'plans_codi_invitacio_key';

/** On comença una pàgina de missatges: la consulta periòdica (`des`) o l'historial (`abans`). */
export type CursorMissatges = { des: Date } | { abans: string };

/**
 * `not_found`: cap pla té aquest codi. `full`: el pla ja té `MAX_PARTICIPANTS`. `nou` diu si s'ha
 * afegit el participant ara (si ja hi era, o és el creador, no es toca res).
 */
export type UnioResult =
  | { ok: true; plaId: string; rol: RolAlPla; nou: boolean }
  | { ok: false; reason: 'not_found' | 'full' };

/**
 * El xat d'un pla (HU50, TG-302, ADR-0044): codi d'invitació, participants i missatges. Les consultes
 * només s'escriuen aquí (ADR-0013). Les regles d'accés són a `xatPlaService.ts` amb `rol`, que rep
 * sempre el perfil del JWT.
 */
export type XatPlaRepository = {
  /** `rolAlPla`: creador, participant o `null` (el pla no existeix per a aquest perfil). */
  rol(perfilId: string, plaId: string): Promise<RolAlPla | null>;
  /**
   * El codi del pla del perfil. Si encara no en té, hi desa `nou()` (i un altre si ja és d'un altre
   * pla). `undefined` si el pla no existeix o no és seu.
   */
  codi(perfilId: string, plaId: string, nou: () => string): Promise<string | undefined>;
  /** Hi uneix el perfil, en una transacció que bloqueja el pla mentre compta els participants. */
  unirSe(perfilId: string, codi: string): Promise<UnioResult>;
  /** El creador i després els participants, per ordre d'arribada; `[]` si el pla no existeix. */
  participants(plaId: string): Promise<ParticipantPla[]>;
  /**
   * En ordre `(data_creacio, id)`. Sense cursor, els `MAX_MISSATGES` darrers.
   * - `des` (la consulta periòdica): els del marge, de `des` menys `MARGE_CURSOR_MS` fins a `des`,
   *   tots, i `MAX_MISSATGES` dels posteriors. El límit només compta els posteriors: així la
   *   consulta següent sempre avança, encara que el marge n'ompli més de `MAX_MISSATGES`.
   * - `abans` (l'historial): els `MAX_MISSATGES` anteriors al missatge amb aquest `id`; `[]` si no
   *   és d'aquest pla.
   */
  missatges(plaId: string, cursor?: CursorMissatges): Promise<MissatgePla[]>;
  /** Desa el missatge; `undefined` si el pla s'ha esborrat mentrestant. */
  creaMissatge(perfilId: string, plaId: string, text: string): Promise<MissatgePla | undefined>;
};

const errorPg = (err: unknown, code: string) =>
  typeof err === 'object' && err !== null && 'code' in err && err.code === code;

/** Violació d'un índex únic de Postgres (`23505`; `pg` hi posa el nom a `constraint`). */
const isUniqueViolation = (err: unknown, index: string) =>
  errorPg(err, '23505') && (err as { constraint?: unknown }).constraint === index;

/** Violació d'una clau forana (`23503`): el pla ja no hi és. */
const isForeignKeyViolation = (err: unknown) => errorPg(err, '23503');

const iso = (data: Date | string) => new Date(data).toISOString();

type FilaMissatge = {
  id: string;
  perfilId: string;
  autorNom: string | null;
  text: string;
  dataCreacio: Date | string;
};

const toMissatge = ({ id, perfilId, autorNom, text, dataCreacio }: FilaMissatge): MissatgePla => ({
  id,
  autor: { perfilId, nom: autorNom },
  text,
  dataCreacio: iso(dataCreacio),
});

export function createXatPlaRepository(db: Db): XatPlaRepository {
  const codiDelPla = (perfilId: string, plaId: string) =>
    db
      .selectFrom('plans')
      .select('codiInvitacio')
      .where('id', '=', plaId)
      .where('perfilId', '=', perfilId)
      .executeTakeFirst();

  return {
    rol: (perfilId, plaId) => rolAlPla(db, perfilId, plaId),

    async codi(perfilId, plaId, nou) {
      for (let intent = 1; intent <= INTENTS_CODI; intent++) {
        const pla = await codiDelPla(perfilId, plaId);
        if (!pla) return undefined;
        if (pla.codiInvitacio) return pla.codiInvitacio;
        try {
          // `is null`: si una altra petició l'ha desat mentrestant, no es trepitja; es torna a llegir.
          const desat = await db
            .updateTable('plans')
            .set({ codiInvitacio: nou() })
            .where('id', '=', plaId)
            .where('perfilId', '=', perfilId)
            .where('codiInvitacio', 'is', null)
            .returning('codiInvitacio')
            .executeTakeFirst();
          if (desat?.codiInvitacio) return desat.codiInvitacio;
        } catch (err) {
          if (!isUniqueViolation(err, INDEX_CODI)) throw err;
        }
      }
      throw new Error(`No s'ha pogut desar un codi d'invitació per al pla ${plaId}`);
    },

    async unirSe(perfilId, codi) {
      return db.transaction().execute(async (trx) => {
        // `for update`: dues unions alhora no poden passar totes dues el límit (ADR-0044).
        const pla = await trx
          .selectFrom('plans')
          .select(['id', 'perfilId'])
          .where('codiInvitacio', '=', codi)
          .forUpdate()
          .executeTakeFirst();
        if (!pla) return { ok: false, reason: 'not_found' } as const;
        // El creador no hi entra mai com a participant: ja és `plans.perfil_id`.
        if (pla.perfilId === perfilId) {
          return { ok: true, plaId: pla.id, rol: 'creador', nou: false } as const;
        }

        const { total, propi } = await trx
          .selectFrom('plansParticipants')
          .select((eb) => [
            eb.fn.countAll<string>().as('total'),
            eb.fn.countAll<string>().filterWhere('perfilId', '=', perfilId).as('propi'),
          ])
          .where('plaId', '=', pla.id)
          .executeTakeFirstOrThrow();
        // Ja hi és: no fa res, encara que el pla s'hagi omplert després.
        if (Number(propi) > 0) {
          return { ok: true, plaId: pla.id, rol: 'participant', nou: false } as const;
        }
        if (Number(total) >= MAX_PARTICIPANTS) return { ok: false, reason: 'full' } as const;

        await trx.insertInto('plansParticipants').values({ plaId: pla.id, perfilId }).execute();
        return { ok: true, plaId: pla.id, rol: 'participant', nou: true } as const;
      });
    },

    async participants(plaId) {
      const creador = await db
        .selectFrom('plans as pl')
        .innerJoin('perfils as p', 'p.id', 'pl.perfilId')
        .select(['p.id as perfilId', 'p.nom', 'p.avatarUrl', 'pl.dataCreacio as dataUnio'])
        .where('pl.id', '=', plaId)
        .executeTakeFirst();
      if (!creador) return [];
      const participants = await db
        .selectFrom('plansParticipants as pp')
        .innerJoin('perfils as p', 'p.id', 'pp.perfilId')
        .select(['p.id as perfilId', 'p.nom', 'p.avatarUrl', 'pp.dataUnio'])
        .where('pp.plaId', '=', plaId)
        .orderBy('pp.dataUnio')
        .orderBy('pp.perfilId')
        .execute();
      return [
        { ...creador, rol: 'creador' as const },
        ...participants.map((p) => ({ ...p, rol: 'participant' as const })),
      ].map(({ dataUnio, ...p }) => ({ ...p, dataUnio: iso(dataUnio) }));
    },

    async missatges(plaId, cursor) {
      const query = db
        .selectFrom('plansMissatges as m')
        .innerJoin('perfils as p', 'p.id', 'm.perfilId')
        .select(['m.id', 'm.perfilId', 'p.nom as autorNom', 'm.text', 'm.dataCreacio'])
        .where('m.plaId', '=', plaId);
      if (cursor && 'des' in cursor) {
        // ponytail: el marge va sense límit, perquè el fiten les quotes (20 missatges per minut i
        // perfil, 21 perfils per pla). Sense quotes, caldria paginar-lo.
        const marge = await query
          .where('m.dataCreacio', '>', new Date(cursor.des.getTime() - MARGE_CURSOR_MS))
          .where('m.dataCreacio', '<=', cursor.des)
          .orderBy('m.dataCreacio')
          .orderBy('m.id')
          .execute();
        const nous = await query
          .where('m.dataCreacio', '>', cursor.des)
          .orderBy('m.dataCreacio')
          .orderBy('m.id')
          .limit(MAX_MISSATGES)
          .execute();
        return [...marge, ...nous].map(toMissatge);
      }
      const anteriors = cursor
        ? query.where(
            sql<boolean>`(m.data_creacio, m.id) < (select a.data_creacio, a.id from plans_missatges a where a.id = ${cursor.abans} and a.pla_id = ${plaId})`,
          )
        : query;
      // Els darrers (o els anteriors a `abans`), que es tornen del més antic al més nou.
      const files = await anteriors
        .orderBy('m.dataCreacio', 'desc')
        .orderBy('m.id', 'desc')
        .limit(MAX_MISSATGES)
        .execute();
      return files.reverse().map(toMissatge);
    },

    async creaMissatge(perfilId, plaId, text) {
      try {
        const fila = await db
          .with('nou', (conn) =>
            conn
              .insertInto('plansMissatges')
              .values({ plaId, perfilId, text })
              .returning(['id', 'perfilId', 'text', 'dataCreacio']),
          )
          .selectFrom('nou')
          .innerJoin('perfils as p', 'p.id', 'nou.perfilId')
          .select(['nou.id', 'nou.perfilId', 'p.nom as autorNom', 'nou.text', 'nou.dataCreacio'])
          .executeTakeFirstOrThrow();
        return toMissatge(fila);
      } catch (err) {
        // El creador ha esborrat el pla entre la comprovació d'accés i l'insert.
        if (isForeignKeyViolation(err)) return undefined;
        throw err;
      }
    },
  };
}
