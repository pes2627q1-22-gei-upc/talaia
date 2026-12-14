import type { FactorsIndex } from '@talaia/shared';

/**
 * Les files d'un objectiu que no és el cel estrellat (ADR-0041) porten `condicio` i `qualitat` a
 * més de les peces de la v2: les respostes en donen només les de `FactorsIndex`. La posta, la
 * sortida i l'eclipsi no porten `sol`: hi va la condició, perquè l'app amagui les hores en què no hi
 * ha res a veure com amaga les de dia (`sol` 0).
 */
export function factorsComuns(factors: unknown): FactorsIndex {
  const f = factors as Partial<FactorsIndex> & { condicio?: number };
  return {
    nuvols: f.nuvols ?? 0,
    sol: f.sol ?? f.condicio ?? 0,
    // La posta, la sortida i l'eclipsi no fan servir la foscor ni la Lluna: no hi surten.
    foscor: f.foscor as number,
    lluna: f.lluna as number,
    ...(f.humitat === undefined ? {} : { humitat: f.humitat }),
  };
}
