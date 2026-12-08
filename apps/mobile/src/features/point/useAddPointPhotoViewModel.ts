import {
  MAX_FOTOS_PENDENTS,
  MAX_FOTOS_PUNT,
  TIPUS_FOTO_PUNT,
  type PujadaFotoPunt,
} from '@talaia/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/core/api/httpClient';
import { pickPhoto, storageStatus, UPLOAD_TOKEN_TTL_MS } from '@/core/photos/photos';
import { useAuthState } from '@/features/auth/AuthProvider';

import { pointPhotosRepository, type PointPhoto } from './pointPhotosRepository';

type Status = 'idle' | 'sending' | 'sent' | 'error';

/** Una pujada reservada a l'API que encara no ha arribat a Storage. */
type Pending = { photo: PointPhoto; upload: PujadaFotoPunt; requestedAt: number };

/**
 * «Afegeix una foto» de la fitxa (TG-217, HU30): tria la foto, en demana la pujada a l'API i la
 * puja a Storage. Queda pendent de moderació. Un reintent reaprofita la pujada reservada mentre el
 * token és vàlid, i en demana una de nova quan ha caducat.
 */
export function useAddPointPhotoViewModel(pointId: string, now: () => number = Date.now) {
  const { t } = useTranslation();
  const { user } = useAuthState();
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [canRetry, setCanRetry] = useState(false);
  const pending = useRef<Pending | null>(null);
  const failedPhoto = useRef<PointPhoto | null>(null);
  const locked = useRef(false);

  /** El missatge d'una pujada fallida i si té sentit tornar-la a provar amb la mateixa foto. */
  const failure = (cause: unknown): [string, boolean] => {
    const storage = storageStatus(cause);
    if (storage === 413) return [t('pointPhotos.photoTooLarge'), false];
    if (storage === 415) return [t('pointPhotos.photoType'), false];
    if (!(cause instanceof ApiError) || cause.status >= 500) {
      return [t(pending.current ? 'pointPhotos.uploadError' : 'pointPhotos.sendError'), true];
    }
    // Un 4xx de l'API: tornar a enviar el mateix no canviaria la resposta.
    if (cause.code === 'photo_limit_reached') {
      return [t('pointPhotos.limitPoint', { count: MAX_FOTOS_PUNT }), false];
    }
    if (cause.code === 'pending_photo_limit_reached') {
      return [t('pointPhotos.limitPending', { count: MAX_FOTOS_PENDENTS }), false];
    }
    if (cause.code === 'punt_not_found') return [t('pointPhotos.pointUnavailable'), false];
    // 401, o 404 `profile_not_found`: tornar a entrar refà la sessió i el perfil.
    if (cause.status === 401 || cause.code === 'profile_not_found') {
      return [t('pointPhotos.login'), false];
    }
    return [t('pointPhotos.sendError'), false];
  };

  const send = async (photo: PointPhoto) => {
    if (locked.current) return;
    locked.current = true;
    setStatus('sending');
    setError('');
    setCanRetry(false);
    try {
      const reusable =
        pending.current?.photo === photo &&
        now() - pending.current.requestedAt < UPLOAD_TOKEN_TTL_MS;
      if (!reusable) {
        pending.current = null;
        const upload = await pointPhotosRepository.requestUpload(pointId, photo.tipus);
        pending.current = { photo, upload, requestedAt: now() };
      }
      await pointPhotosRepository.upload(photo, pending.current!.upload);
      pending.current = null;
      failedPhoto.current = null;
      setStatus('sent');
    } catch (cause) {
      const [message, retryable] = failure(cause);
      failedPhoto.current = retryable ? photo : null;
      setCanRetry(retryable);
      setError(message);
      setStatus('error');
    } finally {
      locked.current = false;
    }
  };

  const add = async (camera: boolean) => {
    if (!user || locked.current) return;
    try {
      const result = await pickPhoto(camera, TIPUS_FOTO_PUNT);
      // Cancel·lar deixa l'error i el reintent d'abans tal com eren.
      if (result.status === 'canceled') return;
      setCanRetry(false);
      if (result.status !== 'ok') {
        const keys = {
          permission: 'pointPhotos.permission',
          type: 'pointPhotos.photoType',
          tooLarge: 'pointPhotos.photoTooLarge',
        } as const;
        setError(t(keys[result.status]));
        setStatus('error');
        return;
      }
      await send(result.photo);
    } catch {
      setCanRetry(false);
      setError(t('pointPhotos.photoError'));
      setStatus('error');
    }
  };

  return {
    title: t('pointPhotos.title'),
    addLabel: t('pointPhotos.add'),
    sourceLabels: {
      title: t('pointPhotos.add'),
      camera: t('pointPhotos.camera'),
      gallery: t('pointPhotos.gallery'),
      cancel: t('pointPhotos.cancel'),
    },
    signedIn: user !== null,
    disabled: !user || status === 'sending',
    hint: user ? t('pointPhotos.moderationHint') : t('pointPhotos.login'),
    sending: status === 'sending',
    sendingLabel: t('pointPhotos.sending'),
    sent: status === 'sent',
    sentMessage: t('pointPhotos.sent'),
    error: status === 'error' ? error : '',
    canRetry: status === 'error' && canRetry,
    retryLabel: t('pointPhotos.retry'),
    add,
    retry: () => (failedPhoto.current ? send(failedPhoto.current) : Promise.resolve()),
  };
}
