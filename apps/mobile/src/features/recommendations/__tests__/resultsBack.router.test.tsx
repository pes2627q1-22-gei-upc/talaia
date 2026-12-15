import { fireEvent } from '@testing-library/react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import i18n from '@/core/i18n';
import { BackButton } from '@/shared/ui/BackButton';

import { type RecommendationParams, resultsBack } from '../recommendationsModel';

/** Els resultats amb l'enrere de debò (el de `MapScreen`), dins la pila d'Explora. */
function Results() {
  const params = useLocalSearchParams<RecommendationParams>();
  return <BackButton {...resultsBack(params, i18n.t)} />;
}

const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/_layout': () => (
    <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(explora)" />
      <Tabs.Screen name="mapa" />
    </Tabs>
  ),
  '(tabs)/(explora)/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/(explora)/index': () => <Text>Pantalla Explora</Text>,
  '(tabs)/(explora)/constellacions/[codi]': () => <Text>Fitxa de la constel·lació</Text>,
  '(tabs)/(explora)/recomanacions': Results,
  '(tabs)/mapa/_layout': () => <Stack screenOptions={{ headerShown: false }} />,
  '(tabs)/mapa/index': () => <Text>Pantalla Mapa</Text>,
};

// Els paràmetres que posa «On veure-la» (TG-213), a més de la cerca.
const ORIO = {
  objectiu: 'constellacions',
  lat: '41.387',
  lon: '2.169',
  data: '2026-12-12',
  desDe: '22',
  finsA: '6',
  tempsMaxim: '150',
  constellacio: 'Ori',
  constellationName: 'Orió',
};

beforeAll(async () => {
  await i18n.changeLanguage('ca');
});

it('des de la fitxa d’Orió, els resultats diuen «Enrere, Orió» i hi tornen', async () => {
  await renderRouter(routes, { initialUrl: '/constellacions/Ori' });
  await act(async () => router.push({ pathname: '/recomanacions', params: ORIO }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Enrere, Orió' }));
  expect(await screen.findByText('Fitxa de la constel·lació')).toBeOnTheScreen();
  expect(screen).toHavePathname('/constellacions/Ori');
});

it('oberts per enllaç, sense res a sota, van a la fitxa de la constel·lació i no a Explora', async () => {
  await renderRouter(routes, {
    initialUrl: `/recomanacions?${new URLSearchParams(ORIO).toString()}`,
  });
  await fireEvent.press(await screen.findByRole('button', { name: 'Enrere, Orió' }));
  expect(await screen.findByText('Fitxa de la constel·lació')).toBeOnTheScreen();
  expect(screen).toHavePathname('/constellacions/Ori');
});
