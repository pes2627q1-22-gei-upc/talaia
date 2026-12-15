import { useLocalSearchParams } from 'expo-router';

import { parseOrigin } from '@/core/navigation/origin';
import { PlanScreen } from '@/features/plans/PlanScreen';

export default function PlanRoute() {
  const { id, des } = useLocalSearchParams<{ id: string; des?: string }>();
  return <PlanScreen planId={id ?? ''} origin={parseOrigin(des)} />;
}
