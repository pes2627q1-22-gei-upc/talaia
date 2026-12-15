import type { ObjectiuCel, PlanetaVisible } from '@talaia/shared';

import type { FilaEsdeveniment } from './esdevenimentsRepository';

const PLANETES: readonly PlanetaVisible[] = ['mercuri', 'venus', 'mart', 'jupiter', 'saturn'];

const graus = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : undefined;

/**
 * Què cal buscar al cel per veure l'esdeveniment (TG-247): la Lluna a les fases, a les superllunes
 * i als eclipsis de Lluna; el primer planeta del codi del fenomen a les conjuncions
 * (`conjuncio-lluna-jupiter` → Júpiter, `conjuncio-mart-jupiter` → Mart: la Lluna es troba sola i
 * l'altre planeta és al costat); el radiant a les pluges d'estels. Un eclipsi de Sol no té res a
 * buscar de nit, ni la lluna nova, que no es veu (és de dia al costat del Sol).
 */
export function objectiuCel(
  fila: Pick<FilaEsdeveniment, 'tipus' | 'fenomen' | 'radiantMaxim'>,
): ObjectiuCel | null {
  switch (fila.tipus) {
    case 'fase_llunar':
      return fila.fenomen === 'lluna-nova' ? null : { tipus: 'lluna' };
    case 'superlluna':
    case 'eclipsi_llunar':
      return { tipus: 'lluna' };
    case 'conjuncio': {
      const planeta = fila.fenomen
        .split('-')
        .find((part): part is PlanetaVisible => PLANETES.includes(part as PlanetaVisible));
      return planeta ? { tipus: 'planeta', planeta } : null;
    }
    case 'pluja_estels': {
      // CamelCasePlugin de Kysely també converteix les claus del JSONB.
      const radiant = fila.radiantMaxim as
        { ascensioRectaGraus?: unknown; declinacioGraus?: unknown } | null | undefined;
      const ascensioRecta = graus(radiant?.ascensioRectaGraus, 0, 360);
      const declinacio = graus(radiant?.declinacioGraus, -90, 90);
      return ascensioRecta !== undefined && declinacio !== undefined
        ? { tipus: 'radiant', ascensioRecta, declinacio }
        : null;
    }
    default:
      return null;
  }
}
