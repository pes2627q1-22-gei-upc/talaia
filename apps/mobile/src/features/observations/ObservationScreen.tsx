import { MAX_FOTOS_REGISTRE } from '@talaia/shared';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoSourceSheet } from '@/core/photos/PhotoSourceSheet';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AchievementCelebration } from '@/features/achievements/AchievementCelebration';
import { eventAppearance, filterIcons } from '@/features/calendar/phenomenonAppearance';
import { FieldRow } from '@/features/explore/FieldRow';
import { EventSheet } from '@/features/plans/EventSheet';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { MonthCalendar } from '@/shared/ui/MonthCalendar';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Sheet } from '@/shared/ui/Sheet';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { TextField } from '@/shared/ui/TextField';
import { WheelPicker } from '@/shared/ui/WheelPicker';

import { ObservationPointSheet, type ObservationPlace } from './ObservationPointSheet';
import { useObservationViewModel } from './useObservationViewModel';

const pointIcon = require('@/assets/images/explora/ubicacio.svg');
const calendarIcon = require('@/assets/images/plans/calendari.svg');
const addIcon = require('@/assets/images/observations/add.svg');
const removeIcon = require('@/assets/images/observations/remove.svg');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const formatTimePart = (value: number) => String(value).padStart(2, '0');

export function ObservationScreen({
  puntId,
  nom,
  dataHora,
  esdevenimentId,
  nomFenomen,
}: {
  puntId: string;
  nom: string;
  dataHora?: string;
  esdevenimentId?: string;
  nomFenomen?: string;
}) {
  const [point, setPoint] = useState<ObservationPlace | null>(() =>
    puntId ? { id: puntId, nom, municipi: '', kind: 'punt' } : null,
  );
  const [pointOpen, setPointOpen] = useState(false);
  const vm = useObservationViewModel(point?.id ?? '', dataHora, esdevenimentId, point?.kind);
  const styles = useStyles();
  const { colors } = useTheme();
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const weekdays = vm.t('explore.weekdays', { returnObjects: true }) as string[];
  const months = vm.t('explore.calendar.months', { returnObjects: true }) as string[];
  const monthsOf = vm.t('explore.calendar.monthsOf', { returnObjects: true }) as string[];
  const fromPlan = !!dataHora;
  const saveHint =
    !point && !vm.rating
      ? vm.t('observation.needPointAndRating')
      : !point
        ? vm.t('observation.needPoint')
        : !vm.rating
          ? vm.t('observation.needRating')
          : null;
  const canAddPhoto = !vm.saving && !vm.created && vm.photos.length < MAX_FOTOS_REGISTRE;
  const removePhoto = (index: number) => {
    vm.setPhotos(vm.photos.filter((_, i) => i !== index));
    setPreviewIndex(null);
  };
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const choosePhoto = () => setChoosingPhoto(true);
  if (vm.celebration) {
    return <AchievementCelebration result={vm.celebration} onContinue={vm.close} />;
  }
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <ScreenHeader title={vm.t('observation.title')} close={{ onPress: vm.close }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppText variant="display">{vm.t('observation.how')}</AppText>
        <AppText color="boira">
          {fromPlan && point?.nom ? `${point.nom} · ` : ''}
          {vm.date.toLocaleDateString(vm.t('observation.locale'), { dateStyle: 'long' })}
        </AppText>
        <StarRating
          value={vm.rating}
          onChange={vm.setRating}
          disabled={vm.saving || vm.created}
          label={(count) => vm.t('observation.stars', { count })}
        />
        <View style={styles.fields}>
          {!fromPlan ? (
            <View style={styles.field}>
              <AppText variant="small" color="boira">
                {vm.t('observation.point')}
              </AppText>
              <FieldRow
                icon={pointIcon}
                iconTint={colors.lluna}
                label={point?.nom ?? vm.t('observation.choosePoint')}
                accessibilityLabel={`${vm.t('observation.point')}: ${point?.nom ?? vm.t('observation.choosePoint')}`}
                onPress={vm.saving || vm.created ? undefined : () => setPointOpen(true)}
                chevron
              />
            </View>
          ) : null}
          {point?.kind === 'punt' ? (
            <View style={styles.field}>
              <AppText variant="label">{vm.t('observation.placeRating')}</AppText>
              <AppText variant="small" color="boira">
                {vm.t('observation.placeRatingHint')}
              </AppText>
              <StarRating
                value={vm.placeRating}
                onChange={vm.setPlaceRating}
                disabled={vm.saving || vm.created}
                label={(count) => vm.t('observation.placeStars', { count })}
              />
            </View>
          ) : null}
          <View style={styles.field}>
            <AppText variant="small" color="boira">
              {vm.t('observation.day')}
            </AppText>
            <FieldRow
              icon={calendarIcon}
              iconTint={colors.lluna}
              label={vm.date.toLocaleDateString(vm.t('observation.locale'), {
                dateStyle: 'medium',
              })}
              accessibilityLabel={`${vm.t('observation.day')}: ${vm.date.toLocaleDateString(vm.t('observation.locale'), { dateStyle: 'medium' })}`}
              onPress={vm.saving || vm.created ? undefined : () => setDateOpen(true)}
              chevron
            />
          </View>
          <View style={styles.field}>
            <AppText variant="small" color="boira">
              {vm.t('observation.time')}
            </AppText>
            <FieldRow
              icon={calendarIcon}
              iconTint={colors.lluna}
              label={`${formatTimePart(vm.date.getHours())}:${formatTimePart(vm.date.getMinutes())}`}
              accessibilityLabel={`${vm.t('observation.time')}: ${formatTimePart(vm.date.getHours())}:${formatTimePart(vm.date.getMinutes())}`}
              onPress={vm.saving || vm.created ? undefined : () => setTimeOpen(true)}
              chevron
            />
          </View>
          <View style={styles.field}>
            <AppText variant="small" color="boira">
              {vm.t('observation.event')}
            </AppText>
            <FieldRow
              icon={vm.event ? eventAppearance(vm.event).icon : filterIcons.all}
              iconTint={colors.lluna}
              label={
                vm.event?.nom ??
                (fromPlan && esdevenimentId && !vm.eventEdited ? nomFenomen : undefined) ??
                vm.t('observation.noEvent')
              }
              loading={vm.eventPending}
              accessibilityLabel={`${vm.t('observation.event')}: ${vm.event?.nom ?? (fromPlan && esdevenimentId && !vm.eventEdited ? nomFenomen : undefined) ?? vm.t('observation.noEvent')}`}
              onPress={
                vm.saving || vm.created || vm.eventPending ? undefined : () => vm.setEventOpen(true)
              }
              chevron
            />
            {vm.initialEventError ? (
              <AppText variant="small" color="tap" accessibilityRole="alert">
                {vm.t(
                  vm.initialEventError === 'network'
                    ? 'observation.planEventError'
                    : 'observation.planEventUnavailable',
                )}
              </AppText>
            ) : null}
            {vm.initialEventError === 'network' && fromPlan ? (
              <Button
                variant="text"
                label={vm.t('observation.retry')}
                onPress={vm.retryInitialEvent}
              />
            ) : null}
          </View>
        </View>
        <TextField
          label={vm.t('observation.notes')}
          value={vm.notes}
          onChangeText={vm.setNotes}
          multiline
          maxLength={2000}
          editable={!vm.saving && !vm.created}
        />
        <AppText variant="label">{vm.t('observation.photos', { count: vm.photos.length })}</AppText>
        <View style={styles.row}>
          {vm.photos.map((photo, index) => (
            <View key={`${photo.uri}-${index}`} style={styles.photoContainer}>
              <PressableScale
                onPress={() => setPreviewIndex(index)}
                accessibilityLabel={vm.t('observation.viewPhoto', { number: index + 1 })}
              >
                <Image source={{ uri: photo.uri }} style={styles.photo} />
              </PressableScale>
              <PressableScale
                disabled={vm.saving || vm.created}
                onPress={() => removePhoto(index)}
                accessibilityLabel={vm.t('observation.removePhoto', { number: index + 1 })}
                style={styles.removeHit}
              >
                <View style={styles.removeBadge}>
                  <Image
                    source={removeIcon}
                    tintColor={colors.lluna}
                    style={styles.removeIcon}
                    accessible={false}
                  />
                </View>
              </PressableScale>
            </View>
          ))}
          {vm.photos.length < MAX_FOTOS_REGISTRE ? (
            <PressableScale
              onPress={choosePhoto}
              disabled={!canAddPhoto}
              accessibilityLabel={vm.t('observation.addPhotos')}
              accessibilityState={{ disabled: !canAddPhoto }}
              style={[styles.addPhoto, !canAddPhoto && styles.disabled]}
            >
              <Image
                source={addIcon}
                tintColor={colors.far}
                style={styles.addIcon}
                accessible={false}
              />
              <AppText variant="small" color="lluna" style={styles.addLabel}>
                {vm.t('observation.addPhotos')}
              </AppText>
            </PressableScale>
          ) : null}
        </View>
        <AppText variant="small" color="boira">
          {vm.t('observation.private')}
        </AppText>
        {vm.error ? (
          <AppText color="tap" accessibilityRole="alert">
            {vm.error}
          </AppText>
        ) : null}
      </ScrollView>
      <Modal
        visible={previewIndex !== null}
        onRequestClose={() => setPreviewIndex(null)}
        animationType="fade"
      >
        <SafeAreaView style={styles.preview}>
          <View style={styles.previewHeader}>
            <Button
              variant="secondary"
              label={vm.t('observation.close')}
              onPress={() => setPreviewIndex(null)}
            />
            {previewIndex !== null && !vm.created && !vm.saving ? (
              <PressableScale
                onPress={() => removePhoto(previewIndex)}
                accessibilityLabel={vm.t('observation.removePhoto', { number: previewIndex + 1 })}
                style={styles.previewRemove}
              >
                <Image
                  source={removeIcon}
                  tintColor={colors.lluna}
                  style={styles.addIcon}
                  accessible={false}
                />
                <AppText variant="label">{vm.t('observation.deletePhoto')}</AppText>
              </PressableScale>
            ) : null}
          </View>
          {previewIndex !== null && vm.photos[previewIndex] ? (
            <Image
              source={{ uri: vm.photos[previewIndex].uri }}
              style={styles.previewImage}
              contentFit="contain"
              accessibilityLabel={vm.t('observation.viewPhoto', { number: previewIndex + 1 })}
            />
          ) : null}
        </SafeAreaView>
      </Modal>
      {pointOpen ? (
        <ObservationPointSheet
          selected={point}
          onClose={() => setPointOpen(false)}
          onSelect={(selected) => {
            if (selected.id !== point?.id) vm.setPlaceRating(0);
            setPoint(selected);
            setPointOpen(false);
          }}
        />
      ) : null}
      <Sheet
        visible={dateOpen}
        onClose={() => setDateOpen(false)}
        title={vm.t('observation.chooseDay')}
        closeLabel={vm.t('observation.close')}
      >
        <MonthCalendar
          value={vm.day}
          today={vm.today}
          max={vm.today}
          onChange={(day) => {
            vm.changeDate(day);
            setDateOpen(false);
          }}
          firstDay={vm.t('observation.locale') === 'en-GB' ? 0 : 1}
          weekdayNames={weekdays}
          formatTitle={({ year, month }) =>
            vm.t('explore.calendar.month', { month: months[month], year })
          }
          dayLabel={(day) =>
            vm.t('explore.calendar.day', {
              day: Number(day.slice(8, 10)),
              month: monthsOf[Number(day.slice(5, 7)) - 1],
            })
          }
          previousLabel={vm.t('explore.calendar.previous')}
          nextLabel={vm.t('explore.calendar.next')}
        />
      </Sheet>
      <Sheet
        visible={timeOpen}
        onClose={() => setTimeOpen(false)}
        title={vm.t('observation.chooseTime')}
        closeLabel={vm.t('observation.close')}
      >
        <View style={styles.row}>
          <WheelPicker
            compact
            values={HOURS}
            value={vm.date.getHours()}
            onChange={(hour) => vm.changeTime(hour, vm.date.getMinutes())}
            format={formatTimePart}
            accessibilityLabel={vm.t('observation.hours')}
          />
          <WheelPicker
            compact
            values={MINUTES}
            value={vm.date.getMinutes()}
            onChange={(minute) => vm.changeTime(vm.date.getHours(), minute)}
            format={formatTimePart}
            accessibilityLabel={vm.t('observation.minutes')}
          />
        </View>
        <Button label={vm.t('observation.done')} onPress={() => setTimeOpen(false)} />
      </Sheet>
      <EventSheet
        visible={vm.eventOpen}
        title={vm.t('observation.chooseEvent')}
        closeLabel={vm.t('observation.close')}
        onClose={() => vm.setEventOpen(false)}
        status={vm.eventStatus}
        errorMessage={vm.t('observation.eventsError')}
        retryLabel={vm.t('observation.retry')}
        retry={() => {
          vm.retryEvents();
          return undefined;
        }}
        emptyMessage={vm.t('observation.noEvents')}
        options={[
          {
            id: 'none',
            label: vm.t('observation.noEvent'),
            hint: undefined,
            icon: filterIcons.all,
            selected: !vm.event,
            onPress: () => {
              vm.setEvent(null);
              vm.setEventOpen(false);
            },
          },
          ...(vm.eventStatus === 'ok' ? vm.events : []).map((event) => ({
            id: event.id,
            label: event.nom,
            hint: undefined,
            icon: eventAppearance(event).icon,
            selected: vm.event?.id === event.id,
            onPress: () => {
              vm.setEvent(event);
              vm.setEventOpen(false);
            },
          })),
        ]}
      />
      <View style={styles.footer}>
        {vm.saving ? (
          <AppText variant="small" color="boira" accessibilityLiveRegion="polite">
            {vm.uploadProgress
              ? vm.t('observation.uploading', vm.uploadProgress)
              : vm.t('observation.savingHint')}
          </AppText>
        ) : null}
        {saveHint ? (
          <AppText variant="small" color="boira" accessibilityLiveRegion="polite">
            {saveHint}
          </AppText>
        ) : null}
        <Button
          label={vm.t(vm.saving ? 'observation.saving' : 'observation.save')}
          onPress={() => void vm.save()}
          disabled={!point || !vm.rating || vm.saving || vm.eventPending || !!vm.initialEventError}
        />
      </View>
      <PhotoSourceSheet
        visible={choosingPhoto}
        labels={{
          title: vm.t('observation.addPhotos'),
          camera: vm.t('observation.camera'),
          gallery: vm.t('observation.gallery'),
          cancel: vm.t('observation.cancel'),
        }}
        onClose={() => setChoosingPhoto(false)}
        onPick={(camera) => void vm.pick(camera)}
      />
    </SafeAreaView>
  );
}

/** Cinc estrelles per valorar de l'1 al 5: la nit i el lloc (HU53). */
function StarRating({
  value,
  onChange,
  disabled,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
  label: (count: number) => string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => (
        <PressableScale
          key={star}
          onPress={() => onChange(star)}
          disabled={disabled}
          accessibilityLabel={label(star)}
          accessibilityState={{ selected: value === star }}
          style={styles.star}
        >
          <AppText variant="title" color={star <= value ? 'far' : 'boira'}>
            {star <= value ? '★' : '☆'}
          </AppText>
        </PressableScale>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.nit },
  header: { paddingTop: spacing.sm, paddingHorizontal: spacing.md },
  content: { padding: spacing.md, gap: spacing.md, flexGrow: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  star: {
    minWidth: sizes.touch,
    minHeight: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoContainer: { position: 'relative' },
  photo: { width: sizes.goalCard, height: sizes.goalCard, borderRadius: radii.field },
  removeHit: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    padding: spacing.xs,
  },
  removeBadge: {
    width: sizes.icon,
    height: sizes.icon,
    borderRadius: radii.pill,
    backgroundColor: colors.nit,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  preview: { flex: 1, backgroundColor: colors.nit },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
  },
  previewRemove: {
    minHeight: sizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  previewImage: { flex: 1, width: '100%' },
  addPhoto: {
    width: sizes.goalCard,
    minHeight: sizes.goalCard,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  addLabel: { textAlign: 'center' },
  addIcon: { width: sizes.icon, height: sizes.icon },
  disabled: { opacity: 0.4 },
  fields: { gap: spacing.ms },
  field: { gap: spacing.xs },
  footer: { padding: spacing.md, gap: spacing.sm },
}));
