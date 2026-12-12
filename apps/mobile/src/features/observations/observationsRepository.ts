import type {
  EsdevenimentsResponse,
  PujadaFoto,
  RegistreObservacio,
  RegistreObservacioCanvis,
  RegistreObservacioCreat,
  RegistreObservacioNou,
  ResumRegistreObservacio,
  TipusFoto,
} from '@talaia/shared';

import { apiDelete, apiGet, apiPatch, apiPost } from '@/core/api/httpClient';
import { uploadPhoto, type PickedPhoto } from '@/core/photos/photos';

export type SelectedPhoto = PickedPhoto<TipusFoto>;

export const observationsRepository = {
  list(signal?: AbortSignal): Promise<ResumRegistreObservacio[]> {
    return apiGet('/observacions', undefined, { signal });
  },
  detail(id: string, signal?: AbortSignal): Promise<RegistreObservacio> {
    return apiGet(`/observacions/${encodeURIComponent(id)}`, undefined, { signal });
  },
  events(dataHora: string, signal?: AbortSignal): Promise<EsdevenimentsResponse> {
    return apiGet('/observacions/esdeveniments-disponibles', { dataHora }, { signal });
  },
  create(observation: RegistreObservacioNou): Promise<RegistreObservacioCreat> {
    return apiPost('/observacions', observation);
  },
  /** Només els camps que canvien (TG-204). Retorna el registre sencer, com `detail`. */
  update(id: string, changes: RegistreObservacioCanvis): Promise<RegistreObservacio> {
    return apiPatch(`/observacions/${encodeURIComponent(id)}`, changes);
  },
  /** Esborra l'observació i les seves fotos (HU24, TG-205). */
  remove(id: string): Promise<void> {
    return apiDelete(`/observacions/${encodeURIComponent(id)}`);
  },
  addPhoto(id: string, tipus: TipusFoto): Promise<PujadaFoto> {
    return apiPost(`/observacions/${encodeURIComponent(id)}/fotos`, { tipus });
  },
  removePhoto(id: string, fotoId: string): Promise<void> {
    return apiDelete(`/observacions/${encodeURIComponent(id)}/fotos/${encodeURIComponent(fotoId)}`);
  },
  /**
   * Puja el fitxer i confirma la pujada a l'API (TG-205): si l'observació s'ha esborrat mentrestant,
   * l'API n'esborra el fitxer perquè no quedi orfe i respon 404.
   */
  async upload(id: string, photo: SelectedPhoto, upload: PujadaFoto): Promise<void> {
    await uploadPhoto('observacions', photo, upload);
    await apiPost<void>(
      `/observacions/${encodeURIComponent(id)}/fotos/${encodeURIComponent(upload.fotoId)}/pujada`,
    );
  },
};
