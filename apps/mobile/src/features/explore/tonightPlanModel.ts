import { nightWindow, upcomingNight } from '@talaia/shared';
import type { Pla } from '@talaia/shared';

/** La nit va de migdia a migdia, com a l'API de plans. */
export function tonightPlan(plans: Pla[], now: Date): Pla | undefined {
  const { from, to } = nightWindow(upcomingNight(now));
  return plans.find((plan) => {
    const start = Date.parse(plan.dataHoraInici);
    const end = plan.dataHoraFi ? Date.parse(plan.dataHoraFi) : to.getTime();
    return start >= from.getTime() && start < to.getTime() && end > now.getTime();
  });
}

export function minutesUntilDeparture(plan: Pla, now: Date): number {
  return Math.max(0, Math.ceil((Date.parse(plan.dataHoraInici) - now.getTime()) / 60_000));
}
