/**
 * Genera `src/centresConstellacions.ts`: el centre, la declinació mínima i màxima i l'àrea de les
 * 88 constel·lacions, a partir dels límits de la IAU d'Astronomy Engine (TG-209).
 *
 *   npx tsx packages/index/scripts/genera-centres-constellacions.ts
 *
 * El resultat és determinista: només cal tornar-lo a executar si canvia el nombre de mostres o la
 * versió d'Astronomy Engine. `centresConstellacions.test.ts` comprova que el fitxer desat coincideix
 * amb un càlcul de menys resolució.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { centresConstellacions } from '../src/constellacions';

const MOSTRES = 200_000;

const centres = centresConstellacions(MOSTRES);
const files = centres.map(
  (c) =>
    `  { codi: '${c.codi}', nomLlati: '${c.nomLlati}', ra: ${c.ra}, dec: ${c.dec}, decMin: ${c.decMin}, decMax: ${c.decMax}, area: ${c.area} },`,
);
const sortida = `// Fitxer generat per scripts/genera-centres-constellacions.ts (${MOSTRES} mostres): no l'editis a mà.
// Centres J2000 de les 88 constel·lacions segons els límits de la IAU (Astronomy Engine). TG-209.
import type { CentreConstellacio } from './constellacions';

/* prettier-ignore */
export const CENTRES_CONSTELLACIONS: readonly CentreConstellacio[] = [
${files.join('\n')}
];
`;
const desti = join(__dirname, '..', 'src', 'centresConstellacions.ts');
writeFileSync(desti, sortida);
console.log(`${centres.length} constel·lacions → ${desti}`);
