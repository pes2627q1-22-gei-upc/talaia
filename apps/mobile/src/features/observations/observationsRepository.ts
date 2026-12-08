import type {
  EsdevenimentsResponse,
  PujadaFoto,
  RegistreObservacio,
  RegistreObservacioCreat,
  RegistreObservacioNou,
  ResumRegistreObservacio,
  TipusFoto,
} from '@talaia/shared';

import { apiGet, apiPost } from '@/core/api/httpClient';
import { getAuthClient } from '@/core/auth/supabase';

export type SelectedPhoto = { uri: string; tipus: TipusFoto };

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
  async upload(photo: SelectedPhoto, upload: PujadaFoto): Promise<void> {
    const client = getAuthClient();
    if (!client) throw new Error('Storage unavailable');
    const response = await fetch(photo.uri);
    if (!response.ok) throw new Error('Photo unavailable');
    const data = await response.arrayBuffer();
    const { error } = await client.storage
      .from('observacions')
      .uploadToSignedUrl(upload.path, upload.token, data, { contentType: photo.tipus });
    if (error) throw error;
  },
};
