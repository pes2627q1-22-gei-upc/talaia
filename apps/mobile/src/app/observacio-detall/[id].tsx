import { useLocalSearchParams } from 'expo-router';

import { ObservationDetailScreen } from '@/features/observations/ObservationDetailScreen';

export default function ObservationDetailRoute() {
  const { id, des } = useLocalSearchParams<{ id: string; des?: string }>();
  return (
    <ObservationDetailScreen id={typeof id === 'string' ? id : ''} fromSummary={des === 'resum'} />
  );
}
