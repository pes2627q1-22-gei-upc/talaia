import { randomBytes } from 'node:crypto';

import {
  dinsRadi,
  lat,
  lon,
  puntDesDeLonLat,
  estacioXemaMesPropera,
  type createDb,
} from '@talaia/db';
import type { PuntProposat, PuntProposatNou } from '@talaia/shared';

import { MATEIX_LLOC_M } from './puntsAdminRepository';

type Db = ReturnType<typeof createDb>;

/** Màxim de propostes pendents de moderació per usuari (HU28). */
export const MAX_PROPOSTES_PENDENTS = 10;

/** L'índex únic de la migració `propostes_punts_unic`: el mateix nom en dues propostes pendents. */
export const INDEX_NOM_PENDENT = 'punts_propostes_pendents_nom_key';

/** Caràcters hexadecimals aleatoris al final de l'`slug`: dues propostes poden tenir el mateix nom. */
const LONGITUD_SUFIX = 6;
/** El màxim de l'`SlugSchema` de l'administració. */
const LONGITUD_MAXIMA_SLUG = 100;

/**
 * `limit`: l'usuari ja té `MAX_PROPOSTES_PENDENTS` propostes pendents. `duplicate`: ja en té una de
 * pendent a `MATEIX_LLOC_M` o menys, o amb el mateix nom (`INDEX_NOM_PENDENT`).
 */
export type CreatePropostaResult =
  { ok: true; punt: PuntProposat } | { ok: false; reason: 'limit' | 'duplicate' };

/** Propostes de punts de la comunitat (HU28, TG-214). Les consultes només s'escriuen aquí (ADR-0013). */
export type PropostesRepository = {
  /**
   * Crea el punt `COMUNITAT`/`PENDENT` del perfil, amb l'estació XEMA més propera, si no supera el
   * límit ni és un duplicat. Un error inesperat de la base de dades es llança tal qual.
   */
  create(perfilId: string, nou: PuntProposatNou): Promise<CreatePropostaResult>;
};

/** El nom en kebab-case, sense accents, amb lloc per al sufix: el format del `SlugSchema` de l'admin. */
export function slugBase(nom: string): string {
  const base = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, LONGITUD_MAXIMA_SLUG - LONGITUD_SUFIX - 1)
    .replace(/^-+|-+$/g, '');
  return base || 'punt';
}

/** `kebab(nom)-xxxxxx`, per exemple `mirador-de-la-mola-3f9a1c`. */
export function slugProposta(nom: string, sufix = randomBytes(LONGITUD_SUFIX / 2).toString('hex')) {
  return `${slugBase(nom)}-${sufix}`;
}

/** La violació de l'índex únic `index` de Postgres (`23505`; `pg` hi posa el nom a `constraint`). */
const isUniqueViolation = (err: unknown, index: string) =>
  typeof err === 'object' &&
  err !== null &&
  'code' in err &&
  err.code === '23505' &&
  'constraint' in err &&
  err.constraint === index;

export type PropostesRepositoryOptions = {
  /** El sufix de l'`slug`, per fixar-lo als tests. */
  sufix?: () => string;
};

export function createPropostesRepository(
  db: Db,
  { sufix }: PropostesRepositoryOptions = {},
): PropostesRepository {
  return {
    async create(perfilId, { lat: novaLat, lon: novaLon, ...nou }) {
      const ubicacio = puntDesDeLonLat(novaLon, novaLat);
      try {
        return await db.transaction().execute(async (trx) => {
          // Bloqueja el perfil: dues propostes alhora (un doble toc) no poden passar totes dues el
          // límit ni el control de duplicats.
          await trx
            .selectFrom('perfils')
            .select('id')
            .where('id', '=', perfilId)
            .forUpdate()
            .executeTakeFirst();

          const { total } = await trx
            .selectFrom('puntsObservacio')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .where('creadorId', '=', perfilId)
            .where('estat', '=', 'PENDENT')
            .executeTakeFirstOrThrow();
          if (Number(total) >= MAX_PROPOSTES_PENDENTS)
            return { ok: false, reason: 'limit' } as const;

          const aProp = await trx
            .selectFrom('puntsObservacio')
            .select('id')
            .where('creadorId', '=', perfilId)
            .where('estat', '=', 'PENDENT')
            .where((eb) => dinsRadi(eb.ref('ubicacio'), ubicacio, MATEIX_LLOC_M))
            .limit(1)
            .executeTakeFirst();
          if (aProp) return { ok: false, reason: 'duplicate' } as const;

          const insereix = () =>
            trx
              .insertInto('puntsObservacio')
              .values({
                slug: slugProposta(nou.nom, sufix?.()),
                nom: nou.nom,
                municipi: nou.municipi,
                descripcio: nou.descripcio,
                origen: 'COMUNITAT',
                estat: 'PENDENT',
                creadorId: perfilId,
                ubicacio,
                // `sqm` i `horitzo` queden a `null`: la foscor estimada fins que es calculin.
                estacioXema: estacioXemaMesPropera(ubicacio),
              })
              // Un `slug` repetit no fa fallar la transacció: no torna cap fila i es prova un altre
              // sufix. La resta de conflictes (el nom, `INDEX_NOM_PENDENT`) sí que llancen.
              .onConflict((oc) => oc.column('slug').doNothing())
              .returning((eb) => [
                'id',
                'nom',
                'municipi',
                'descripcio',
                'dataCreacio',
                lon(eb.ref('ubicacio')).as('lon'),
                lat(eb.ref('ubicacio')).as('lat'),
              ])
              .executeTakeFirst();

          const fila = (await insereix()) ?? (await insereix());
          if (!fila) throw new Error(`Dos slugs repetits seguits per a la proposta «${nou.nom}»`);
          return {
            ok: true,
            punt: {
              id: fila.id,
              nom: fila.nom,
              municipi: fila.municipi,
              descripcio: fila.descripcio,
              lat: fila.lat,
              lon: fila.lon,
              estat: 'PENDENT',
              dataCreacio: new Date(fila.dataCreacio).toISOString(),
            },
          } as const;
        });
      } catch (err) {
        if (isUniqueViolation(err, INDEX_NOM_PENDENT)) return { ok: false, reason: 'duplicate' };
        throw err;
      }
    },
  };
}
