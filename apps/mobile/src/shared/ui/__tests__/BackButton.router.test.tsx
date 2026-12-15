import { fireEvent } from '@testing-library/react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import i18n from '@/core/i18n';
import { originBack, parseOrigin } from '@/core/navigation/origin';

import { BackButton } from '../BackButton';

/**
 * Amb el router de debò: `canGoBack()` és cert dins de les pestanyes encara que la pila de la
 * pestanya no tingui res a sota, perquè sempre es pot tornar a la primera pestanya.
 */
function Point() {
  const { des } = useLocalSearchParams<{ des?: string }>();
  return <BackButton {...originBack(parseOrigin(des) ?? 'explora', i18n.t)} />;
}

const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': () => (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(explora)" />
      <Tabs.Screen name="mapa" />
      <Tabs.Screen name="calendari" />
    </Tabs>
  ),
  '(tabs)/(explora)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/(explora)/index': () => <Text>Pantalla Explora</Text>,
  '(tabs)/mapa/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/mapa/index': () => <Text>Pantalla Mapa</Text>,
  '(tabs)/calendari/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/calendari/index': () => <Text>Pantalla Calendari</Text>,
  '(tabs)/calendari/[id]': () => <BackButton to="Calendari" fallback="/calendari" />,
  'punt/[id]': Point,
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

it('dins d’una pestanya, sense res a sota a la pila, va al `fallback` i no a Explora', async () => {
  await renderRouter(routes, { initialUrl: '/calendari/ev1' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Enrere, Calendari' }));
  expect(await screen.findByText('Pantalla Calendari')).toBeOnTheScreen();
  expect(screen).toHavePathname('/calendari');
});

it('una fitxa oberta per enllaç des del Mapa torna al Mapa', async () => {
  await renderRouter(routes, { initialUrl: '/punt/montsec?des=mapa' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Enrere, Mapa' }));
  expect(await screen.findByText('Pantalla Mapa')).toBeOnTheScreen();
  expect(screen).toHavePathname('/mapa');
});
