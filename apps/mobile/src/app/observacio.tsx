import { useLocalSearchParams } from 'expo-router';

import { ObservationScreen } from '@/features/observations/ObservationScreen';

export default function ObservationRoute() {
  const { puntId, nom, dataHora, esdevenimentId, nomFenomen } = useLocalSearchParams<{
    puntId: string;
    nom: string;
    dataHora?: string;
    esdevenimentId?: string;
    nomFenomen?: string;
  }>();
  return (
    <ObservationScreen
      puntId={puntId ?? ''}
      nom={nom ?? ''}
      dataHora={dataHora}
      esdevenimentId={esdevenimentId}
      nomFenomen={nomFenomen}
    />
  );
}
