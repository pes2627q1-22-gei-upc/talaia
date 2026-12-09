import type { PujadaFotoPunt, TipusFotoPunt } from '@talaia/shared';

import { apiPost } from '@/core/api/httpClient';
import { uploadPhoto, type PickedPhoto } from '@/core/photos/photos';

export type PointPhoto = PickedPhoto<TipusFotoPunt>;

/** Fotos que l'usuari afegeix a un punt, pendents de moderació (HU30, ADR-0039). */
export const pointPhotosRepository = {
  /** Reserva una posició i retorna la URL signada de pujada (val 2 h). */
  requestUpload(puntId: string, tipus: TipusFotoPunt): Promise<PujadaFotoPunt> {
    return apiPost<PujadaFotoPunt>(`/punts/${encodeURIComponent(puntId)}/fotos`, { tipus });
  },
  upload(photo: PointPhoto, upload: PujadaFotoPunt): Promise<void> {
    return uploadPhoto('fotos-punts', photo, upload);
  },
};
