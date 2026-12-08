import { act, fireEvent } from '@testing-library/react-native';
import { router, Stack, usePreventRemove, useRootNavigationState } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { renderRouter, screen } from 'expo-router/testing-library';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';

import { StackTabBar } from '@/core/navigation/StackTabBar';

jest.unmock('@/core/navigation/StackTabBar');

/** La pila arrel tal com es veu des del Calendari (sota el `__root` d'Expo Router). */
const seenRootStack = jest.fn();
function Calendar() {
  seenRootStack(useRootNavigationState()?.routes[0]?.state);
  return <Text>Pantalla Calendari</Text>;
}

/** Com Dades del compte amb el nom canviat i sense desar: atura la sortida i demana confirmació. */
function Unsaved() {
  const [repeat, setRepeat] = useState<(() => void) | null>(null);
  usePreventRemove(true, ({ repeat: retry }) => setRepeat(() => retry));
  return (
    <>
      <Text>Canvis sense desar</Text>
      {repeat ? (
        <Pressable accessibilityRole="button" onPress={repeat}>
          <Text>Descarta els canvis</Text>
        </Pressable>
      ) : null}
      <StackTabBar fallback="perfil" />
    </>
  );
}

/** Com l'app: la pila arrel amb les pestanyes a sota i la fitxa del punt a sobre. */
const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  // Sense la barra de les pestanyes: a la prova només hi ha d'haver la de la pila.
  '(tabs)/_layout': () => (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(explora)" />
      <Tabs.Screen name="mapa" />
      <Tabs.Screen name="calendari" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  ),
  '(tabs)/(explora)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/(explora)/index': () => <Text>Pantalla Explora</Text>,
  '(tabs)/mapa/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/mapa/index': () => <Text>Pantalla Mapa</Text>,
  '(tabs)/calendari/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/calendari/index': Calendar,
  '(tabs)/calendari/[id]': () => <Text>Fitxa del fenomen</Text>,
  '(tabs)/perfil': () => <Text>Pantalla Perfil</Text>,
  'el-meu-perfil': Unsaved,
  'punt/[id]': () => (
    <>
      <Text>Fitxa del punt</Text>
      <StackTabBar fallback="(explora)" />
    </>
  ),
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 393, height: 852 },
      insets: { top: 59, left: 0, right: 0, bottom: 34 },
    }}
  >
    {children}
  </SafeAreaProvider>
);

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

it('marca la pestanya d’on s’ha obert la fitxa, i en tocar-ne una altra hi va sense apilar res', async () => {
  await renderRouter(routes, { initialUrl: '/mapa', wrapper });
  await act(async () => router.push('/punt/montsec'));
  expect(await screen.findByText('Fitxa del punt')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Mapa' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Explora' })).not.toBeSelected();

  await fireEvent.press(screen.getByRole('tab', { name: 'Calendari' }));

  expect(await screen.findByText('Pantalla Calendari')).toBeOnTheScreen();
  expect(screen).toHavePathname('/calendari');
  expect(screen.queryByText('Fitxa del punt')).toBeNull();
  // La fitxa s'ha tancat i no s'ha apilat cap altre `(tabs)`.
  const rootStack = seenRootStack.mock.lastCall?.[0] as { routes: { name: string }[] };
  expect(rootStack.routes.map((route) => route.name)).toEqual(['(tabs)']);
});

it('torna a la pestanya amb el que hi havia dins, com la barra de les pestanyes', async () => {
  await renderRouter(routes, { initialUrl: '/calendari', wrapper });
  await act(async () => router.push('/calendari/ev1'));
  expect(await screen.findByText('Fitxa del fenomen')).toBeOnTheScreen();
  await act(async () => router.navigate('/mapa'));
  await act(async () => router.push('/punt/montsec'));
  expect(await screen.findByText('Fitxa del punt')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Mapa' })).toBeSelected();

  await fireEvent.press(screen.getByRole('tab', { name: 'Calendari' }));

  expect(await screen.findByText('Fitxa del fenomen')).toBeOnTheScreen();
  expect(screen).toHavePathname('/calendari/ev1');
  expect(screen.queryByText('Fitxa del punt')).toBeNull();
});

it('si s’hi ha arribat sense pestanyes a sota (un enllaç), marca la de per defecte', async () => {
  await renderRouter(routes, { initialUrl: '/punt/montsec', wrapper });
  expect(await screen.findByText('Fitxa del punt')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Explora' })).toBeSelected();

  await fireEvent.press(screen.getByRole('tab', { name: 'Perfil' }));

  expect(await screen.findByText('Pantalla Perfil')).toBeOnTheScreen();
  expect(screen).toHavePathname('/perfil');
});

it('amb canvis sense desar, no canvia de pestanya fins que es confirma', async () => {
  await renderRouter(routes, { initialUrl: '/perfil', wrapper });
  await act(async () => router.push('/el-meu-perfil'));
  expect(await screen.findByText('Canvis sense desar')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('tab', { name: 'Mapa' }));

  // Aturada: continua a la pantalla, i la pestanya de sota no ha canviat.
  expect(await screen.findByText('Descarta els canvis')).toBeOnTheScreen();
  expect(screen).toHavePathname('/el-meu-perfil');
  expect(screen.getByRole('tab', { name: 'Perfil' })).toBeSelected();

  await fireEvent.press(screen.getByRole('button', { name: 'Descarta els canvis' }));

  expect(await screen.findByText('Pantalla Mapa')).toBeOnTheScreen();
  expect(screen).toHavePathname('/mapa');
});
