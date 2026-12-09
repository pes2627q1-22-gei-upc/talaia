import { useLocalSearchParams } from 'expo-router';

import { parseOrigin } from '@/core/navigation/origin';
import { PointDetailScreen } from '@/features/point/PointDetailScreen';

export default function PointRoute() {
  const { id, des, esdevenimentId, data } = useLocalSearchParams<{
    id: string;
    des?: string;
    /** El fenomen i la nit que es miraven (TG-315): la fitxa calcula amb aquella nit. */
    esdevenimentId?: string;
    data?: string;
  }>();
  return (
    <PointDetailScreen
      pointId={id}
      origin={parseOrigin(des)}
      eventId={esdevenimentId}
      night={data}
    />
  );
}
