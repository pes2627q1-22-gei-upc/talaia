import { Stack } from 'expo-router';

import { stackOptions } from '@/core/navigation/transitions';

/**
 * Pila de la pestanya Mapa (TG-278): tot el catàleg i, a sobre, el rànquing «A prop meu» que s'obre
 * des del mapa. La capçalera de totes dues és de `MapScreen`.
 */
export default function MapLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="recomanacions" />
      <Stack.Screen name="comparacio" />
    </Stack>
  );
}
