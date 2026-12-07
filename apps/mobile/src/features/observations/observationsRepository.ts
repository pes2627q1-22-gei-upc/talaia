import type {
  EsdevenimentsResponse,
  PujadaFoto,
  RegistreObservacioCreat,
  RegistreObservacioNou,
  TipusFoto,
} from '@talaia/shared';

import { apiGet, apiPost } from '@/core/api/httpClient';
import { uploadPhoto, type PickedPhoto } from '@/core/photos/photos';

export type SelectedPhoto = PickedPhoto<TipusFoto>;

export const observationsRepository = {
  events(dataHora: string, signal?: AbortSignal): Promise<EsdevenimentsResponse> {
    return apiGet('/observacions/esdeveniments-disponibles', { dataHora }, { signal });
  },
  create(observation: RegistreObservacioNou): Promise<RegistreObservacioCreat> {
    return apiPost('/observacions', observation);
  },
  upload(photo: SelectedPhoto, upload: PujadaFoto): Promise<void> {
    return uploadPhoto('observacions', photo, upload);
  },
};
