import type { Pla } from '@talaia/shared';

import { minutesUntilDeparture, tonightPlan } from '../tonightPlanModel';

const plan = (start: string, end: string | null = null) =>
  ({
    id: start,
    dataHoraInici: start,
    dataHoraFi: end,
  }) as Pla;

describe('plans d’aquesta nit', () => {
  const now = new Date('2026-12-09T20:00:00Z');
  it('tria un pla de la nit i no un de demà', () => {
    const tonight = plan('2026-12-09T22:00:00Z');
    expect(tonightPlan([plan('2026-12-10T22:00:00Z'), tonight], now)).toBe(tonight);
    expect(tonightPlan([], now)).toBeUndefined();
  });
  it('exclou un pla acabat i manté el que encara dura', () => {
    expect(
      tonightPlan([plan('2026-12-09T18:00:00Z', '2026-12-09T19:00:00Z')], now),
    ).toBeUndefined();
    expect(tonightPlan([plan('2026-12-09T18:00:00Z', '2026-12-09T21:00:00Z')], now)).toBeDefined();
  });
  it('arrodoneix el compte enrere i no mostra temps negatiu', () => {
    expect(minutesUntilDeparture(plan('2026-12-09T20:01:01Z'), now)).toBe(2);
    expect(minutesUntilDeparture(plan('2026-12-09T19:00:00Z'), now)).toBe(0);
  });
});
