/**
 * Les pluges d'estels i els eclipsis del calendari que necessita l'índex per fenomen (ADR-0041):
 * sense una pluja activa amb radiant, la pluja d'estels dona 0; sense un eclipsi en curs, l'eclipsi
 * dona 0. Només els esdeveniments publicats i rellevants per a Catalunya, com `/esdeveniments`.
 */
import type { DB } from '@talaia/db';
import type { EclipsiActiu, PlujaActiva } from '@talaia/index';
import type { Kysely } from 'kysely';

export type EsdevenimentsIndex = { pluges: PlujaActiva[]; eclipsis: EclipsiActiu[] };

export type CalendariIndex = {
  /** Els que se solapen amb `[desDe, finsA]`. */
  esdevenimentsActius(desDe: Date, finsA: Date): Promise<EsdevenimentsIndex>;
};

type FilaCalendari = {
  tipus: string;
  inici: Date | string;
  fi: Date | string;
  maxim: Date | string | null;
  zhr: unknown;
  radiantMaxim: unknown;
};

const iso = (valor: Date | string) => new Date(valor).toISOString();

/**
 * Un número d'un camp jsonb. El `CamelCasePlugin` de `createDb` també passa a camelCase les claus
 * dels objectes niats (`ascensio_recta_graus` arriba com a `ascensioRectaGraus`): s'accepten totes
 * dues formes.
 */
const numero = (objecte: unknown, clau: string): number | null => {
  if (typeof objecte !== 'object' || objecte === null) return null;
  const camps = objecte as Record<string, unknown>;
  const camel = clau.replace(/_([a-z])/g, (_, lletra: string) => lletra.toUpperCase());
  const brut = camps[camel] ?? camps[clau];
  if (brut === null || brut === undefined || brut === '') return null;
  const valor = Number(brut);
  return Number.isFinite(valor) ? valor : null;
};

/**
 * Converteix les files del calendari. Una pluja sense màxim, sense ZHR o sense radiant no es pot
 * puntuar (ADR-0041) i es deixa fora, com si no hi fos.
 */
export function aEsdevenimentsIndex(files: FilaCalendari[]): EsdevenimentsIndex {
  const pluges: PlujaActiva[] = [];
  const eclipsis: EclipsiActiu[] = [];
  for (const f of files) {
    if (f.tipus === 'pluja_estels') {
      const zhr = numero(f.zhr, 'valor');
      const ra = numero(f.radiantMaxim, 'ascensio_recta_graus');
      const dec = numero(f.radiantMaxim, 'declinacio_graus');
      if (f.maxim === null || zhr === null || ra === null || dec === null) continue;
      pluges.push({
        inici: iso(f.inici),
        fi: iso(f.fi),
        maxim: iso(f.maxim),
        zhr,
        radiant: { ra, dec },
      });
    } else if (f.tipus === 'eclipsi_solar' || f.tipus === 'eclipsi_llunar') {
      eclipsis.push({
        tipus: f.tipus === 'eclipsi_solar' ? 'solar' : 'lunar',
        inici: iso(f.inici),
        fi: iso(f.fi),
      });
    }
  }
  return { pluges, eclipsis };
}

export function createKyselyCalendariIndex(db: Kysely<DB>): CalendariIndex {
  return {
    async esdevenimentsActius(desDe, finsA) {
      const files = await db
        .selectFrom('esdevenimentsAstronomics as e')
        .innerJoin('fenomensAstronomics as f', 'f.codi', 'e.fenomenCodi')
        .select(['f.tipusCodi as tipus', 'e.inici', 'e.fi', 'e.maxim', 'e.zhr', 'e.radiantMaxim'])
        .where('f.tipusCodi', 'in', ['pluja_estels', 'eclipsi_solar', 'eclipsi_llunar'])
        .where('e.publicat', '=', true)
        .where('e.rellevantCatalunya', '=', true)
        .where('e.inici', '<=', finsA)
        .where('e.fi', '>=', desDe)
        .orderBy('e.inici')
        .execute();
      return aEsdevenimentsIndex(files);
    },
  };
}
