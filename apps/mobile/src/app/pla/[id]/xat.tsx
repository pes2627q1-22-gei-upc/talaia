import { useLocalSearchParams } from 'expo-router';

import { PlanChatScreen } from '@/features/plans/PlanChatScreen';

export default function PlanChatRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PlanChatScreen planId={id ?? ''} />;
}
