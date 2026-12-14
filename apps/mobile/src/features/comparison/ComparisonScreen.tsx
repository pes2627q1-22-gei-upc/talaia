import { nightWindow, upcomingNight } from '@talaia/shared';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, ScrollView, useWindowDimensions, View } from 'react-native';

import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { StateMessage } from '@/shared/ui/StateMessage';
import { TextField } from '@/shared/ui/TextField';

import { useComparisonViewModel } from './useComparisonViewModel';

const searchIcon = require('@/assets/images/explora/cerca.svg');

export function ComparisonScreen() {
  const { t } = useTranslation();
  const vm = useComparisonViewModel();
  const { des } = useLocalSearchParams<{ des?: string }>();
  const styles = useStyles();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const result = useMemo(() => {
    const data = vm.comparison.data;
    const firstHour = data?.hores[0];
    if (!data || !firstHour) return data;

    const { from, to } = nightWindow(upcomingNight(new Date(firstHour)));
    const positions = data.hores.flatMap((hour, position) => {
      const instant = new Date(hour);
      const isNight = instant >= from && instant < to;
      const hasNightIndex = data.punts.some(
        (point) => (point.index[position]?.factors.sol ?? 0) > 0,
      );
      return isNight && hasNightIndex ? [position] : [];
    });

    return {
      hores: positions.map((position) => data.hores[position]!),
      punts: data.punts.map((point) => ({
        ...point,
        index: positions.map((position) => point.index[position]!),
      })),
    };
  }, [vm.comparison.data]);
  const scale = Math.max(1, fontScale);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [pickedHour, setPickedHour] = useState<string>();
  const [showAllHours, setShowAllHours] = useState(false);
  const maxScore = Math.max(
    -1,
    ...(result?.punts.flatMap((point) => point.index.map((index) => index?.valor ?? -1)) ?? []),
  );
  const bestPosition =
    maxScore < 0
      ? -1
      : (result?.hores.findIndex((_, position) =>
          result.punts.some((point) => point.index[position]?.valor === maxScore),
        ) ?? -1);
  const bestHour = result?.hores[bestPosition];
  const bestIndex =
    result?.punts.find((point) => point.index[bestPosition]?.valor === maxScore)?.index[
      bestPosition
    ] ?? null;
  const bestNames =
    result?.punts
      .filter((point) => point.index[bestPosition]?.valor === maxScore)
      .map((point) => point.nom) ?? [];
  const repeatedBest = result?.hores.some(
    (_, position) =>
      position !== bestPosition &&
      result.punts.some((point) => point.index[position]?.valor === maxScore),
  );
  const pickedPosition = pickedHour ? (result?.hores.indexOf(pickedHour) ?? -1) : -1;
  const position = pickedPosition >= 0 ? pickedPosition : Math.max(0, bestPosition);
  const hourWidth = 80 * scale;
  const rowHeight = 48 * scale;

  return (
    <Screen
      title={t('comparison.title')}
      edges={['top', 'left', 'right']}
      back={
        vm.showingResults
          ? { onPress: vm.edit }
          : { to: t(des === 'llista' ? 'map.list' : 'tabs.map'), fallback: '/mapa' }
      }
    >
      {vm.showingResults ? (
        <>
          {result ? (
            <ScrollView contentContainerStyle={styles.results}>
              <AppText variant="small" color="boira">
                {t('comparison.tonight')}
              </AppText>
              {result.hores.length === 0 && (
                <AppText variant="body" color="boira">
                  {t('comparison.noNightHours')}
                </AppText>
              )}
              {bestHour && (
                <View style={styles.best}>
                  <AppText variant="small" color="boira">
                    {t('comparison.best')}
                  </AppText>
                  <View style={styles.bestRow}>
                    <View style={styles.optionText}>
                      <AppText variant="heading">{bestNames.join(' · ')}</AppText>
                      <AppText variant="label" color="lluna">
                        {vm.formatBestHour(bestHour)}
                      </AppText>
                    </View>
                    <IndexIndicator index={bestIndex} />
                  </View>
                  {bestNames.length > 1 && (
                    <AppText variant="small" color="boira">
                      {t('comparison.bestTie')}
                    </AppText>
                  )}
                  {repeatedBest && (
                    <AppText variant="small" color="boira">
                      {t('comparison.bestRepeated')}
                    </AppText>
                  )}
                </View>
              )}
              {result.hores[position] ? (
                <>
                  <AppText variant="heading" accessibilityRole="header">
                    {t('comparison.byHour')}
                  </AppText>
                  <View style={styles.hourPicker}>
                    <PressableScale
                      accessibilityLabel={t('comparison.previousHour')}
                      accessibilityState={{ disabled: position === 0 }}
                      disabled={position === 0}
                      onPress={() => setPickedHour(result.hores[position - 1])}
                      style={[styles.hourArrow, position === 0 && styles.disabled]}
                    >
                      <AppText variant="heading">‹</AppText>
                    </PressableScale>
                    <AppText
                      variant="label"
                      accessibilityLiveRegion="polite"
                      style={styles.currentHour}
                    >
                      {vm.formatBestHour(result.hores[position])}
                    </AppText>
                    <PressableScale
                      accessibilityLabel={t('comparison.nextHour')}
                      accessibilityState={{ disabled: position === result.hores.length - 1 }}
                      disabled={position === result.hores.length - 1}
                      onPress={() => setPickedHour(result.hores[position + 1])}
                      style={[
                        styles.hourArrow,
                        position === result.hores.length - 1 && styles.disabled,
                      ]}
                    >
                      <AppText variant="heading">›</AppText>
                    </PressableScale>
                  </View>
                  <View style={styles.hourScores}>
                    {result.punts.map((point) => {
                      const index = point.index[position];
                      return (
                        <View key={point.id} style={styles.hourScore}>
                          <AppText variant="label" style={styles.optionText}>
                            {point.nom}
                          </AppText>
                          <AppText
                            variant={index ? 'hourlyIndex' : 'label'}
                            color={index?.franja ?? 'boira'}
                            accessibilityLabel={index ? undefined : t('index.unavailable')}
                          >
                            {index?.valor ?? '—'}
                          </AppText>
                        </View>
                      );
                    })}
                  </View>
                  <PressableScale
                    accessibilityState={{ expanded: showAllHours }}
                    onPress={() => setShowAllHours((visible) => !visible)}
                    style={styles.hourToggle}
                  >
                    <AppText variant="link" color="far">
                      {t(showAllHours ? 'comparison.hideHours' : 'comparison.showHours')}
                    </AppText>
                  </PressableScale>
                </>
              ) : null}
              {showAllHours && (
                <>
                  <View style={styles.pointKey}>
                    {result.punts.map((point, index) => (
                      <View key={point.id} style={styles.pointKeyRow}>
                        <AppText variant="label" color="lluna">
                          {index + 1}
                        </AppText>
                        <AppText variant="small" color="boira" style={styles.optionText}>
                          {t('comparison.pointColumn', {
                            name: point.nom,
                            municipality: point.municipi,
                          })}
                        </AppText>
                      </View>
                    ))}
                  </View>
                  <View style={styles.table}>
                    <View style={styles.tableColumns}>
                      <View style={[styles.hours, { width: hourWidth }]}>
                        <View
                          style={[
                            styles.cell,
                            styles.tableHeader,
                            styles.separator,
                            { height: headerHeight },
                          ]}
                        >
                          <AppText variant="label">{t('comparison.hour')}</AppText>
                        </View>
                        {result.hores.map((hour, rowPosition) => (
                          <View
                            key={hour}
                            style={[
                              styles.cell,
                              styles.separator,
                              rowPosition % 2 === 0 && styles.stripe,
                              rowPosition === position && styles.selectedHour,
                              { height: rowHeight },
                            ]}
                          >
                            <AppText variant="small">{vm.formatTableHour(hour)}</AppText>
                          </View>
                        ))}
                      </View>
                      <View style={styles.scores}>
                        <View
                          style={[styles.tableRow, styles.tableHeader]}
                          onLayout={({ nativeEvent }) => setHeaderHeight(nativeEvent.layout.height)}
                        >
                          {result.punts.map((point, index) => (
                            <View
                              key={point.id}
                              style={[styles.cell, styles.columnHeader, styles.scoreColumn]}
                            >
                              <AppText variant="label">{index + 1}</AppText>
                            </View>
                          ))}
                        </View>
                        {result.hores.map((hour, rowPosition) => (
                          <View
                            key={hour}
                            style={[
                              styles.tableRow,
                              rowPosition % 2 === 0 && styles.stripe,
                              rowPosition === position && styles.selectedHour,
                              { height: rowHeight },
                            ]}
                          >
                            {result.punts.map((point) => {
                              const index = point.index[rowPosition];
                              const value = index
                                ? t('comparison.score', { score: index.valor })
                                : null;
                              return (
                                <AppText
                                  key={point.id}
                                  variant="label"
                                  color={index?.franja ?? 'boira'}
                                  accessibilityLabel={t('comparison.value', {
                                    point: point.nom,
                                    hour: vm.formatBestHour(hour),
                                    value: value ?? t('index.unavailable'),
                                  })}
                                  style={[styles.cell, styles.scoreColumn, styles.scoreCell]}
                                >
                                  {index?.valor ?? '—'}
                                </AppText>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                </>
              )}
              {result.punts.some((point) => point.index[position] == null) && (
                <AppText variant="small" color="boira">
                  {t('comparison.missing')}
                </AppText>
              )}
              <View style={styles.scaleNote}>
                <SymbolView
                  name={{ ios: 'info.circle', android: 'info' }}
                  tintColor={colors.boira}
                  size={sizes.icon - spacing.xs}
                  accessible={false}
                />
                <AppText variant="small" color="boira">
                  {t('comparison.scale')}
                </AppText>
                <AppText variant="small" color="boira" accessible={false}>
                  ·
                </AppText>
                <AppText variant="small" color="boira">
                  {t('point.timezone')}
                </AppText>
              </View>
            </ScrollView>
          ) : vm.comparison.isError ? (
            <StateMessage
              fill
              title={t('comparison.error')}
              action={{ label: t('map.retry'), onPress: () => void vm.comparison.refetch() }}
            />
          ) : (
            <StateMessage fill title={t('comparison.loading')} />
          )}
          <Button variant="secondary" label={t('comparison.edit')} onPress={vm.edit} />
        </>
      ) : vm.catalog.isPending ? (
        <StateMessage fill title={t('map.pointsLoading')} />
      ) : vm.catalog.isError && !vm.catalog.data ? (
        <StateMessage
          fill
          title={t('map.pointsError')}
          action={{ label: t('map.retry'), onPress: () => void vm.catalog.refetch() }}
        />
      ) : (
        <>
          <FlatList
            data={vm.points}
            keyExtractor={(point) => point.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <View style={styles.searchHeader}>
                <TextField
                  label={t('comparison.search')}
                  hideLabel
                  placeholder={t('comparison.search')}
                  leadingIcon={
                    <Image
                      source={searchIcon}
                      tintColor={colors.boira}
                      style={styles.searchIcon}
                      accessible={false}
                    />
                  }
                  value={vm.search}
                  onChangeText={vm.setSearch}
                  autoCorrect={false}
                  returnKeyType="search"
                />
                <AppText variant="heading" accessibilityRole="header">
                  {t('comparison.availablePoints')}
                </AppText>
              </View>
            }
            ListEmptyComponent={
              <StateMessage
                title={t(vm.search.trim() ? 'comparison.noMatches' : 'map.pointsEmpty')}
              />
            }
            renderItem={({ item }) => {
              const checked = vm.selected.includes(item.id);
              const disabled = !checked && vm.selected.length === 4;
              return (
                <PressableScale
                  accessibilityRole="checkbox"
                  accessibilityLabel={item.nom + ', ' + item.municipi}
                  accessibilityState={{ checked, disabled }}
                  disabled={disabled}
                  haptic="selection"
                  onPress={() => vm.toggle(item.id)}
                  style={[styles.option, checked && styles.selected, disabled && styles.disabled]}
                >
                  <View style={styles.optionText}>
                    <AppText variant="label">{item.nom}</AppText>
                    <AppText variant="small" color="boira">
                      {item.municipi}
                    </AppText>
                  </View>
                  <AppText variant="label" color={checked ? 'far' : 'boira'} accessible={false}>
                    {checked ? '✓' : '+'}
                  </AppText>
                </PressableScale>
              );
            }}
          />
          <AppText variant="small" color="boira" accessibilityLiveRegion="polite">
            {t('comparison.selection', { selected: vm.selected.length })}
          </AppText>
          <Button
            label={t('comparison.submit')}
            disabled={vm.selected.length < 2}
            onPress={() => {
              setPickedHour(undefined);
              setShowAllHours(false);
              vm.compare();
            }}
          />
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  searchHeader: { gap: spacing.md },
  searchIcon: { width: sizes.icon, height: sizes.icon },
  list: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.touch,
    padding: spacing.ms,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  optionText: { flex: 1, gap: spacing.xs },
  selected: { borderColor: colors.far },
  disabled: { opacity: 0.6 },
  results: { gap: spacing.ms, paddingBottom: spacing.md },
  bestRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  scaleNote: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pointKey: { gap: spacing.xs },
  pointKeyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stripe: { backgroundColor: colors.card },
  selectedHour: { backgroundColor: colors.crep },
  best: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.card,
  },
  hourPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  currentHour: { flex: 1, textAlign: 'center' },
  hourArrow: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourScores: {
    borderRadius: radii.md,
    backgroundColor: colors.sheet,
    overflow: 'hidden',
  },
  hourScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: sizes.touch,
    paddingHorizontal: spacing.ms,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderColor: colors.vora,
  },
  hourToggle: { minHeight: sizes.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  table: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.vora,
    overflow: 'hidden',
  },
  tableColumns: { flexDirection: 'row' },
  hours: { borderRightWidth: 1, borderColor: colors.vora, backgroundColor: colors.sheet },
  scores: { flex: 1 },
  separator: { borderBottomWidth: 1, borderColor: colors.linia },
  tableHeader: { backgroundColor: colors.vel },
  columnHeader: { justifyContent: 'center', alignItems: 'center' },
  scoreColumn: { flex: 1, minWidth: 0, paddingHorizontal: spacing.xs },
  scoreCell: { textAlign: 'center' },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.linia },
  cell: { padding: spacing.ms, gap: spacing.xs },
}));
