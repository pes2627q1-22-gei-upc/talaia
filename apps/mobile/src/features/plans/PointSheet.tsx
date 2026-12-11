import { Image } from 'expo-image';
import { FlatList, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';
import { TextField } from '@/shared/ui/TextField';

import type { PointSheetProps } from './usePlanFormFields';

/** Alçada màxima de la llista: el full no tapa mai tota la pantalla, ni amb el teclat obert. */
const LIST_MAX_HEIGHT = 320;
const SKELETON_ROWS = 4;
const savedIcon = require('@/assets/images/profile/saved.svg');

/** «Tria el punt» (TG-161): els punts publicats del mapa, amb una cerca per nom o municipi. */
export function PointSheet({
  visible,
  title,
  closeLabel,
  onClose,
  search,
  status,
  errorMessage,
  retryLabel,
  retry,
  emptyMessage,
  options,
  searchPlaceholder = false,
}: PointSheetProps & { searchPlaceholder?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={title} closeLabel={closeLabel} swipeToClose>
      <TextField
        label={search.label}
        hideLabel={searchPlaceholder}
        placeholder={searchPlaceholder ? search.label : undefined}
        value={search.value}
        onChangeText={search.onChange}
        autoCorrect={false}
        returnKeyType="search"
        testID="point-search"
      />
      {status === 'loading' ? (
        <View testID="points-loading" style={styles.content}>
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton key={index} height={sizes.button} radius="field" />
          ))}
        </View>
      ) : status === 'error' ? (
        <StateMessage title={errorMessage} action={{ label: retryLabel, onPress: retry }} />
      ) : (
        <FlatList
          testID="point-results"
          data={options}
          keyExtractor={(option) => option.id}
          style={styles.list}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          ListEmptyComponent={
            <AppText variant="small" color="boira" style={styles.empty}>
              {emptyMessage}
            </AppText>
          }
          renderItem={({ item: option }) => (
            <PressableScale
              onPress={option.onPress}
              haptic="selection"
              accessibilityRole="radio"
              accessibilityState={{ selected: option.selected }}
              accessibilityLabel={`${option.label}, ${option.hint}`}
              style={[styles.row, option.selected && styles.selected]}
            >
              <View style={styles.rowHeader}>
                <View style={styles.label}>
                  <AppText variant="body" numberOfLines={1}>
                    {option.label}
                  </AppText>
                  {option.hint ? (
                    option.personal ? (
                      <View style={styles.tag}>
                        <AppText variant="small" color="boira" numberOfLines={1}>
                          {option.hint}
                        </AppText>
                      </View>
                    ) : (
                      <AppText variant="small" color="boira" numberOfLines={1}>
                        {option.hint}
                      </AppText>
                    )
                  ) : null}
                </View>
                {option.personal ? (
                  <Image
                    source={savedIcon}
                    tintColor={colors.boira}
                    style={styles.icon}
                    accessible={false}
                  />
                ) : null}
              </View>
            </PressableScale>
          )}
        />
      )}
    </Sheet>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  list: { height: LIST_MAX_HEIGHT, maxHeight: '100%', flexShrink: 1, marginTop: spacing.ms },
  content: { gap: spacing.sm },
  row: {
    minHeight: sizes.button,
    justifyContent: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.card,
  },
  selected: { borderColor: colors.far },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1, gap: spacing.xxs },
  tag: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
    backgroundColor: colors.vel,
  },
  icon: { width: sizes.icon, height: sizes.icon },
  empty: { textAlign: 'center' },
}));
