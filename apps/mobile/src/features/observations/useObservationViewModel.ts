import {
  MAX_FOTOS_REGISTRE,
  TIPUS_FOTO,
  type Esdeveniment,
  type FotoRegistre,
  type PujadaFoto,
  type RegistreObservacio,
  type RegistreObservacioCanvis,
  type RegistreObservacioCreat,
} from '@talaia/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/core/api/httpClient';
import { pickPhoto } from '@/core/photos/photos';
import { localDate } from '@/features/plans/planModel';
import { useTranslation } from 'react-i18next';

import { OBSERVATIONS_KEY } from './observationKeys';
import { observationsRepository, type SelectedPhoto } from './observationsRepository';

/**
 * Els camps que han canviat respecte de l'observació desada (TG-204): el PATCH només porta aquests.
 * L'esdeveniment només hi va si s'ha tocat, i treure'l o buidar les notes envia `null`.
 */
export function observationChanges(
  existing: RegistreObservacio,
  values: { date: Date; rating: number; notes: string; event: Esdeveniment | null },
  eventEdited: boolean,
): RegistreObservacioCanvis {
  const changes: RegistreObservacioCanvis = {};
  if (values.date.getTime() !== new Date(existing.dataHora).getTime()) {
    changes.dataHora = values.date.toISOString();
  }
  if (values.rating !== existing.valoracio) changes.valoracio = values.rating;
  const notes = values.notes.trim();
  if (notes !== (existing.notes ?? '')) changes.notes = notes || null;
  const eventId = values.event?.id ?? null;
  if (eventEdited && eventId !== existing.esdevenimentId) changes.esdevenimentId = eventId;
  return changes;
}

/**
 * Un 400 `validation_error` de `POST`/`PATCH /observacions` pot ser la data (a més d'1 h en el
 * futur segons el rellotge del servidor, o fora dels anys admesos) o qualsevol altre camp: per
 * exemple, un camp que l'API desplegada encara no coneix (`valoracioLloc` contra la v0.3.0). L'API
 * no hi posa cap codi propi, però el missatge diu el camp («dataHora …», `middleware/errors.ts`),
 * i diverses incidències van separades per «; ».
 */
export function validationErrorKey(message: string): 'validationError' | 'invalidError' {
  return message.split('; ').some((issue) => issue.startsWith('dataHora'))
    ? 'validationError'
    : 'invalidError';
}

/**
 * Registrar una observació nova o, amb `existing`, modificar-ne una de desada (TG-204): el lloc no
 * es canvia, les fotos desades es treuen d'una en una i se n'hi poden afegir fins a 5 en total.
 */
export function useObservationViewModel(
  puntId: string,
  initialDate?: string,
  initialEventId?: string,
  existing?: RegistreObservacio,
  /** El lloc triat en registrar-ne una de nova (TG-322); en editar, el lloc no canvia. */
  kind: 'punt' | 'mirador' = 'punt',
) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [rating, setRating] = useState(existing?.valoracio ?? 0);
  // Només en registrar-ne una de nova: el PATCH encara no admet `valoracioLloc` (HU53).
  const [placeRating, setPlaceRating] = useState(0);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [savedPhotos, setSavedPhotos] = useState<FotoRegistre[]>(existing?.fotos ?? []);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [isCreated, setIsCreated] = useState(false);
  const [celebration, setCelebration] = useState<RegistreObservacioCreat | null>(null);
  const [error, setError] = useState('');
  // L'error de treure una foto desada, a part: el full de confirmació no ensenya el d'un desat.
  const [removePhotoError, setRemovePhotoError] = useState('');
  const [date, setDate] = useState(() => {
    if (existing) return new Date(existing.dataHora);
    const parsed = initialDate ? new Date(initialDate) : new Date();
    return Number.isFinite(parsed.getTime()) && parsed.getTime() <= Date.now()
      ? parsed
      : new Date();
  });
  const [pendingEventId, setPendingEventId] = useState(initialEventId ?? null);
  const [event, setEvent] = useState<Esdeveniment | null>(null);
  const [eventEdited, setEventEdited] = useState(false);
  // «Cap en concret» triat a mà: tornar al dia i l'hora desats no el desfà.
  const [noneChosen, setNoneChosen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [initialEventError, setInitialEventError] = useState<'unavailable' | 'network' | null>(
    null,
  );
  const [events, setEvents] = useState<Esdeveniment[]>([]);
  const [eventStatus, setEventStatus] = useState<'loading' | 'error' | 'ok'>('loading');
  const [eventAttempt, setEventAttempt] = useState(0);
  const created = useRef<RegistreObservacioCreat | null>(null);
  const remaining = useRef<PujadaFoto[]>([]);
  // Edició: el PATCH ja fet i la pujada de la foto nova en curs, per reprendre sense repetir res.
  const patched = useRef(false);
  const nextPhoto = useRef(0);
  const photoUpload = useRef<PujadaFoto | null>(null);
  const maxNewPhotos = MAX_FOTOS_REGISTRE - savedPhotos.length;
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

  const changeInstant = (next: Date, keepEvent = false) => {
    // Tornar al dia i al minut desats (`changeTime` posa els segons a 0) recupera la data i el
    // fenomen desats, encara que un canvi de dia l'hagi buidat abans: no s'envia ni `dataHora` ni
    // `esdevenimentId: null`. Si l'usuari ha triat «Cap en concret» o un altre fenomen, es manté.
    const saved = existing ? new Date(existing.dataHora) : null;
    const backToSaved =
      !!saved && Math.floor(next.getTime() / 60_000) === Math.floor(saved.getTime() / 60_000);
    setDate(backToSaved ? saved : next);
    if (backToSaved && !noneChosen && event === null) {
      setEvent(null);
      setPendingEventId(null);
      setInitialEventError(null);
      setEventEdited(false);
      return;
    }
    if (keepEvent) return;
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
    // En editar, corregir l'hora manté el fenomen triat: si ja no hi encaixa, el PATCH respon 422
    // (`eventWindowError`). En registrar-ne una de nova, es torna a triar com fins ara.
    changeInstant(next, !!existing);
  };

  const pick = async (camera: boolean) => {
    try {
      setError('');
      const result = await pickPhoto(camera, TIPUS_FOTO);
      if (result.status === 'canceled') return;
      if (result.status !== 'ok') {
        const keys = {
          permission: 'permission',
          type: 'photoType',
          tooLarge: 'photoTooLarge',
        } as const;
        setError(t(`observation.${keys[result.status]}`));
        return;
      }
      setPhotos((previous) =>
        previous.length < maxNewPhotos ? [...previous, result.photo] : previous,
      );
    } catch {
      setError(t('observation.photoError'));
    }
  };
  const removeSavedPhoto = async (fotoId: string) => {
    if (!existing || locked.current) return false;
    locked.current = true;
    setRemovingPhoto(true);
    setRemovePhotoError('');
    try {
      await observationsRepository.removePhoto(existing.id, fotoId);
      setSavedPhotos((previous) => previous.filter((photo) => photo.id !== fotoId));
      void queryClient.invalidateQueries({ queryKey: OBSERVATIONS_KEY });
      return true;
    } catch {
      setRemovePhotoError(t('observation.removePhotoError'));
      return false;
    } finally {
      locked.current = false;
      setRemovingPhoto(false);
    }
  };

  const saveChanges = async (observation: RegistreObservacio) => {
    if (!patched.current) {
      const changes = observationChanges(observation, { date, rating, notes, event }, eventEdited);
      if (Object.keys(changes).length) await observationsRepository.update(observation.id, changes);
      patched.current = true;
      setIsCreated(true);
    }
    while (nextPhoto.current < photos.length) {
      const photo = photos[nextPhoto.current]!;
      setUploadProgress({ current: nextPhoto.current + 1, total: photos.length });
      photoUpload.current ??= await observationsRepository.addPhoto(observation.id, photo.tipus);
      const result = await observationsRepository.upload(
        observation.id,
        photo,
        photoUpload.current,
      );
      // Esborrada mentre es pujava (des d'un altre dispositiu): l'historial i el detall no hi són.
      if (result === 'observation_deleted') {
        void queryClient.invalidateQueries({ queryKey: OBSERVATIONS_KEY });
      }
      photoUpload.current = null;
      nextPhoto.current += 1;
    }
    await queryClient.invalidateQueries({ queryKey: OBSERVATIONS_KEY });
    if (focused.current) router.back();
  };

  const save = async () => {
    if (locked.current || !rating || (!puntId && !existing) || pendingEventId || initialEventError)
      return;
    if (date.getTime() > Date.now()) {
      setError(t('observation.futureDate'));
      return;
    }
    locked.current = true;
    setSaving(true);
    setError('');
    try {
      if (existing) {
        await saveChanges(existing);
        return;
      }
      if (!created.current) {
        const result = await observationsRepository.create({
          ...(kind === 'mirador' ? { miradorId: puntId } : { puntId }),
          dataHora: date.toISOString(),
          ...(event ? { esdevenimentId: event.id } : {}),
          valoracio: rating,
          // Un mirador personal no es valora (HU53; l'API respon 400).
          ...(placeRating && kind === 'punt' ? { valoracioLloc: placeRating } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          fotos: photos.map(({ tipus }) => ({ tipus })),
        });
        created.current = result;
        setIsCreated(true);
        // La fitxa (`pointKeys.detail`, en tots els idiomes) ha de mostrar la nova mitjana del lloc
        // (HU53), encara que després falli una foto.
        if (kind === 'punt') {
          void queryClient.invalidateQueries({ queryKey: ['punts', 'detail', puntId] });
        }
        remaining.current = result.pujades;
      }
      while (remaining.current.length) {
        const upload = remaining.current[0]!;
        setUploadProgress({
          current: photos.length - remaining.current.length + 1,
          total: photos.length,
        });
        const result = await observationsRepository.upload(
          created.current.id,
          photos[upload.ordre]!,
          upload,
        );
        if (result === 'observation_deleted') {
          void queryClient.invalidateQueries({ queryKey: OBSERVATIONS_KEY });
        }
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
      const codes: Record<string, 'duplicateError' | 'limitError' | 'eventWindowError'> = {
        observation_already_exists: 'duplicateError',
        observation_limit_reached: 'limitError',
        event_outside_observation_window: 'eventWindowError',
        event_not_found: 'eventWindowError',
      };
      const key =
        error instanceof ApiError
          ? error.code === 'validation_error'
            ? validationErrorKey(error.message)
            : codes[error.code]
          : undefined;
      // El PATCH ja és desat encara que falli una foto: sense invalidar, en reobrir el formulari
      // sortirien els valors antics i un «Desa els canvis» els tornaria a enviar.
      if (patched.current) void queryClient.invalidateQueries({ queryKey: OBSERVATIONS_KEY });
      setError(
        created.current || patched.current
          ? t('observation.uploadError')
          : t(`observation.${key ?? 'saveError'}`),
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
      setNoneChosen(value === null);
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
    placeRating,
    setPlaceRating,
    notes,
    setNotes,
    photos,
    setPhotos,
    savedPhotos,
    removeSavedPhoto,
    removingPhoto,
    removePhotoError,
    clearRemovePhotoError: () => setRemovePhotoError(''),
    maxNewPhotos,
    editing: !!existing,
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
