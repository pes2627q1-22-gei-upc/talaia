import {
  MAX_FOTOS_REGISTRE,
  TIPUS_FOTO,
  type Esdeveniment,
  type PujadaFoto,
  type RegistreObservacioCreat,
  type TipusFoto,
} from '@talaia/shared';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/core/api/httpClient';
import { localDate } from '@/features/plans/planModel';
import { useTranslation } from 'react-i18next';

import { observationsRepository, type SelectedPhoto } from './observationsRepository';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function useObservationViewModel(
  puntId: string,
  initialDate?: string,
  initialEventId?: string,
) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [isCreated, setIsCreated] = useState(false);
  const [celebration, setCelebration] = useState<RegistreObservacioCreat | null>(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState(() => {
    const parsed = initialDate ? new Date(initialDate) : new Date();
    return Number.isFinite(parsed.getTime()) && parsed.getTime() <= Date.now()
      ? parsed
      : new Date();
  });
  const [pendingEventId, setPendingEventId] = useState(initialEventId ?? null);
  const [event, setEvent] = useState<Esdeveniment | null>(null);
  const [eventEdited, setEventEdited] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [initialEventError, setInitialEventError] = useState<'unavailable' | 'network' | null>(
    null,
  );
  const [events, setEvents] = useState<Esdeveniment[]>([]);
  const [eventStatus, setEventStatus] = useState<'loading' | 'error' | 'ok'>('loading');
  const [eventAttempt, setEventAttempt] = useState(0);
  const created = useRef<RegistreObservacioCreat | null>(null);
  const remaining = useRef<PujadaFoto[]>([]);
  const locked = useRef(false);
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );
  useEffect(() => {
    if (!eventOpen && !pendingEventId) return;
    const controller = new AbortController();
    observationsRepository.events(date.toISOString(), controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setEvents(result.data);
          setEventStatus('ok');
          setInitialEventError(null);
          if (pendingEventId) {
            const found = result.data.find((item) => item.id === pendingEventId);
            setInitialEventError(found ? null : 'unavailable');
            setEvent(found ?? null);
            setPendingEventId(null);
          }
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setEventStatus('error');
          if (pendingEventId) setInitialEventError('network');
          setPendingEventId(null);
        }
      },
    );
    return () => controller.abort();
  }, [eventOpen, date, eventAttempt, pendingEventId]);

  const changeInstant = (next: Date) => {
    setDate(next);
    setEvent(null);
    setPendingEventId(null);
    setInitialEventError(null);
    setEventEdited(true);
  };

  const changeDate = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    const next = new Date(date);
    next.setFullYear(year!, month! - 1, day!);
    changeInstant(next);
  };

  const changeTime = (hour: number, minute: number) => {
    const next = new Date(date);
    next.setHours(hour, minute, 0, 0);
    changeInstant(next);
  };

  const pick = async (camera: boolean) => {
    try {
      setError('');
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(t('observation.permission'));
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset || !TIPUS_FOTO.includes(asset.mimeType as TipusFoto)) {
        setError(t('observation.photoType'));
        return;
      }
      let size = asset.fileSize;
      if (size == null) {
        const response = await fetch(asset.uri);
        if (!response.ok) throw new Error('Photo unavailable');
        size = (await response.arrayBuffer()).byteLength;
      }
      if (size > MAX_PHOTO_BYTES) {
        setError(t('observation.photoTooLarge'));
        return;
      }
      setPhotos((previous) =>
        previous.length < MAX_FOTOS_REGISTRE
          ? [...previous, { uri: asset.uri, tipus: asset.mimeType as TipusFoto }]
          : previous,
      );
    } catch {
      setError(t('observation.photoError'));
    }
  };
  const save = async () => {
    if (locked.current || !rating || !puntId || pendingEventId || initialEventError) return;
    if (date.getTime() > Date.now()) {
      setError(t('observation.futureDate'));
      return;
    }
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      if (!created.current) {
        const result = await observationsRepository.create({
          puntId,
          dataHora: date.toISOString(),
          ...(event ? { esdevenimentId: event.id } : {}),
          valoracio: rating,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          fotos: photos.map(({ tipus }) => ({ tipus })),
        });
        created.current = result;
        setIsCreated(true);
        remaining.current = result.pujades;
      }
      while (remaining.current.length) {
        const upload = remaining.current[0]!;
        setUploadProgress({
          current: photos.length - remaining.current.length + 1,
          total: photos.length,
        });
        await observationsRepository.upload(photos[upload.ordre]!, upload);
        remaining.current = remaining.current.slice(1);
      }
      if (focused.current) {
        if (created.current?.trofeusNous?.length || created.current?.insigniesNoves?.length) {
          setCelebration(created.current);
        } else {
          router.back();
        }
      }
    } catch (error) {
      const codes: Record<
        string,
        'duplicateError' | 'limitError' | 'eventWindowError' | 'validationError'
      > = {
        observation_already_exists: 'duplicateError',
        observation_limit_reached: 'limitError',
        event_outside_observation_window: 'eventWindowError',
        event_not_found: 'eventWindowError',
        validation_error: 'validationError',
      };
      const key = error instanceof ApiError ? codes[error.code] : undefined;
      setError(
        created.current ? t('observation.uploadError') : t(`observation.${key ?? 'saveError'}`),
      );
    } finally {
      locked.current = false;
      setUploadProgress(null);
      setSaving(false);
    }
  };
  return {
    t,
    date,
    day: localDate(date),
    today: localDate(new Date()),
    changeDate,
    changeTime,
    event,
    eventEdited,
    eventPending: !!pendingEventId,
    initialEventError,
    retryInitialEvent: () => {
      if (initialEventId) {
        setInitialEventError(null);
        setPendingEventId(initialEventId);
      }
    },
    setEvent: (value: Esdeveniment | null) => {
      setEventEdited(true);
      setPendingEventId(null);
      setInitialEventError(null);
      setEvent(value);
    },
    eventOpen,
    setEventOpen: (open: boolean) => {
      if (open) setEventStatus('loading');
      setEventOpen(open);
    },
    events,
    eventStatus,
    retryEvents: () => {
      setEventStatus('loading');
      setEventAttempt((attempt) => attempt + 1);
    },
    rating,
    setRating,
    notes,
    setNotes,
    photos,
    setPhotos,
    saving,
    uploadProgress,
    error,
    pick,
    save,
    created: isCreated,
    celebration,
    close: () => router.back(),
  };
}
