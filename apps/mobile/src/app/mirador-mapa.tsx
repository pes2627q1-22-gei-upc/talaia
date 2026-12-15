import { View } from 'react-native';
import { StackTabBar } from '@/core/navigation/StackTabBar';
import { MapScreen } from '@/features/map/MapScreen';

export default function ViewpointMap() {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <MapScreen />
      </View>
      <StackTabBar fallback="mapa" />
    </View>
  );
}
