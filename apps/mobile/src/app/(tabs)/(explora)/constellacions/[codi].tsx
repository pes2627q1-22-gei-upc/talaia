import { useLocalSearchParams } from 'expo-router';

import { ConstellationDetailScreen } from '@/features/constellation/ConstellationDetailScreen';

/** Fitxa d'una constel·lació (TG-211), a la pila d'Explora com la llista (TG-210). */
export default function ConstellationRoute() {
  const { codi } = useLocalSearchParams<{ codi: string }>();
  return <ConstellationDetailScreen code={codi} />;
}
