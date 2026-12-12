import { useLocalSearchParams } from 'expo-router';

import {
  EditObservationScreen,
  ObservationScreen,
} from '@/features/observations/ObservationScreen';

export default function ObservationRoute() {
  const { id, puntId, nom, dataHora, esdevenimentId, nomFenomen } = useLocalSearchParams<{
    /** Modificar una observació desada (TG-204). */
    id?: string;
    puntId: string;
    nom: string;
    dataHora?: string;
    esdevenimentId?: string;
    nomFenomen?: string;
  }>();
  if (id) return <EditObservationScreen id={id} />;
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
