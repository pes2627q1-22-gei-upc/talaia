import type { FotoPunt, PujadaFotoPunt, TipusFotoPunt } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';

import { apiGet, apiPost } from '@/core/api/httpClient';
import { uploadPhoto, type PickedPhoto } from '@/core/photos/photos';

export type PointPhoto = PickedPhoto<TipusFotoPunt>;

/** Fotos que l'usuari afegeix a un punt, pendents de moderació (HU30, ADR-0039). */
export const pointPhotosRepository = {
  /** Fotos aprovades del punt, la més nova primer (HU31, TG-218). Les URL signades valen 1 h. */
  list(puntId: string, signal?: AbortSignal): Promise<FotoPunt[]> {
    return apiGet<FotoPunt[]>(`/punts/${encodeURIComponent(puntId)}/fotos`, undefined, { signal });
  },
  /** Reserva una posició i retorna la URL signada de pujada (val 2 h). */
  requestUpload(puntId: string, tipus: TipusFotoPunt): Promise<PujadaFotoPunt> {
    return apiPost<PujadaFotoPunt>(`/punts/${encodeURIComponent(puntId)}/fotos`, { tipus });
  },
  upload(photo: PointPhoto, upload: PujadaFotoPunt): Promise<void> {
    return uploadPhoto('fotos-punts', photo, upload);
  },
};

/**
 * Les URL de la galeria valen 1 h: passats 45 min es tornen a demanar en obrir la fitxa, i la
 * galeria també ho fa si una imatge no carrega (`usePointGalleryViewModel`).
 */
export const GALLERY_STALE_MS = 45 * 60_000;

export const pointGalleryKey = (puntId: string) => ['fotos-punt', puntId] as const;

export function usePointGalleryQuery(puntId: string) {
  return useQuery({
    queryKey: pointGalleryKey(puntId),
    queryFn: ({ signal }) => pointPhotosRepository.list(puntId, signal),
    staleTime: GALLERY_STALE_MS,
  });
}
