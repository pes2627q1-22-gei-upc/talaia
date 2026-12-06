import { useLocalSearchParams } from 'expo-router';

import { PointDetailScreen } from '@/features/point/PointDetailScreen';

export default function PointRoute() {
  const { id, senseIndexData, des } = useLocalSearchParams<{
    id: string;
    senseIndexData?: string;
    des?: string;
  }>();
  return (
    <PointDetailScreen pointId={id} unavailableDate={senseIndexData} fromMap={des === 'mapa'} />
  );
}
