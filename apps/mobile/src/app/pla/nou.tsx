import { useLocalSearchParams } from 'expo-router';

import { NewPlanScreen } from '@/features/plans/NewPlanScreen';

export default function NewPlanRoute() {
  const { puntId, esdevenimentId, data, inici, fi } = useLocalSearchParams<{
    puntId: string;
    esdevenimentId?: string;
    data?: string;
    inici?: string;
    fi?: string;
  }>();
  return (
    <NewPlanScreen
      puntId={puntId ?? ''}
      esdevenimentId={esdevenimentId}
      data={data}
      inici={inici}
      fi={fi}
    />
  );
}
