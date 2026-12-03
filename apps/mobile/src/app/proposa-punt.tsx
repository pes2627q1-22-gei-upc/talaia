import { useLocalSearchParams } from 'expo-router';

import { ProposePointScreen } from '@/features/proposals/ProposePointScreen';

export default function ProposePointRoute() {
  const { lat, lon } = useLocalSearchParams<{ lat?: string; lon?: string }>();
  return <ProposePointScreen lat={lat} lon={lon} />;
}
