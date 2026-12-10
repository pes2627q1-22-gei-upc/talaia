import type { ObjectiuObservacio } from '@talaia/shared';
import { useLocalSearchParams } from 'expo-router';

import { NewAlertScreen } from '@/features/alerts/NewAlertScreen';

/** `objectiu` omple el primer buit de la frase (des de la fitxa d'un fenomen, TG-318). */
export default function NewAlertRoute() {
  const { objectiu } = useLocalSearchParams<{ objectiu?: ObjectiuObservacio }>();
  return <NewAlertScreen goal={objectiu} />;
}
