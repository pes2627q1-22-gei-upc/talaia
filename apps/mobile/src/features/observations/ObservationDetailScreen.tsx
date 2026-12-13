import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import {
  eventAppearance,
  eventTypeLabelKey,
  filterColors,
} from '@/features/calendar/phenomenonAppearance';
import { useEventQuery } from '@/features/event/eventRepository';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ConfirmationSheet } from '@/shared/ui/ConfirmationSheet';
import { Screen } from '@/shared/ui/Screen';
import { SheetLink } from '@/features/explore/SheetLink';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { observationPlace } from './observationPlace';
import { useDeleteObservationViewModel } from './useDeleteObservationViewModel';
import { useObservationQuery } from './useObservationQuery';

function EventName({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const event = useEventQuery(id, i18n.resolvedLanguage ?? 'ca');
  const styles = useStyles();
  const { colors } = useTheme();
  if (!event.data) return null;
  const appearance = eventAppearance(event.data);
  const color = filterColors[appearance.filter];
  return (
    <View>
      <AppText variant="caption" color="boira">
        {t('observationHistory.phenomenon')}
      </AppText>
      <AppText variant="label">{event.data.nom}</AppText>
      <View style={styles.eventType}>
        <Image
          source={appearance.icon}
          tintColor={colors[color]}
          style={styles.eventIcon}
          accessible={false}
        />
        <AppText variant="small" color={color}>
          {t(`calendar.types.${eventTypeLabelKey(event.data.tipus)}`)}
        </AppText>
      </View>
    </View>
  );
}

export function ObservationDetailScreen({
  id,
  fromSummary = false,
}: {
  id: string;
  fromSummary?: boolean;
}) {
  const styles = useStyles();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const { t, i18n } = useTranslation();
  const { user } = useAuthViewModel();
  const query = useObservationQuery(id);
  const observation = query.data;
  const photos = observation?.fotos.filter((photo) => photo.url) ?? [];
  const fallback = fromSummary ? '/observacions' : '/historial-observacions';
  const deletion = useDeleteObservationViewModel(id, fallback, observation?.punt?.id ?? null);
  return (
    <Screen
      stackedHeader
      title={t('observationHistory.detailTitle')}
      back={{
        to: t(fromSummary ? 'profile.observations' : 'observationHistory.history'),
        fallback,
      }}
      headerAction={
        observation ? (
          <SheetLink
            label={t('observationHistory.edit')}
            onPress={() => router.push({ pathname: '/observacio', params: { id } })}
          />
        ) : null
      }
      footer={<StackTabBar fallback="perfil" />}
    >
      {!id || !user ? (
        <StateMessage fill title={t('observationHistory.detailError')} />
      ) : query.isPending ? (
        <Skeleton height={sizes.calendarEvent} radius="md" />
      ) : query.isError || !observation ? (
        <StateMessage
          fill
          title={t('observationHistory.detailError')}
          action={{ label: t('profile.retry'), onPress: () => void query.refetch() }}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.heading}>
            <AppText variant="display" accessibilityRole="header">
              {observationPlace(observation).nom}
            </AppText>
            {observationPlace(observation).municipi ? (
              <AppText variant="body" color="boira">
                {observationPlace(observation).municipi}
              </AppText>
            ) : null}
            <AppText variant="small" color="boira">
              {new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                dateStyle: 'long',
                timeStyle: 'short',
              }).format(new Date(observation.dataHora))}
            </AppText>
          </View>
          <View style={styles.ratingSection}>
            <AppText variant="label">{t('observationHistory.ratingTitle')}</AppText>
            <View
              style={styles.stars}
              accessible
              accessibilityLabel={t('observationHistory.rating', { rating: observation.valoracio })}
            >
              {Array.from({ length: 5 }, (_, index) => (
                <AppText key={index} variant="title" color="far">
                  {index < observation.valoracio ? '★' : '☆'}
                </AppText>
              ))}
            </View>
          </View>
          {observation.esdevenimentId ? (
            <View style={styles.section}>
              <EventName id={observation.esdevenimentId} />
            </View>
          ) : null}
          {observation.notes ? (
            <View style={styles.section}>
              <AppText variant="heading" accessibilityRole="header">
                {t('observationHistory.notes')}
              </AppText>
              <AppText>{observation.notes}</AppText>
            </View>
          ) : null}
          {observation.fotos.length ? (
            <View style={styles.section}>
              <AppText variant="heading" accessibilityRole="header">
                {t('observationHistory.photos')}
              </AppText>
              <View style={styles.gallery}>
                {observation.fotos.map((photo, index) => (
                  <View key={photo.id} style={styles.photo}>
                    {photo.url ? (
                      <Pressable
                        style={styles.photoImage}
                        accessibilityRole="button"
                        accessibilityLabel={t('observation.viewPhoto', { number: index + 1 })}
                        onPress={() =>
                          setPreviewIndex(photos.findIndex((item) => item.id === photo.id))
                        }
                      >
                        <Image
                          source={{ uri: photo.url }}
                          style={styles.photoImage}
                          contentFit="cover"
                          accessible={false}
                        />
                      </Pressable>
                    ) : (
                      <View style={styles.unavailablePhoto}>
                        <AppText color="boira">{t('observationHistory.photoUnavailable')}</AppText>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {/* HU24: acció destructiva secundària, al final i sempre amb confirmació. */}
          <Button
            variant="danger"
            label={deletion.action.label}
            onPress={deletion.action.onPress}
            style={styles.delete}
          />
        </ScrollView>
      )}
      <ConfirmationSheet {...deletion.sheet} />
      <Modal
        visible={previewIndex !== null}
        onRequestClose={() => setPreviewIndex(null)}
        animationType="fade"
      >
        <SafeAreaView style={styles.preview}>
          <View style={styles.previewHeader}>
            <Button
              variant="secondary"
              label={t('observation.close')}
              onPress={() => setPreviewIndex(null)}
            />
            {previewIndex !== null ? (
              <AppText>
                {previewIndex + 1} / {photos.length}
              </AppText>
            ) : null}
          </View>
          {previewIndex !== null && photos[previewIndex]?.url ? (
            <Image
              source={{ uri: photos[previewIndex].url! }}
              style={styles.previewImage}
              contentFit="contain"
              accessibilityLabel={t('observationHistory.photoLabel', { number: previewIndex + 1 })}
            />
          ) : null}
          {previewIndex !== null && photos.length > 1 ? (
            <View style={styles.previewNavigation}>
              <Button
                variant="secondary"
                label={t('observationHistory.previousPhoto')}
                disabled={previewIndex === 0}
                onPress={() => setPreviewIndex(previewIndex - 1)}
              />
              <Button
                variant="secondary"
                label={t('observationHistory.nextPhoto')}
                disabled={previewIndex === photos.length - 1}
                onPress={() => setPreviewIndex(previewIndex + 1)}
              />
            </View>
          ) : null}
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { paddingBottom: spacing.xl },
  delete: { marginTop: spacing.md },
  heading: { gap: spacing.xxs, paddingBottom: spacing.ml },
  ratingSection: {
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.linia,
  },
  section: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.linia,
  },
  eventType: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  eventIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  stars: { flexDirection: 'row', gap: spacing.xxs },
  gallery: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm,
  },
  photo: {
    width: '48%',
    aspectRatio: 1,
    borderRadius: radii.sm,
    backgroundColor: colors.nit,
    overflow: 'hidden',
  },
  photoImage: { width: '100%', height: '100%' },
  unavailablePhoto: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
  },
  preview: { flex: 1, backgroundColor: colors.nit },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
  },
  previewImage: { flex: 1, width: '100%' },
  previewNavigation: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md },
}));
