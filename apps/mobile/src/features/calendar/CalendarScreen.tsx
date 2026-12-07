import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView, ScrollView } from 'react-native-gesture-handler';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { useEventRecommendations } from '@/features/event/useEventRecommendations';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { MonthCalendar } from '@/shared/ui/MonthCalendar';
import { monthOf, shiftMonth } from '@/shared/ui/calendarGrid';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { calendarWindowBounds, eventDate, eventFilter, eventsByDate } from './calendarModel';
import { useCalendarPreviewEventsQuery } from './calendarRepository';
import { filterColors, filterIcons } from './phenomenonAppearance';
import { useCalendarViewModel } from './useCalendarViewModel';

export function CalendarScreen() {
  const nightTint = useNightTint();
  const styles = useStyles();
  const { colors } = useTheme();
  const vm = useCalendarViewModel();
  const [monthOpen, setMonthOpen] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(true);
  const [draftMonth, setDraftMonth] = useState(vm.month);
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const scrollOffset = useRef(0);
  const viewportHeight = useRef(0);
  const [minimumContentHeight, setMinimumContentHeight] = useState(0);
  const recommendations = useEventRecommendations(vm.featured);
  const preview = useCalendarPreviewEventsQuery(draftMonth, monthOpen);
  const previewBounds = calendarWindowBounds(draftMonth);
  const previewEvents = vm.filterSelected(preview.data?.data ?? []);
  const previewPast =
    draftMonth.year < Number(vm.today.slice(0, 4)) ||
    (draftMonth.year === Number(vm.today.slice(0, 4)) &&
      draftMonth.month < Number(vm.today.slice(5, 7)) - 1);
  const previewDays = eventsByDate(
    vm.visibleByStatus(previewEvents, previewPast || vm.showPastPreference),
    previewBounds.from,
    previewBounds.to,
  );
  const previewMarkers = new Map(
    [...previewDays].map(([day, events]) => [
      day,
      [
        ...new Set(
          events
            .filter((event) => eventDate(event) === day)
            .map((event) => filterColors[eventFilter(event.tipus)]),
        ),
      ],
    ]),
  );

  return (
    <GestureHandlerRootView style={styles.screen}>
      <Screen title={vm.title} subtitle={vm.subtitle} edges={['top', 'left', 'right']}>
        <ScrollView
          contentContainerStyle={[styles.content, { minHeight: minimumContentHeight }]}
          onLayout={(event) => {
            viewportHeight.current = event.nativeEvent.layout.height;
          }}
          onScroll={(event) => {
            scrollOffset.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          testID="calendar-scroll"
        >
          <PressableScale
            onPress={vm.toggleFilterMenu}
            style={styles.controlButton}
            accessibilityRole="button"
            accessibilityLabel={vm.labels.filterButton}
            accessibilityState={{ expanded: vm.filterMenuOpen }}
          >
            {vm.filter === 'all' ? (
              <Image
                tintColor={nightTint}
                source={filterIcons.all}
                style={styles.filterIcon}
                accessible={false}
              />
            ) : (
              <View
                style={[styles.filterDot, { backgroundColor: colors[filterColors[vm.filter]] }]}
                accessible={false}
              />
            )}
            <AppText variant="chip">{vm.activeFilterLabel}</AppText>
            <Image
              source={require('@/assets/images/calendar/chevron-down.svg')}
              tintColor={nightTint}
              style={styles.chevron}
              accessible={false}
            />
          </PressableScale>
          {vm.featured ? (
            <View style={styles.featured}>
              <View style={styles.featuredHeader}>
                <PressableScale
                  onPress={() => vm.openEvent(vm.featured!.id)}
                  style={styles.featuredRow}
                >
                  <View style={styles.featuredDate}>
                    <AppText variant="heading" color="nit">
                      {vm.featuredDay}
                    </AppText>
                    <AppText variant="tag" color="nit">
                      {vm.featuredMonth}
                    </AppText>
                  </View>
                  <View style={styles.eventCopy}>
                    <AppText variant="tag" color="far">
                      {vm.labels.week}
                    </AppText>
                    <AppText variant="title">{vm.featured.nom}</AppText>
                  </View>
                </PressableScale>
                <PressableScale
                  onPress={() => setDescriptionOpen(!descriptionOpen)}
                  accessibilityLabel={
                    descriptionOpen ? vm.labels.hideDescription : vm.labels.showDescription
                  }
                  accessibilityState={{ expanded: descriptionOpen }}
                  style={styles.descriptionToggle}
                >
                  <View style={styles.descriptionToggleCircle}>
                    <View style={styles.toggleLine} />
                    {!descriptionOpen ? <View style={styles.toggleLineVertical} /> : null}
                  </View>
                </PressableScale>
              </View>
              {descriptionOpen ? (
                <PressableScale onPress={() => vm.openEvent(vm.featured!.id)}>
                  <AppText variant="small" color="boira">
                    {vm.featured.descripcio}
                  </AppText>
                </PressableScale>
              ) : null}
              <Button
                {...recommendations}
                onPress={() =>
                  void recommendations.onPress(`${vm.featuredDay} ${vm.featuredMonth}`)
                }
                haptic
              />
              {recommendations.message ? (
                <AppText variant="small" color="boira">
                  {recommendations.message}
                </AppText>
              ) : null}
            </View>
          ) : null}
          <View style={styles.monthHeader}>
            <AppText variant="heading" style={styles.monthLabel}>
              {vm.monthLabel}
              {vm.selectedDay ? ` · ${vm.labels.day(Number(vm.selectedDay.slice(-2)))}` : null}
            </AppText>
            <PressableScale
              onPress={() => {
                setDraftMonth(vm.month);
                setDraftDay(vm.selectedDay);
                setMonthOpen(true);
              }}
              accessibilityLabel={vm.labels.month}
              style={styles.monthToggle}
            >
              <Image
                source={require('@/assets/images/plans/calendari.svg')}
                tintColor={nightTint}
                style={styles.monthIcon}
                accessible={false}
              />
              <AppText variant="chip">{vm.labels.month} ▾</AppText>
            </PressableScale>
          </View>
          {vm.selectedDay ? (
            <PressableScale onPress={vm.clearSelectedDay} accessibilityLabel={vm.labels.allMonth}>
              <AppText variant="chip" color="far">
                {vm.labels.allMonth}
              </AppText>
            </PressableScale>
          ) : null}
          {vm.isLoading ? (
            <Skeleton height={sizes.calendarEvent} />
          ) : vm.isError ? (
            <StateMessage
              title={vm.labels.error}
              action={{ label: vm.labels.retry, onPress: vm.retry }}
            />
          ) : vm.events.length === 0 ? (
            <StateMessage title={vm.emptyMessage} />
          ) : (
            vm.events.map((event) => (
              <PressableScale
                key={event.id}
                onPress={() => vm.openEvent(event.id)}
                style={[
                  styles.event,
                  event.past && styles.pastEvent,
                  event.selected && styles.activeEvent,
                ]}
              >
                <View style={styles.dateBadge}>
                  <AppText variant="heading">{event.day}</AppText>
                  <AppText variant="tag" color="boira">
                    {event.month}
                  </AppText>
                </View>
                <View style={styles.eventCopy}>
                  <AppText variant="label">{event.name}</AppText>
                  {event.period ? (
                    <AppText variant="chip" color="pedra">
                      {event.period}
                    </AppText>
                  ) : null}
                  <AppText variant="small" color="boira" numberOfLines={2}>
                    {event.past ? vm.labels.past : event.description}
                  </AppText>
                </View>
                <Image
                  tintColor={nightTint}
                  source={event.icon}
                  style={styles.eventIcon}
                  accessible={false}
                />
              </PressableScale>
            ))
          )}
        </ScrollView>
        <Sheet
          visible={monthOpen}
          onClose={() => setMonthOpen(false)}
          title={vm.labels.month}
          closeLabel={vm.labels.closeMonth}
          headerAction={
            <PressableScale
              onPress={() => {
                setDraftMonth(monthOf(vm.today));
                setDraftDay(null);
              }}
              accessibilityLabel={vm.labels.currentMonth}
              style={styles.currentMonthButton}
            >
              <AppText variant="chip" color="far">
                {vm.labels.currentMonth}
              </AppText>
            </PressableScale>
          }
        >
          <View style={styles.monthSheetCalendar}>
            <MonthCalendar
              value={draftDay}
              today={vm.today}
              min={vm.minDate}
              visibleMonth={draftMonth}
              onMonthChange={(month) => {
                setDraftMonth(month);
                setDraftDay(null);
              }}
              onChange={(day) => setDraftDay((current) => (current === day ? null : day))}
              firstDay={vm.firstDay}
              weekdayNames={vm.weekdayNames}
              formatTitle={vm.formatMonth}
              dayLabel={(day) => vm.dayLabel(day, previewDays)}
              previousLabel={vm.monthNavLabel('previous', shiftMonth(draftMonth, -1))}
              nextLabel={vm.monthNavLabel('next', shiftMonth(draftMonth, 1))}
              markersByDay={previewMarkers}
              dimPastDays
              outlineToday
            />
          </View>
          <Button
            label={draftDay ? vm.labels.viewDay : vm.labels.viewMonth}
            onPress={() => {
              setMinimumContentHeight(viewportHeight.current + Math.max(0, scrollOffset.current));
              vm.selectMonth(draftMonth);
              if (draftDay) vm.selectDay(draftDay);
              setMonthOpen(false);
            }}
          />
        </Sheet>
        <Sheet
          visible={vm.filterMenuOpen}
          onClose={vm.closeFilterMenu}
          title={vm.labels.filterTitle}
          closeLabel={vm.labels.closeFilter}
        >
          <View style={styles.filterOptions}>
            {vm.filters.map(({ value, label }) => {
              const checked =
                value === 'all'
                  ? vm.selectedFilters.length === 0
                  : vm.selectedFilters.includes(value);
              return (
                <View key={value} style={value === 'all' ? styles.allFilterGroup : undefined}>
                  <PressableScale
                    haptic="selection"
                    onPress={() => vm.selectFilter(value)}
                    style={[styles.filterOption, checked && styles.filterOptionSelected]}
                    accessibilityRole={value === 'all' ? 'radio' : 'checkbox'}
                    accessibilityState={{ checked }}
                  >
                    <Image
                      tintColor={nightTint}
                      source={filterIcons[value]}
                      style={styles.filterIcon}
                      accessible={false}
                    />
                    <AppText
                      variant="label"
                      color={
                        (value === 'all' && !checked) ||
                        (value !== 'all' && vm.selectedFilters.length === 0)
                          ? 'boira'
                          : 'lluna'
                      }
                      style={styles.filterOptionLabel}
                    >
                      {label}
                    </AppText>
                    <View
                      style={[
                        styles.radio,
                        value === 'all' && styles.allFilterIndicator,
                        checked && styles.radioSelected,
                      ]}
                      accessible={false}
                    >
                      {checked ? <View style={styles.radioCenter} /> : null}
                    </View>
                  </PressableScale>
                </View>
              );
            })}
            <PressableScale
              haptic="selection"
              onPress={vm.toggleShowPast}
              disabled={vm.pastMonth}
              style={styles.showPastOption}
              accessibilityRole="switch"
              accessibilityState={{ checked: vm.showPast, disabled: vm.pastMonth }}
              accessibilityLabel={vm.labels.showPast}
            >
              <View style={styles.filterOptionLabel}>
                <AppText variant="label">{vm.labels.showPast}</AppText>
                {vm.pastMonth ? (
                  <AppText variant="small" color="boira">
                    {vm.labels.pastMonthExplanation}
                  </AppText>
                ) : null}
              </View>
              <View
                style={[styles.switchTrack, vm.showPast && styles.switchTrackActive]}
                accessible={false}
              >
                <View style={[styles.switchThumb, vm.showPast && styles.switchThumbActive]} />
              </View>
            </PressableScale>
            <Button label={vm.labels.done} onPress={vm.closeFilterMenu} />
          </View>
        </Sheet>
      </Screen>
    </GestureHandlerRootView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  screen: { flex: 1, backgroundColor: colors.nit },
  content: { gap: spacing.ms, paddingBottom: spacing.xl },
  chips: { gap: spacing.sm },
  chip: {
    minHeight: sizes.touch,
    justifyContent: 'center',
    paddingHorizontal: spacing.ms,
    borderWidth: 1,
    borderColor: colors.vora,
    borderRadius: radii.pill,
  },
  chipSelected: { backgroundColor: colors.far, borderColor: colors.far },
  featured: {
    gap: spacing.sm,
    padding: spacing.ms,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.far,
    backgroundColor: colors.card,
  },
  featuredHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  featuredRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.ms },
  descriptionToggle: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  descriptionToggleCircle: {
    width: sizes.icon + spacing.xs,
    height: sizes.icon + spacing.xs,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleLine: {
    width: spacing.ms,
    height: spacing.xxs,
    borderRadius: radii.pill,
    backgroundColor: colors.boira,
  },
  toggleLineVertical: {
    position: 'absolute',
    width: spacing.xxs,
    height: spacing.ms,
    borderRadius: radii.pill,
    backgroundColor: colors.boira,
  },
  featuredDate: {
    width: sizes.calendarDateWidth,
    height: sizes.calendarDateHeight,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.far,
    borderRadius: radii.sm,
  },
  monthSheetCalendar: { marginTop: -spacing.sm },
  currentMonthButton: { minHeight: sizes.touch, justifyContent: 'center' },
  monthHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  monthLabel: { flex: 1, textTransform: 'capitalize' },
  monthToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touch,
    paddingHorizontal: spacing.ms,
    borderRadius: radii.pill,
    backgroundColor: colors.vel,
  },
  monthIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  monthArrow: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowDisabled: { opacity: 0.3 },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  todayButton: {
    minWidth: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: spacing.xs,
  },
  controlButton: {
    minHeight: sizes.touch,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.linia,
    borderRadius: radii.field,
    backgroundColor: colors.card,
  },
  chevron: { width: spacing.md, height: spacing.md },
  filterOptions: { gap: spacing.xs },
  allFilterGroup: {
    borderBottomWidth: 1,
    borderBottomColor: colors.vora,
    paddingBottom: spacing.sm,
    marginBottom: spacing.xs,
  },
  allFilterIndicator: { borderRadius: radii.pill },
  filterOptionLabel: { flex: 1 },
  filterIcon: { width: sizes.icon, height: sizes.icon },
  filterDot: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: radii.pill,
    marginRight: spacing.xs,
  },
  filterOption: {
    minHeight: sizes.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    paddingHorizontal: spacing.ms,
    borderRadius: radii.field,
  },
  filterOptionSelected: { backgroundColor: colors.vel },
  showPastOption: {
    minHeight: sizes.button,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.ms,
    borderTopWidth: 1,
    borderTopColor: colors.linia,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
  },
  switchTrack: {
    width: sizes.touch,
    height: sizes.icon + spacing.xs / 2,
    padding: spacing.xs,
    borderWidth: 1,
    borderColor: colors.vora,
    borderRadius: radii.pill,
    backgroundColor: colors.crep,
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchTrackActive: { backgroundColor: colors.far, borderColor: colors.far },
  switchThumb: {
    width: sizes.icon - spacing.sm,
    height: sizes.icon - spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.lluna,
  },
  switchThumbActive: { marginLeft: 'auto', backgroundColor: colors.nit },
  radio: {
    width: sizes.icon,
    height: sizes.icon,
    borderRadius: spacing.xs,
    borderWidth: 2,
    borderColor: colors.vora,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.far },
  radioCenter: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.far,
  },
  headerControls: { minHeight: sizes.touch, flexDirection: 'row', alignItems: 'center' },
  periodTitle: {
    maxWidth: '100%',
    height: sizes.touch,
    marginTop: -spacing.sm,
    textAlignVertical: 'center',
    textTransform: 'capitalize',
  },
  allMonthButton: {
    minHeight: sizes.touch,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  events: { gap: spacing.sm, marginTop: spacing.md },
  eventsHeader: {
    height: sizes.touch * 2 - spacing.sm,
  },
  event: {
    minHeight: sizes.calendarEvent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    padding: spacing.ms,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.linia,
  },
  pastEvent: { opacity: 0.6 },
  activeEvent: { borderColor: colors.far },
  dateBadge: {
    width: sizes.calendarDateWidth,
    height: sizes.calendarDateHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.vel,
  },
  pastDateBadge: { backgroundColor: colors.card },
  eventCopy: { flex: 1, gap: spacing.xs },
  eventTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  eventName: { flex: 1 },
  eventIcon: { width: sizes.icon, height: sizes.icon, marginLeft: spacing.xs },
  relativeBadge: {
    marginLeft: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.vel,
    borderRadius: radii.pill,
  },
}));
