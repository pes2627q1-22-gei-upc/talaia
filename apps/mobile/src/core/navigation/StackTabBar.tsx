import { type Href, router, useRootNavigationState } from 'expo-router';
import type { NavigationState, PartialState } from 'expo-router/react-navigation';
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

/** La pestanya que hi ha a sota de la pila, si n'hi ha. L'estat arrel porta un `__root` al damunt. */
function tabBelow(state: State): string | undefined {
  for (const route of state?.routes ?? []) {
    const nested = route.state as State;
    if (route.name === '(tabs)')
      return nested?.routes[nested.index ?? nested.routes.length - 1]?.name;
    const found = tabBelow(nested);
    if (found) return found;
  }
  return undefined;
}

/**
 * La barra de pestanyes a les pantalles de consulta de la pila arrel (la fitxa del punt, Els meus
 * plans, Alertes…), que queden per sobre de les pestanyes (ADR-0043). Marca la pestanya d'on
 * s'ha vingut, que és la que hi ha a sota; si no n'hi ha (s'hi ha arribat per un enllaç), `fallback`.
 * Tocar-ne una tanca la pila fins a les pestanyes i hi va, sense apilar-ne unes altres.
 */
export function StackTabBar({ fallback }: { fallback: TabName }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const below = tabBelow(useRootNavigationState());
  const active = TABS.find((tab) => tab.name === below)?.name ?? fallback;
  const items: TabItem[] = TABS.map((tab) => ({
    key: tab.name,
    name: tab.name,
    label: t(tab.title),
  }));
  const onSelect = (item: TabItem) => {
    const tab = TABS.find(({ name }) => name === item.key);
    if (tab) router.dismissTo(tab.href);
  };
  return (
    <TabBarView items={items} active={active} onSelect={onSelect} bottomInset={insets.bottom} />
  );
}
