import cron from 'node-cron';

import { TOLERANCIA_RETARD_MS, opcionsCron } from '../cron';

/** La mateixa expressió que el recàlcul de `main.ts` (que no es pot importar: arrenca el worker). */
const PLANIFICACIO = '5 * * * *';

/**
 * Amb el node-cron de debò i el rellotge fals: el `setTimeout` es dispara a l'hora prevista pel
 * temporitzador, però l'hora del sistema ja va 2 s per davant, com quan el rellotge de la VM
 * s'ajusta mentre s'espera l'execució.
 */
async function executaAmbRetard(opcions: Parameters<typeof cron.schedule>[2]) {
  jest.setSystemTime(new Date('2026-12-12T10:00:00Z'));
  const tasca = jest.fn();
  // Una funció del test i no el `jest.fn()` sol: node-cron fa `instanceof Function`, i el mock és
  // d'un altre context de Jest.
  const programada = cron.schedule(PLANIFICACIO, () => tasca(), opcions);

  jest.setSystemTime(new Date('2026-12-12T10:00:02Z'));
  await jest.advanceTimersByTimeAsync(5 * 60_000);

  await programada.destroy();
  return tasca;
}

describe('opcionsCron', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('sense marge, node-cron perd l’execució que arriba 2 s tard', async () => {
    const tasca = await executaAmbRetard({ name: 'sense-marge', timezone: 'UTC' });

    expect(tasca).not.toHaveBeenCalled();
  });

  it('amb el marge del worker, l’execució es fa igualment', async () => {
    const tasca = await executaAmbRetard(opcionsCron('amb-marge'));

    expect(tasca).toHaveBeenCalledTimes(1);
  });

  it('el marge és en UTC i més curt que l’hora entre dues execucions del recàlcul', () => {
    expect(opcionsCron('recalcul-index')).toEqual({
      name: 'recalcul-index',
      timezone: 'UTC',
      missedExecutionTolerance: TOLERANCIA_RETARD_MS,
    });
    expect(TOLERANCIA_RETARD_MS).toBeGreaterThan(1000);
    expect(TOLERANCIA_RETARD_MS).toBeLessThan(60 * 60_000);
  });
});
