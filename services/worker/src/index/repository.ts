import type { DB } from '@talaia/db';
import type {
  IndexHora,
  IndexObjectiuHora,
  ObjectiuObservacio,
  PuntObservacio,
} from '@talaia/shared';
import { VERSIO_INDEX } from '@talaia/index';
import type { Kysely } from 'kysely';

/**
 * Persistència horària de l'índex (taula `index_visibilitat`): una fila per punt, objectiu i hora
 * (ADR-0041). Tornar a calcular una hora la substitueix, així el worker horari (TG-99) pot
 * recalcular sense duplicar. `desaIndexs` i `indexsDe` són el cel estrellat (la v2).
 */
export type IndexRepository = {
  desaIndexs(puntId: PuntObservacio['id'], hores: IndexHora[]): Promise<void>;
  indexsDe(puntId: PuntObservacio['id']): Promise<IndexHora[]>;
  /** L'índex de la resta d'objectius (ADR-0041), de qualsevol objectiu i hora. */
  desaIndexsObjectius(puntId: PuntObservacio['id'], files: FilaObjectiu[]): Promise<void>;
  indexsObjectiuDe(
    puntId: PuntObservacio['id'],
    objectiu: ObjectiuObservacio,
  ): Promise<IndexObjectiuHora[]>;
};

/**
 * Una fila d'un objectiu: el que calcula `calculaIndexObjectiu` i si la humitat s'ha corregit amb
 * la XEMA (cal citar l'SMC, ADR-0038). Absent: no.
 */
export type FilaObjectiu = IndexObjectiuHora & { humitatCorregida?: boolean };

/** L'objectiu de les files de `desaIndexs`: la v2 de sempre (ADR-0041). */
export const OBJECTIU_PER_DEFECTE: ObjectiuObservacio = 'cel_estrellat';

export function createInMemoryIndexRepository(): IndexRepository {
  const perPunt = new Map<string, Map<number, IndexHora>>();
  const objectius = new Map<string, Map<string, FilaObjectiu>>();
  return {
    async desaIndexsObjectius(puntId, files) {
      const desades = objectius.get(puntId) ?? new Map<string, FilaObjectiu>();
      for (const f of files) desades.set(`${f.objectiu}/${Date.parse(f.hora)}`, f);
      objectius.set(puntId, desades);
    },
    async indexsObjectiuDe(puntId, objectiu) {
      return [...(objectius.get(puntId)?.values() ?? [])]
        .filter((f) => f.objectiu === objectiu)
        .sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora));
    },
    async desaIndexs(puntId, hores) {
      const desades = perPunt.get(puntId) ?? new Map<number, IndexHora>();
      for (const h of hores) desades.set(Date.parse(h.hora), h);
      perPunt.set(puntId, desades);
    },
    async indexsDe(puntId) {
      return [...(perPunt.get(puntId)?.values() ?? [])].sort(
        (a, b) => Date.parse(a.hora) - Date.parse(b.hora),
      );
    },
  };
}

export function createKyselyIndexRepository(db: Kysely<DB>): IndexRepository {
  return {
    async desaIndexs(puntId, hores) {
      if (hores.length === 0) return;
      await db
        .insertInto('indexVisibilitat')
        .values(
          hores.map((h) => ({
            puntId,
            objectiu: OBJECTIU_PER_DEFECTE,
            hora: h.hora,
            valor: h.valor,
            franja: h.franja,
            factors: h.factors,
            foscorEstimada: h.foscorEstimada,
            versio: h.versio ?? 1,
            humitatCorregida: h.humitatCorregida ?? false,
          })),
        )
        .onConflict((oc) =>
          oc.columns(['puntId', 'objectiu', 'hora']).doUpdateSet((eb) => ({
            valor: eb.ref('excluded.valor'),
            franja: eb.ref('excluded.franja'),
            factors: eb.ref('excluded.factors'),
            foscorEstimada: eb.ref('excluded.foscorEstimada'),
            versio: eb.ref('excluded.versio'),
            humitatCorregida: eb.ref('excluded.humitatCorregida'),
            calculatEl: new Date(),
          })),
        )
        .execute();
    },
    async indexsDe(puntId) {
      const files = await db
        .selectFrom('indexVisibilitat')
        .select([
          'hora',
          'valor',
          'franja',
          'factors',
          'foscorEstimada',
          'versio',
          'humitatCorregida',
        ])
        .where('puntId', '=', puntId)
        .where('objectiu', '=', OBJECTIU_PER_DEFECTE)
        .orderBy('hora')
        .execute();
      return files.map((f) => ({
        hora: f.hora.toISOString(),
        valor: f.valor,
        franja: f.franja,
        factors: f.factors as IndexHora['factors'],
        foscorEstimada: f.foscorEstimada,
        versio: f.versio,
        humitatCorregida: f.humitatCorregida,
      }));
    },
    async desaIndexsObjectius(puntId, files) {
      if (files.length === 0) return;
      await db
        .insertInto('indexVisibilitat')
        .values(
          files.map((f) => ({
            puntId,
            objectiu: f.objectiu,
            hora: f.hora,
            valor: f.valor,
            franja: f.franja,
            factors: f.factors,
            foscorEstimada: f.foscorEstimada,
            versio: VERSIO_INDEX,
            humitatCorregida: f.humitatCorregida ?? false,
          })),
        )
        .onConflict((oc) =>
          oc.columns(['puntId', 'objectiu', 'hora']).doUpdateSet((eb) => ({
            valor: eb.ref('excluded.valor'),
            franja: eb.ref('excluded.franja'),
            factors: eb.ref('excluded.factors'),
            foscorEstimada: eb.ref('excluded.foscorEstimada'),
            versio: eb.ref('excluded.versio'),
            humitatCorregida: eb.ref('excluded.humitatCorregida'),
            calculatEl: new Date(),
          })),
        )
        .execute();
    },
    async indexsObjectiuDe(puntId, objectiu) {
      const files = await db
        .selectFrom('indexVisibilitat')
        .select(['objectiu', 'hora', 'valor', 'franja', 'factors', 'foscorEstimada'])
        .where('puntId', '=', puntId)
        .where('objectiu', '=', objectiu)
        .orderBy('hora')
        .execute();
      return files.map((f) => ({
        objectiu: f.objectiu as ObjectiuObservacio,
        hora: f.hora.toISOString(),
        valor: f.valor,
        franja: f.franja,
        factors: f.factors as IndexObjectiuHora['factors'],
        foscorEstimada: f.foscorEstimada,
      }));
    },
  };
}
