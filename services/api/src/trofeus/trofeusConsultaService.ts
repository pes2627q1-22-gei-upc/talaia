import type { createDb } from '@talaia/db';
import type { FamiliaTrofeu } from '@talaia/shared';
import { idiomesPreferits, localized, type Idioma } from '../idioma';
import { createTrofeusRepository } from './trofeusRepository';

export type TrofeusConsultaService = {
  list(perfilId: string, acceptLanguage?: string): Promise<FamiliaTrofeu[]>;
};

type Textos = Partial<Record<Idioma, { nom: string; descripcio: string }>>;

export function createTrofeusConsultaService(
  db: ReturnType<typeof createDb>,
): TrofeusConsultaService {
  return {
    list(perfilId, acceptLanguage) {
      // Totes les lectures comparteixen la mateixa instantània, fins i tot si es crea una
      // observació mentre es prepara la resposta.
      return db
        .transaction()
        .setIsolationLevel('repeatable read')
        .execute(async (trx) => {
          const repo = createTrofeusRepository(trx);
          const families = await repo.families();
          const nivells = await repo.nivells();
          const assolits = await repo.assolits(perfilId);
          const progres = new Map(
            (await repo.progres(perfilId)).map((p) => [p.familiaCodi, p.progres]),
          );
          return families.map((familia) => {
            const text = localized(familia.textos as Textos, idiomesPreferits(acceptLanguage));
            if (!text?.nom || !text.descripcio)
              throw new Error(`Textos de trofeu invàlids: ${familia.codi}`);
            const ids = new Set(
              assolits.filter((a) => a.familiaCodi === familia.codi).map((a) => a.nivell),
            );
            const nivellAssolit = Math.max(0, ...ids);
            const llista = nivells
              .filter((n) => n.familiaCodi === familia.codi)
              .sort((a, b) => a.nivell - b.nivell)
              .map(({ nivell, objectiu }) => ({ nivell, objectiu, assolit: ids.has(nivell) }));
            const ultim = llista.at(-1);
            if (!ultim) throw new Error(`Família de trofeu sense nivells: ${familia.codi}`);
            const seguent = llista.find((n) => n.nivell > nivellAssolit);
            return {
              codi: familia.codi,
              nom: text.nom,
              descripcio: text.descripcio,
              icona: familia.icona,
              nivellAssolit,
              progres: progres.get(familia.codi) ?? 0,
              objectiu: (seguent ?? ultim).objectiu,
              nivellSeguent: seguent?.nivell ?? null,
              nivells: llista,
            };
          });
        });
    },
  };
}
