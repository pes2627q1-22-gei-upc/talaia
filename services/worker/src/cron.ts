/**
 * Marge perquè una execució del worker que arriba tard no es perdi.
 *
 * node-cron 4 programa cada execució amb un `setTimeout` fins a l'hora en punt i, quan es dispara,
 * compara l'hora del sistema amb la prevista: si fa més d'1 s que havia de començar (el valor per
 * defecte), no l'executa i espera la següent. A la VM passava gairebé cada dia: l'índex es quedava
 * 2 o 3 h sense recalcular i no en quedava cap fila a `execucions_worker` (RNF08, docs/rnf.md).
 *
 * Amb 5 min, una execució que arriba uns segons tard es fa igualment, i n'hi ha prou de marge
 * respecte de l'hora que separa dues execucions del recàlcul.
 */
export const TOLERANCIA_RETARD_MS = 5 * 60_000;

/** Les opcions de node-cron que fan servir totes les tasques del worker: en UTC i amb el marge. */
export function opcionsCron(name: string) {
  return { name, timezone: 'UTC', missedExecutionTolerance: TOLERANCIA_RETARD_MS };
}
