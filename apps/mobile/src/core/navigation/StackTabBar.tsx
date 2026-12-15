import { type Href, router, useNavigation, useRootNavigationState } from 'expo-router';
import {
  CommonActions,
  type NavigationState,
  type PartialState,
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
    const stack = navigation.getState();
    const at = stack?.routes.findLastIndex((route) => route.name === '(tabs)') ?? -1;
    const tabsState = stack?.routes[at]?.state as NavigationState | undefined;
    const index = tabsState?.routes.findIndex((route) => route.name === tab.name) ?? -1;
    // Sense pestanyes a sota (un enllaç), les crea.
    if (!stack || !tabsState || index < 0) return router.dismissTo(tab.href);
    // Una sola acció: tanca la pila fins a les pestanyes i en canvia, amb el que hi havia dins de la
    // pestanya. Si la pantalla té canvis sense desar, `usePreventRemove` l'atura sencera i el
    // `repeat` de la confirmació la torna a fer, sense deixar la pestanya canviada a sota.
    navigation.dispatch(
      CommonActions.reset({
        ...stack,
        index: at,
        routes: stack.routes.slice(0, at + 1).map((route, i) =>
          // Sense `history`: el router de les pestanyes el refà a partir de l'índex.
          i === at ? { ...route, state: { ...tabsState, index, history: undefined } } : route,
        ),
      }),
    );
  };
  return (
    <TabBarView items={items} active={active} onSelect={onSelect} bottomInset={insets.bottom} />
  );
}
