import { type Href, router, useNavigation, useRootNavigationState } from 'expo-router';
import {
  type NavigationState,
  type PartialState,
  StackActions,
  TabActions,
} from 'expo-router/react-navigation';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type TabItem, TabBarView } from './TabBar';

export type TabName = '(explora)' | 'mapa' | 'calendari' | 'perfil';

const TABS = [
  { name: '(explora)', title: 'tabs.explore', href: '/' },
  { name: 'mapa', title: 'tabs.map', href: '/mapa' },
  { name: 'calendari', title: 'tabs.calendar', href: '/calendari' },
  { name: 'perfil', title: 'tabs.profile', href: '/perfil' },
] as const satisfies readonly { name: TabName; title: string; href: Href }[];

type State = NavigationState | PartialState<NavigationState> | undefined;

/** Les pestanyes de sota de la pila, si n'hi ha. L'estat arrel porta un `__root` al damunt. */
function tabsBelow(state: State): State {
  for (const route of [...(state?.routes ?? [])].reverse()) {
    const nested = route.state as State;
    if (route.name === '(tabs)') return nested;
    const found = tabsBelow(nested);
    if (found) return found;
  }
  return undefined;
}

/**
 * La barra de pestanyes a les pantalles de consulta de la pila arrel (la fitxa del punt, Els meus
 * plans, Alertes…), que queden per sobre de les pestanyes (ADR-0043). Marca la pestanya d'on
 * s'ha vingut, que és la que hi ha a sota; si no n'hi ha (s'hi ha arribat per un enllaç), `fallback`.
 * Tocar-ne una tanca la pila fins a les pestanyes i hi va, sense apilar-ne unes altres i amb el que
 * hi havia dins de la pestanya, com la barra de les pestanyes.
 */
export function StackTabBar({ fallback }: { fallback: TabName }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const tabs = tabsBelow(useRootNavigationState());
  const below = tabs?.routes[tabs.index ?? tabs.routes.length - 1]?.name;
  const active = TABS.find((tab) => tab.name === below)?.name ?? fallback;
  const items: TabItem[] = TABS.map((tab) => ({
    key: tab.name,
    name: tab.name,
    label: t(tab.title),
  }));
  const onSelect = (item: TabItem) => {
    const tab = TABS.find(({ name }) => name === item.key);
    if (!tab) return;
    // Sense pestanyes a sota (un enllaç), les crea.
    if (!tabs?.key) return router.dismissTo(tab.href);
    navigation.dispatch(StackActions.popTo('(tabs)'));
    navigation.dispatch({ ...TabActions.jumpTo(tab.name), target: tabs.key });
  };
  return (
    <TabBarView items={items} active={active} onSelect={onSelect} bottomInset={insets.bottom} />
  );
}
