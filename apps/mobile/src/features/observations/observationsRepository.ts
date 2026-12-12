import type {
  EsdevenimentsResponse,
  MiradorPersonal,
  PujadaFoto,
  RegistreObservacio,
  RegistreObservacioCreat,
  RegistreObservacioNou,
  ResumRegistreObservacio,
  TipusFoto,
} from '@talaia/shared';

import { apiGet, apiPost } from '@/core/api/httpClient';
import { uploadPhoto, type PickedPhoto } from '@/core/photos/photos';

export type SelectedPhoto = PickedPhoto<TipusFoto>;

export const observationsRepository = {
  miradors(signal?: AbortSignal): Promise<MiradorPersonal[]> {
    return apiGet('/perfil/miradors', undefined, { signal });
  },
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
  upload(photo: SelectedPhoto, upload: PujadaFoto): Promise<void> {
    return uploadPhoto('observacions', photo, upload);
  },
};
