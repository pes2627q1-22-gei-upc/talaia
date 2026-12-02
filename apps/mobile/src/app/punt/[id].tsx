import { useLocalSearchParams } from 'expo-router';

import { PointDetailScreen } from '@/features/point/PointDetailScreen';

export default function PointRoute() {
  const { id, senseIndexData } = useLocalSearchParams<{ id: string; senseIndexData?: string }>();
  return <PointDetailScreen pointId={id} unavailableDate={senseIndexData} />;
}
