import { useLocalSearchParams } from 'expo-router';

import { parseOrigin } from '@/core/navigation/origin';
import { PointDetailScreen } from '@/features/point/PointDetailScreen';

export default function PointRoute() {
  const { id, des, esdevenimentId, data, objectiu } = useLocalSearchParams<{
    id: string;
    des?: string;
    /** El fenomen i la nit que es miraven (TG-315): la fitxa calcula amb aquella nit. */
    esdevenimentId?: string;
    data?: string;
    /** El fenomen de la cerca o del mapa: la fitxa n'ensenya l'índex (TG-341). */
    objectiu?: string;
  }>();
  return (
    <PointDetailScreen
      pointId={id}
      origin={parseOrigin(des)}
      eventId={esdevenimentId}
      night={data}
      goal={objectiu}
    />
  );
}
