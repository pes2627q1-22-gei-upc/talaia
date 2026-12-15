import type { ConstellacioFitxa, ConstellacioResum, FontConstellacio } from '@talaia/shared';
import { idiomesPreferits, localized, type Idioma } from '../idioma';
import { ApiError } from '../middleware/errors';
import type { ConstellacionsRepository, FilaConstellacio } from './constellacionsRepository';

type Textos = Partial<
  Record<Idioma, { nom?: string; descripcio?: string; font?: FontConstellacio }>
>;
export type CatalegConstellacionsService = {
  list(language?: string): Promise<ConstellacioResum[]>;
  get(codi: string, language?: string): Promise<ConstellacioFitxa>;
};

function fitxa(row: FilaConstellacio, language?: string): ConstellacioFitxa {
  const languages = idiomesPreferits(language);
  const textos = row.textos as Textos;
  const text = localized(textos, languages);
  if (!text?.nom) throw new Error(`Falta el nom de ${row.codi}`);
  const contingut = languages.map((idioma) => textos[idioma]).find((item) => item?.descripcio);
  return {
    codi: row.codi,
    nom: text.nom,
    descripcio: contingut?.descripcio ?? null,
    font: contingut?.font ?? null,
  };
}

export function createCatalegConstellacionsService(
  repository: ConstellacionsRepository,
): CatalegConstellacionsService {
  async function query<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      console.error('Error consultant el catàleg de constel·lacions', error);
      throw new ApiError(503, 'database_unavailable', 'El catàleg no està disponible');
    }
  }
  return {
    async list(language) {
      return (await query(() => repository.list())).map((row) => {
        const { codi, nom } = fitxa(row, language);
        return { codi, nom };
      });
    },
    async get(codi, language) {
      const row = await query(() => repository.find(codi));
      if (!row) throw new ApiError(404, 'constellacio_not_found', 'Constel·lació no trobada');
      return fitxa(row, language);
    },
  };
}
