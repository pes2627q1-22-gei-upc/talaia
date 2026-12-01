import { z } from 'zod';

const text = z.string().trim().min(1).max(4000);
export const CodiSchema = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const instant = z.iso.datetime({ offset: true });
const precisio = z.enum(['dia', 'hora', 'minut', 'segon']);
const textOcurrencia = z.strictObject({ notaVisibilitat: text, consellObservacio: text });
const textos = z.strictObject({
  ca: textOcurrencia,
  es: textOcurrencia.optional(),
  en: textOcurrencia.optional(),
});
const camps = {
  fenomenCodi: CodiSchema,
  fontCodi: CodiSchema.nullable(),
  metodeCalcul: text.nullable(),
  referenciaFont: text.nullable(),
  inici: instant,
  fi: instant,
  maxim: instant.nullable(),
  precisio: z.strictObject({ inici: precisio, fi: precisio, maxim: precisio.nullable() }),
  rellevancia: z.enum(['principal', 'secundari']),
  dificultatObservacio: z.enum(['baixa', 'mitjana', 'alta']),
  zhr: z
    .strictObject({
      valor: z.number().min(0),
      qualificador: z.enum(['estimat', 'aproximat', 'minim', 'variable']),
    })
    .nullable(),
  radiantMaxim: z
    .strictObject({
      ascensioRectaGraus: z.number().min(0).lt(360),
      declinacioGraus: z.number().min(-90).max(90),
    })
    .nullable(),
  textos,
  publicat: z.boolean(),
};
const coherencia = (v: z.infer<typeof DadesBase>, ctx: z.RefinementCtx) => {
  const start = Date.parse(v.inici),
    end = Date.parse(v.fi),
    max = v.maxim === null ? null : Date.parse(v.maxim);
  if (start >= end || (max !== null && (max < start || max > end)))
    ctx.addIssue({ code: 'custom', message: 'Interval o màxim invàlid', path: ['inici'] });
  if ((v.maxim === null) !== (v.precisio.maxim === null))
    ctx.addIssue({
      code: 'custom',
      message: 'La precisió del màxim ha de correspondre al màxim',
      path: ['precisio', 'maxim'],
    });
  if ((v.fontCodi === null) === (v.metodeCalcul === null))
    ctx.addIssue({
      code: 'custom',
      message: 'Cal una font o un mètode de càlcul, no tots dos',
      path: ['fontCodi'],
    });
};
export const DadesBase = z.strictObject(camps);
export const DadesAdminSchema = DadesBase.superRefine(coherencia);
export const NouAdminSchema = z
  .strictObject({
    codi: CodiSchema.refine((codi) => codi !== 'opcions', { error: 'Codi reservat' }),
    ...camps,
    textos: z.strictObject({ ca: textOcurrencia, es: textOcurrencia, en: textOcurrencia }),
  })
  .superRefine(coherencia)
  .meta({ id: 'EsdevenimentAdminNou' });
export const CanvisAdminSchema = DadesBase.partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Cal almenys un camp' })
  .meta({ id: 'EsdevenimentAdminCanvis' });
