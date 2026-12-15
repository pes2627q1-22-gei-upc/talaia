import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useContext } from 'react';
import { type LayoutChangeEvent, useWindowDimensions, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing, typography } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';

/**
 * Amb la lletra més gran del sistema, les etiquetes es tallaven («Expl…»). La barra nativa d'iOS
 * tampoc no les fa créixer: creixen com a molt 1,2 vegades, i el lector de pantalla les llegeix.
 */
const LABEL_MAX_SCALE = 1.2;

/** SF Symbols a iOS i Material Symbols a Android (expo-symbols, que Expo Go porta). */
export const TAB_ICONS: Record<string, SymbolViewProps['name']> = {
  '(explora)': { ios: 'safari', android: 'explore' },
  mapa: { ios: 'map', android: 'map' },
  calendari: { ios: 'calendar', android: 'calendar_month' },
  perfil: { ios: 'person.crop.circle', android: 'account_circle' },
};

export type TabItem = { key: string; name: string; label: string };

/**
 * La barra, només el dibuix: no sap res del navegador. La fan servir les pestanyes (`TabBar`) i les
 * pantalles de la pila arrel (`StackTabBar`), perquè sigui la mateixa a tot arreu (ADR-0043).
 */
export function TabBarView({
  items,
  active,
  onSelect,
  bottomInset,
  onLayout,
  highlighted = false,
}: {
  items: TabItem[];
  /** El `key` de la pestanya marcada. */
  active: string | undefined;
  onSelect: (item: TabItem) => void;
  bottomInset: number;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Ressaltada amb una vora `far` mentre la capa del tutorial l'explica (04B). */
  highlighted?: boolean;
}) {
  const styles = useStyles();
  const { name, colors } = useTheme();
  // En mode nit, `far` i `boira` són gairebé el mateix vermell: la triada s'inverteix, com un xip.
  const selectedColor = name === 'vermell' ? ('nit' as const) : ('far' as const);
  const scale = Math.min(useWindowDimensions().fontScale, LABEL_MAX_SCALE);
  const labelSize = {
    fontSize: typography.caption.fontSize * scale,
    lineHeight: typography.caption.lineHeight * scale,
  };
  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(bottomInset, spacing.sm) }]}
      onLayout={onLayout}
    >
      <View style={[styles.capsule, highlighted && styles.highlighted]} accessibilityRole="tablist">
        {items.map((item) => {
          const selected = item.key === active;
          const color = selected ? selectedColor : ('boira' as const);
          const icon = TAB_ICONS[item.name];
          return (
            <PressableScale
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected }}
              onPress={() => onSelect(item)}
              style={[styles.item, selected && styles.itemSelected]}
            >
              {icon && (
                <SymbolView
                  name={icon}
                  tintColor={colors[color]}
                  size={sizes.icon + spacing.xxs}
                  style={styles.icon}
                />
              )}
              <AppText
                variant="caption"
                color={color}
                numberOfLines={1}
                allowFontScaling={false}
                style={labelSize}
              >
                {item.label}
              </AppText>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Barra de pestanyes pròpia (ADR-0037). Des d'iOS 26 la nativa té un vidre que pinta el sistema i
 * deixa les pestanyes no triades en blanc: en mode nit no pot ser tota vermella. Aquesta va amb el
 * tema. Queda sota les pantalles, i no per sobre: cap contingut no hi queda tapat.
 */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  highlighted,
  onHeight,
}: BottomTabBarProps & { highlighted?: boolean; onHeight?: (height: number) => void }) {
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);
  const items = state.routes.map((route) => ({
    key: route.key,
    name: route.name,
    label: descriptors[route.key]?.options.title ?? route.name,
  }));
  const active = state.routes[state.index]?.key;
  const onSelect = (item: TabItem) => {
    const event = emitter.emit({ type: 'tabPress', target: item.key, canPreventDefault: true });
    if (item.key !== active && !event.defaultPrevented) navigateToTab(item.key);
  };
  return (
    <TabBarView
      items={items}
      active={active}
      onSelect={onSelect}
      bottomInset={insets.bottom}
      highlighted={highlighted}
      onLayout={(event) => {
        onHeightChange?.(event.nativeEvent.layout.height);
        onHeight?.(event.nativeEvent.layout.height);
      }}
    />
  );
}

const useStyles = makeStyles(({ name, colors }) => ({
  bar: {
    backgroundColor: colors.nit,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  capsule: {
    flexDirection: 'row',
    padding: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    minHeight: sizes.touch + spacing.sm,
    borderRadius: radii.pill,
  },
  highlighted: { borderColor: colors.far, borderWidth: sizes.emphasisBorder },
  itemSelected: { backgroundColor: name === 'vermell' ? colors.far : colors.crep },
  icon: { width: sizes.icon + spacing.xxs, height: sizes.icon + spacing.xxs },
}));
