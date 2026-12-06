import type { createDb } from '@talaia/db';
import type { InsigniesResposta, InsigniaDescoberta } from '@talaia/shared';
import { idiomesPreferits, localized, type Idioma } from '../idioma';

type Textos = Partial<Record<Idioma, { nom: string; descripcio: string }>>;
export type InsigniesConsultaService = {
  list(perfilId: string, acceptLanguage?: string): Promise<InsigniesResposta>;
};

export function createInsigniesConsultaService(
  db: ReturnType<typeof createDb>,
): InsigniesConsultaService {
  return {
    list(perfilId, acceptLanguage) {
      return db
        .transaction()
        .setIsolationLevel('repeatable read')
        .execute(async (trx) => {
          const total = await trx
            .selectFrom('insignies')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .executeTakeFirstOrThrow();
          const files = await trx
            .selectFrom('insigniesAssolides as a')
            .innerJoin('insignies as i', 'i.codi', 'a.insigniaCodi')
            .select(['i.codi', 'i.textos', 'i.icona', 'a.anyEdicio', 'a.assolidaEl'])
            .where('a.perfilId', '=', perfilId)
            .orderBy('i.codi')
            .orderBy('a.anyEdicio')
            .execute();
          const map = new Map<string, InsigniaDescoberta>();
          for (const fila of files) {
            let entrada = map.get(fila.codi);
            const data = new Date(fila.assolidaEl).toISOString();
            if (!entrada) {
              const text = localized(fila.textos as Textos, idiomesPreferits(acceptLanguage));
              if (!text?.nom || !text.descripcio)
                throw new Error(`Textos d'insígnia invàlids: ${fila.codi}`);
              entrada = {
                codi: fila.codi,
                nom: text.nom,
                descripcio: text.descripcio,
                icona: fila.icona,
                assolidaEl: data,
                edicions: [],
              };
              map.set(fila.codi, entrada);
            }
            if (data < entrada.assolidaEl) entrada.assolidaEl = data;
            if (fila.anyEdicio !== null) entrada.edicions.push(fila.anyEdicio);
          }
          return {
            total: Number(total.total),
            descobertes: map.size,
            insignies: [...map.values()],
          };
        });
    },
  };
}
