import type { createDb } from '@talaia/db';
import type {
  EsdevenimentAdmin,
  EsdevenimentAdminCanvis,
  EsdevenimentAdminDades,
  EsdevenimentAdminNou,
  OpcionsCalendariAdmin,
  TipusFenomen,
} from '@talaia/shared';
import { ApiError } from '../middleware/errors';
import { DadesAdminSchema, DadesBase } from './adminSchema';
import { TIPUS_FENOMEN } from './tipus';

type Db = ReturnType<typeof createDb>;
type Fila = {
  codi: string;
  fenomenCodi: string;
  fontCodi: string | null;
  metodeCalcul: string | null;
  referenciaFont: string | null;
  inici: Date;
  fi: Date;
  maxim: Date | null;
  precisio: unknown;
  rellevancia: 'principal' | 'secundari';
  dificultatObservacio: 'baixa' | 'mitjana' | 'alta';
  zhr: unknown;
  radiantMaxim: unknown;
  textos: unknown;
  publicat: boolean;
  detallCalcul: unknown;
  dataActualitzacio: Date;
};

function map(f: Fila): EsdevenimentAdmin {
  return {
    codi: f.codi,
    fenomenCodi: f.fenomenCodi,
    fontCodi: f.fontCodi,
    metodeCalcul: f.metodeCalcul,
    referenciaFont: f.referenciaFont,
    publicat: f.publicat,
    rellevancia: f.rellevancia,
    dificultatObservacio: f.dificultatObservacio,
    detallCalcul: f.detallCalcul,
    inici: f.inici.toISOString(),
    fi: f.fi.toISOString(),
    maxim: f.maxim?.toISOString() ?? null,
    dataActualitzacio: f.dataActualitzacio.toISOString(),
    precisio: f.precisio as EsdevenimentAdmin['precisio'],
    zhr: f.zhr as EsdevenimentAdmin['zhr'],
    radiantMaxim: f.radiantMaxim as EsdevenimentAdmin['radiantMaxim'],
    textos: f.textos as EsdevenimentAdmin['textos'],
  };
}

// Els JSONB històrics usen snake_case; CamelCasePlugin converteix les claus en llegir.
function dbValues(v: EsdevenimentAdminDades) {
  const textos = Object.fromEntries(
    Object.entries(v.textos).map(([lang, t]) => [
      lang,
      { nota_visibilitat: t.notaVisibilitat, consell_observacio: t.consellObservacio },
    ]),
  );
  const radiant = v.radiantMaxim && {
    ascensio_recta_graus: v.radiantMaxim.ascensioRectaGraus,
    declinacio_graus: v.radiantMaxim.declinacioGraus,
  };
  return {
    ...v,
    inici: new Date(v.inici),
    fi: new Date(v.fi),
    maxim: v.maxim ? new Date(v.maxim) : null,
    precisio: JSON.stringify(v.precisio),
    textos: JSON.stringify(textos),
    zhr: v.zhr ? JSON.stringify(v.zhr) : null,
    radiantMaxim: radiant ? JSON.stringify(radiant) : null,
  };
}

export type EsdevenimentsAdminRepository = {
  list(): Promise<EsdevenimentAdmin[]>;
  find(codi: string): Promise<EsdevenimentAdmin | undefined>;
  options(): Promise<OpcionsCalendariAdmin>;
  create(nou: EsdevenimentAdminNou): Promise<EsdevenimentAdmin | undefined>;
  update(codi: string, canvis: EsdevenimentAdminCanvis): Promise<EsdevenimentAdmin | undefined>;
};

async function validateRefs(db: Db, v: EsdevenimentAdminDades) {
  const fenomen = await db
    .selectFrom('fenomensAstronomics')
    .select(['tipusCodi', 'publicableCalendari'])
    .where('codi', '=', v.fenomenCodi)
    .executeTakeFirst();
  if (
    !fenomen ||
    !fenomen.publicableCalendari ||
    !TIPUS_FENOMEN.includes(fenomen.tipusCodi as TipusFenomen)
  )
    throw new ApiError(422, 'phenomenon_not_found', 'Fenomen publicable inexistent');
  if (fenomen.tipusCodi !== 'pluja_estels' && (v.zhr !== null || v.radiantMaxim !== null))
    throw new ApiError(
      400,
      'validation_error',
      'ZHR i radiant només corresponen a pluges d’estels',
    );
  if (
    v.fontCodi &&
    !(await db
      .selectFrom('fontsAstronomiques')
      .select('codi')
      .where('codi', '=', v.fontCodi)
      .executeTakeFirst())
  )
    throw new ApiError(422, 'source_not_found', 'Font inexistent');
  if (
    v.metodeCalcul &&
    !(await db
      .selectFrom('esdevenimentsAstronomics')
      .select('codi')
      .where('metodeCalcul', '=', v.metodeCalcul)
      .executeTakeFirst())
  )
    throw new ApiError(422, 'method_not_found', 'Mètode de càlcul inexistent');
}

export function createEsdevenimentsAdminRepository(db: Db): EsdevenimentsAdminRepository {
  const base = () => db.selectFrom('esdevenimentsAstronomics').selectAll();
  return {
    async list() {
      return (await base().orderBy('inici').orderBy('codi').execute()).map(map);
    },
    async find(codi) {
      const f = await base().where('codi', '=', codi).executeTakeFirst();
      return f && map(f);
    },
    async options() {
      const [fenomens, fonts, metodes] = await Promise.all([
        db
          .selectFrom('fenomensAstronomics')
          .select(['codi', 'tipusCodi', 'textos'])
          .where('publicableCalendari', '=', true)
          .where('tipusCodi', 'in', [...TIPUS_FENOMEN])
          .orderBy('codi')
          .execute(),
        db
          .selectFrom('fontsAstronomiques')
          .select(['codi', 'organitzacio', 'titol', 'url', 'anyPublicacio'])
          .orderBy('codi')
          .execute(),
        db
          .selectFrom('esdevenimentsAstronomics')
          .select('metodeCalcul')
          .distinct()
          .where('metodeCalcul', 'is not', null)
          .orderBy('metodeCalcul')
          .execute(),
      ]);
      return {
        fenomens: fenomens.map((f) => ({
          codi: f.codi,
          tipus: f.tipusCodi as TipusFenomen,
          nom: (f.textos as { ca: { nom: string } }).ca.nom,
        })),
        fonts,
        metodesCalcul: metodes.flatMap((m) => (m.metodeCalcul ? [m.metodeCalcul] : [])),
      };
    },
    async create(nou) {
      return db.transaction().execute(async (trx) => {
        await validateRefs(trx, nou);
        const f = await trx
          .insertInto('esdevenimentsAstronomics')
          .values({ codi: nou.codi, ...dbValues(nou), rellevantCatalunya: true })
          .onConflict((oc) => oc.column('codi').doNothing())
          .returningAll()
          .executeTakeFirst();
        return f && map(f);
      });
    },
    async update(codi, canvis) {
      return db.transaction().execute(async (trx) => {
        const f = await trx
          .selectFrom('esdevenimentsAstronomics')
          .selectAll()
          .where('codi', '=', codi)
          .forUpdate()
          .executeTakeFirst();
        if (!f) return undefined;
        const actual = map(f);
        const dades = DadesBase.strip().parse(actual);
        const nou = DadesAdminSchema.parse({ ...dades, ...canvis });
        if (
          canvis.textos &&
          actual.textos.es &&
          actual.textos.en &&
          (!nou.textos.es || !nou.textos.en)
        ) {
          throw new ApiError(400, 'validation_error', 'Cal conservar els textos en ca, es i en');
        }
        await validateRefs(trx, nou);
        const updated = await trx
          .updateTable('esdevenimentsAstronomics')
          .set(dbValues(nou))
          .where('codi', '=', codi)
          .returningAll()
          .executeTakeFirstOrThrow();
        return map(updated);
      });
    },
  };
}
