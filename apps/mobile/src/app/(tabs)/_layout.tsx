import { Redirect, useRouter } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TabBar } from '@/core/navigation/TabBar';
import { AccountBlockedScreen } from '@/features/auth/AccountBlockedScreen';
import { RestoreErrorScreen } from '@/features/auth/RestoreErrorScreen';
import { useSessionGate } from '@/features/auth/useSessionGate';
import { useOpenNotifiedPoint } from '@/features/notifications/useOpenNotifiedPoint';
import { showTour } from '@/features/onboarding/onboardingModel';
import {
  useOnboardingActions,
  useOnboardingQuery,
} from '@/features/onboarding/onboardingRepository';
import { TabsTour } from '@/features/onboarding/TabsTour';

export default function TabsLayout() {
  const { t } = useTranslation();
  const router = useRouter();
  const gate = useSessionGate();
  const onboarding = useOnboardingQuery(gate === 'signedIn');
  // En tocar una notificació d'una alerta, la fitxa del punt: només amb sessió (TG-154), i després
  // del primer cop, perquè la redirecció a `/primer-cop` no la tapi.
  useOpenNotifiedPoint(gate === 'signedIn', onboarding.data?.firstRun === true);
  const { dismissTour } = useOnboardingActions();
  const [barHeight, setBarHeight] = useState(0);
  const tour = onboarding.data ? showTour(onboarding.data) : false;

  // Barra pròpia (`TabBar`, ADR-0037): la nativa d'iOS 26 no es pot posar en vermell en mode nit.
  // Mentre hi ha la capa de les pestanyes (04B), va ressaltada.
  const renderTabBar = useCallback(
    (props: Parameters<typeof TabBar>[0]) => (
      <TabBar {...props} highlighted={tour} onHeight={setBarHeight} />
    ),
    [tour],
  );

  // Amb la capa (04B), el lector de pantalla no arriba al contingut de sota, però sí a les
  // pestanyes ressaltades: per això s'amaga cada pantalla i no tot `Tabs`.
  const screenLayout = useCallback(
    ({ children }: { children: ReactNode }) => (
      <View
        testID="tab-scene"
        style={styles.root}
        importantForAccessibility={tour ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={tour}
      >
        {children}
      </View>
    ),
    [tour],
  );

  // Sense sessió no s'entra a l'app: la benvinguda és la porta (HU35). Mentre es restaura, res.
  if (gate === 'restoring') return null;
  if (gate === 'restoreFailed') return <RestoreErrorScreen />;
  if (gate === 'blocked') return <AccountBlockedScreen />;
  if (gate === 'signedOut') return <Redirect href="/benvinguda" />;
  // El primer cop (HU49) va abans de les pestanyes: si no, Explora demanaria la ubicació per sota.
  if (!onboarding.data) return null;
  if (!onboarding.data.firstRun) return <Redirect href="/primer-cop" />;

  return (
    <View style={styles.root}>
      <Tabs
        tabBar={renderTabBar}
        screenLayout={screenLayout}
        screenOptions={{ headerShown: false }}
        // Tocar una pestanya tanca la capa de les pestanyes (04B) i hi va.
        screenListeners={{ tabPress: () => void (tour && dismissTour()) }}
      >
        <Tabs.Screen name="(explora)" options={{ title: t('tabs.explore') }} />
        {/* Tot el catàleg al mapa (TG-278); les alertes són una fila del Perfil. */}
        <Tabs.Screen name="mapa" options={{ title: t('tabs.map') }} />
        <Tabs.Screen name="calendari" options={{ title: t('tabs.calendar') }} />
        <Tabs.Screen name="perfil" options={{ title: t('tabs.profile') }} />
      </Tabs>
      {tour && (
        <TabsTour
          bottom={barHeight}
          onStart={() => {
            void dismissTour();
            router.navigate('/');
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
