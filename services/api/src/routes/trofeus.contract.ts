import type { FamiliaTrofeu, TrofeuNou, InsigniaNova, InsigniesResposta } from '@talaia/shared';
import { z } from 'zod';

export const InsigniaNovaSchema: z.ZodType<InsigniaNova> = z
  .object({
    codi: z.string(),
    anyEdicio: z.number().int().nullable(),
  })
  .meta({ id: 'InsigniaNova' });

export const InsigniesRespostaSchema: z.ZodType<InsigniesResposta> = z
  .object({
    total: z.number().int().nonnegative(),
    descobertes: z.number().int().nonnegative(),
    insignies: z.array(
      z
        .object({
          codi: z.string(),
          nom: z.string(),
          descripcio: z.string(),
          icona: z.string(),
          assolidaEl: z.iso.datetime(),
          edicions: z.array(z.number().int()),
        })
        .meta({ id: 'InsigniaDescoberta' }),
    ),
  })
  .meta({ id: 'InsigniesResposta' });

export const TrofeuNouSchema: z.ZodType<TrofeuNou> = z
  .object({
    familiaCodi: z.string(),
    nivell: z.number().int().positive(),
  })
  .meta({ id: 'TrofeuNou' });

export const FamiliaTrofeuSchema: z.ZodType<FamiliaTrofeu> = z
  .object({
    codi: z.string(),
    nom: z.string(),
    descripcio: z.string(),
    icona: z.string(),
    nivellAssolit: z
      .number()
      .int()
      .nonnegative()
      .meta({ description: 'Ordinal màxim assolit, o 0.' }),
    progres: z
      .number()
      .int()
      .nonnegative()
      .meta({ description: 'Recompte actual, que pot baixar si s’esborren observacions.' }),
    objectiu: z
      .number()
      .int()
      .positive()
      .meta({ description: 'Objectiu següent; si ja no hi ha següent, el de l’últim nivell.' }),
    nivellSeguent: z
      .number()
      .int()
      .positive()
      .nullable()
      .meta({ description: 'Ordinal següent al màxim històric, o null en completar la família.' }),
    nivells: z.array(
      z.object({
        nivell: z.number().int().positive(),
        objectiu: z.number().int().positive(),
        assolit: z.boolean(),
      }),
    ),
  })
  .meta({ id: 'FamiliaTrofeu' });
