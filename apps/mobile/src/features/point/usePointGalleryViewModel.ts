import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePointGalleryQuery } from './pointPhotosRepository';

export type GalleryPhoto = {
  id: string;
  uri: string;
  /** `expo-image` desa la foto amb l'id: una URL signada nova no la torna a baixar. */
  cacheKey: string;
  label: string;
};

export type GalleryStatus = 'loading' | 'error' | 'empty' | 'ready';

/**
 * Galeria de les fotos aprovades de la fitxa (TG-219, HU31): miniatures i visor a pantalla
 * completa. Les URL signades caduquen en 1 h; si una imatge no carrega, torna a demanar la llista
 * una sola vegada per resposta, perquè una foto que falla per un altre motiu no faci un bucle.
 */
export function usePointGalleryViewModel(pointId: string) {
  const { t, i18n } = useTranslation();
  const query = usePointGalleryQuery(pointId);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const refreshedAt = useRef<number | null>(null);
  const language = i18n.resolvedLanguage ?? 'ca';
  // Es llegeix en pintar: si només es llegís dins del callback, el component no se'n subscriuria.
  const { dataUpdatedAt } = query;

  const photos = useMemo<GalleryPhoto[]>(() => {
    const items = query.data ?? [];
    const date = new Intl.DateTimeFormat(language, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Europe/Madrid',
    });
    return items.map((foto, index) => ({
      id: foto.id,
      uri: foto.url,
      cacheKey: foto.id,
      label: t('pointGallery.photo', {
        number: index + 1,
        total: items.length,
        date: date.format(new Date(foto.dataCreacio)),
      }),
    }));
  }, [query.data, language, t]);

  // Amb fotos ja carregades, un error en tornar-les a demanar no les amaga.
  const status: GalleryStatus =
    query.data === undefined
      ? query.isError
        ? 'error'
        : 'loading'
      : photos.length === 0
        ? 'empty'
        : 'ready';

  // Si la llista nova té menys fotos, el visor no es queda en una posició que ja no hi és.
  const index = openIndex === null ? null : Math.min(openIndex, photos.length - 1);
  const viewerIndex = index !== null && index >= 0 ? index : null;

  const onImageError = () => {
    if (refreshedAt.current === dataUpdatedAt) return;
    refreshedAt.current = dataUpdatedAt;
    void query.refetch();
  };

  return {
    status,
    photos,
    viewerIndex,
    open: (at: number) => setOpenIndex(at),
    close: () => setOpenIndex(null),
    show: (at: number) => setOpenIndex(Math.max(0, Math.min(at, photos.length - 1))),
    retry: () => void query.refetch(),
    onImageError,
    labels: {
      loading: t('pointGallery.loading'),
      empty: t('pointGallery.empty'),
      error: t('pointGallery.error'),
      retry: t('pointGallery.retry'),
      openHint: t('pointGallery.openHint'),
      close: t('pointGallery.close'),
      previous: t('pointGallery.previous'),
      next: t('pointGallery.next'),
      position:
        viewerIndex === null
          ? ''
          : t('pointGallery.position', { number: viewerIndex + 1, total: photos.length }),
    },
  };
}
