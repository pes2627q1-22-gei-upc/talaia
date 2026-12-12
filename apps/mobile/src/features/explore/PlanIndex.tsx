import type { Pla } from '@talaia/shared';

import { usePointDetailQuery } from '@/features/point/pointRepository';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';

/** La previsió és horària; no se substitueix per l'índex d'una altra hora. */
export function PlanIndex({
  plan,
  layout = 'stacked',
  size = 'sm',
}: {
  plan: Pla;
  layout?: 'stacked' | 'side';
  size?: 'sm' | 'md';
}) {
  const point = usePointDetailQuery(plan.punt.publicat ? plan.punt.id : '');
  const hour = Math.floor(Date.parse(plan.dataHoraInici) / 3_600_000);
  const index = [point.data?.indexActual, ...(point.data?.properesHores ?? [])].find(
    (value) => value && Math.floor(Date.parse(value.hora) / 3_600_000) === hour,
  );
  return <IndexIndicator index={index ?? null} size={size} withScale layout={layout} />;
}
