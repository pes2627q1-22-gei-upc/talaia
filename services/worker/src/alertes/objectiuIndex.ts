import type { ObjectiuObservacio } from '@talaia/shared';
import { sql } from 'kysely';

/**
 * L'índex amb què s'avalua una alerta (`alertes as a`): el del seu objectiu per a la pluja d'estels i
 * la Via Làctia, com el rànquing de `/recomanacions` i el mapa (ADR-0041); la resta, el del cel
 * estrellat. Així «Ja es compleix?» de l'app i l'avís diuen el mateix.
 */
const objectiu = sql.ref('a.objectiu');
export const objectiuIndexAlerta = sql<ObjectiuObservacio>`case when ${objectiu} in ('pluja_estels', 'via_lactia') then ${objectiu} else 'cel_estrellat' end`;
