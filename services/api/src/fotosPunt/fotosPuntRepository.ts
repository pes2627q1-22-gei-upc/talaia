import type { createDb } from '@talaia/db';
import { MAX_FOTOS_PENDENTS, MAX_FOTOS_PUNT } from '@talaia/shared';
import { sql } from 'kysely';

import { primeraPosicioLliure } from '../observacions/observacionsRepository';
import { BUCKET_FOTOS_PUNTS } from '../observacions/storageGateway';

type Db = ReturnType<typeof createDb>;

export type AddFotoPuntResult =
  | { ok: true; foto: { id: string; ordre: number; path: string } }
  | { ok: false; reason: 'punt_not_found' | 'limit' | 'pending_limit' };

/**
 * Fotos que els usuaris pugen als punts (HU30, TG-216). Les consultes només s'escriuen aquí
 * (ADR-0013); el perfil surt sempre del JWT. Un error de la base de dades es propaga (500).
 */
export type FotosPuntRepository = {
  /**
   * Desa una foto `PENDENT` del perfil al punt, si és publicat, a la primera posició lliure (0–4)
   * de les fotos del perfil en aquell punt. Abans, allibera les posicions de les fotos que no s'han
   * pujat i són d'abans de `pendentsAbansDe` (la URL de pujada ja ha caducat). `pending_limit` si
   * el perfil ja té `MAX_FOTOS_PENDENTS` fotos pendents entre tots els punts (sense comptar les
   * que ja no es poden pujar).
   */
  addFoto(
    perfilId: string,
    puntId: string,
    foto: { id: string; path: string },
    pendentsAbansDe: Date,
  ): Promise<AddFotoPuntResult>;
  /**
   * Les fotos `APROVADA` del punt amb el fitxer al bucket, de la més nova a la més antiga i com a
   * molt `limit`; `null` si el punt no és publicat (HU31, TG-218).
   */
  listAprovades(puntId: string, limit: number): Promise<FotoAprovada[] | null>;
};

export type FotoAprovada = { id: string; path: string; dataCreacio: Date };

/** Si el fitxer de la foto `f` ja és al bucket. També la fa servir la cua de moderació (TG-220). */
export const pujada = sql<boolean>`exists (select 1 from storage.objects o where o.bucket_id = ${BUCKET_FOTOS_PUNTS} and o.name = f.path)`;

export function createFotosPuntRepository(db: Db): FotosPuntRepository {
  return {
    async addFoto(perfilId, puntId, foto, pendentsAbansDe) {
      return db.transaction().execute(async (trx) => {
        // Bloqueja el perfil: dues fotos alhora no poden agafar la mateixa posició.
        await trx
          .selectFrom('perfils')
          .select('id')
          .where('id', '=', perfilId)
          .forUpdate()
          .executeTakeFirst();

        const punt = await trx
          .selectFrom('puntsObservacio')
          .select('id')
          .where('id', '=', puntId)
          .where('estat', '=', 'PUBLICAT')
          .forShare()
          .executeTakeFirst();
        if (!punt) return { ok: false, reason: 'punt_not_found' } as const;

        await trx
          .deleteFrom('fotosPunt as f')
          .where('f.perfilId', '=', perfilId)
          .where('f.puntId', '=', puntId)
          .where('f.estat', '=', 'PENDENT')
          .where('f.dataCreacio', '<', pendentsAbansDe)
          .where(({ not }) => not(pujada))
          .execute();

        const ocupades = await trx
          .selectFrom('fotosPunt')
          .select('ordre')
          .where('perfilId', '=', perfilId)
          .where('puntId', '=', puntId)
          .execute();
        const ordre = primeraPosicioLliure(
          ocupades.map((f) => f.ordre),
          MAX_FOTOS_PUNT,
        );
        if (ordre === undefined) return { ok: false, reason: 'limit' } as const;

        const { total } = await trx
          .selectFrom('fotosPunt as f')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('f.perfilId', '=', perfilId)
          .where('f.estat', '=', 'PENDENT')
          .where((eb) => eb.or([pujada, eb('f.dataCreacio', '>=', pendentsAbansDe)]))
          .executeTakeFirstOrThrow();
        if (Number(total) >= MAX_FOTOS_PENDENTS) {
          return { ok: false, reason: 'pending_limit' } as const;
        }

        await trx
          .insertInto('fotosPunt')
          .values({ id: foto.id, puntId, perfilId, ordre, path: foto.path })
          .execute();
        return { ok: true, foto: { id: foto.id, ordre, path: foto.path } } as const;
      });
    },

    async listAprovades(puntId, limit) {
      const punt = await db
        .selectFrom('puntsObservacio')
        .select('id')
        .where('id', '=', puntId)
        .where('estat', '=', 'PUBLICAT')
        .executeTakeFirst();
      if (!punt) return null;

      return (
        db
          .selectFrom('fotosPunt as f')
          .select(['f.id', 'f.path', 'f.dataCreacio'])
          .where('f.puntId', '=', puntId)
          .where('f.estat', '=', 'APROVADA')
          // Una foto aprovada sense fitxer seria un forat a la galeria.
          .where(pujada)
          .orderBy('f.dataCreacio', 'desc')
          .orderBy('f.id')
          .limit(limit)
          .execute()
      );
    },
  };
}
