import type { FotoPunt } from '@talaia/shared';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { pointPhotosRepository } from '../pointPhotosRepository';
import { usePointGalleryViewModel } from '../usePointGalleryViewModel';

const fotos: FotoPunt[] = [
  { id: 'a', url: 'https://storage/a.jpg?token=1', dataCreacio: '2026-12-03T20:00:00Z' },
  { id: 'b', url: 'https://storage/b.jpg?token=1', dataCreacio: '2026-11-28T21:30:00Z' },
];

const list = jest.spyOn(pointPhotosRepository, 'list');

beforeEach(async () => {
  list.mockReset();
  await i18n.changeLanguage('ca');
});

async function renderGallery(now?: () => number) {
  const hook = await renderHook(() => usePointGalleryViewModel('punt', now), {
    wrapper: createQueryWrapper(),
  });
  return hook.result;
}

test('mentre carrega està en «loading» i després dona les fotos amb una etiqueta accessible', async () => {
  list.mockResolvedValue(fotos);
  const result = await renderGallery();
  expect(result.current.status).toBe('loading');
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(list).toHaveBeenCalledWith('punt', expect.anything());
  expect(result.current.photos).toEqual([
    {
      id: 'a',
      uri: fotos[0]!.url,
      cacheKey: 'a',
      label: 'Foto 1 de 2, del 3 de desembre del 2026',
    },
    expect.objectContaining({ id: 'b', label: 'Foto 2 de 2, del 28 de novembre del 2026' }),
  ]);
});

test('sense fotos aprovades, l’estat és buit', async () => {
  list.mockResolvedValue([]);
  const result = await renderGallery();
  await waitFor(() => expect(result.current.status).toBe('empty'));
  expect(result.current.labels.empty).toBe('Encara no hi ha cap foto d’aquest punt.');
});

test('si la llista falla, mostra l’error i «Torna-ho a provar» la torna a demanar', async () => {
  list.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(fotos);
  const result = await renderGallery();
  await waitFor(() => expect(result.current.status).toBe('error'));
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(list).toHaveBeenCalledTimes(2);
});

test('obre el visor, en diu la posició i no passa de l’última foto', async () => {
  list.mockResolvedValue(fotos);
  const result = await renderGallery();
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.viewerIndex).toBeNull();
  await act(async () => result.current.open(1));
  expect(result.current.viewerIndex).toBe(1);
  expect(result.current.labels.position).toBe('2 de 2');
  await act(async () => result.current.show(5));
  expect(result.current.viewerIndex).toBe(1);
  await act(async () => result.current.close());
  expect(result.current.viewerIndex).toBeNull();
});

test('una imatge que no carrega (URL caducada) torna a demanar la llista una sola vegada', async () => {
  const fresh = fotos.map((foto) => ({ ...foto, url: foto.url.replace('token=1', 'token=2') }));
  list.mockResolvedValueOnce(fotos).mockResolvedValue(fresh);
  const result = await renderGallery();
  await waitFor(() => expect(result.current.status).toBe('ready'));

  // Totes les URL caduquen alhora: les dues fotos fallen, però només es demana la llista un cop.
  await act(async () => {
    result.current.onImageError('a');
    result.current.onImageError('b');
  });
  await waitFor(() => expect(result.current.photos[0]!.uri).toBe(fresh[0]!.url));
  expect(list).toHaveBeenCalledTimes(2);
  // La clau de la memòria cau no canvia: la foto ja baixada no es torna a baixar.
  expect(result.current.photos[0]!.cacheKey).toBe('a');
});

test('una foto que continua fallant amb la llista nova no la torna a demanar (sense bucle)', async () => {
  let time = 0;
  // Cada resposta porta URL signades noves, com l'API.
  list.mockImplementation(async () =>
    fotos.map((foto) => ({ ...foto, url: `${foto.url}&v=${list.mock.calls.length}` })),
  );
  const result = await renderGallery(() => time);
  await waitFor(() => expect(result.current.status).toBe('ready'));

  // La foto «a» falla i fa demanar la llista; amb les URL noves torna a fallar (el fitxer no es pot
  // llegir), i ja no es torna a demanar.
  await act(async () => result.current.onImageError('a'));
  await waitFor(() => expect(result.current.photos[0]!.uri).toMatch(/v=2$/));
  for (let attempt = 0; attempt < 3; attempt++) {
    time += 60_000;
    await act(async () => result.current.onImageError('a'));
  }
  expect(list).toHaveBeenCalledTimes(2);

  // Una altra foto que falla (la seva URL ha caducat) sí que la torna a demanar.
  await act(async () => result.current.onImageError('b'));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(3));

  // Passats 45 min, la URL de la foto «a» pot haver caducat de debò: es torna a provar un cop.
  await waitFor(() => expect(result.current.photos[0]!.uri).toMatch(/v=3$/));
  time += 45 * 60_000;
  await act(async () => result.current.onImageError('a'));
  await waitFor(() => expect(list).toHaveBeenCalledTimes(4));
});

test('si la llista nova té menys fotos, el visor es queda a l’última', async () => {
  list.mockResolvedValueOnce(fotos).mockResolvedValue([fotos[0]!]);
  const result = await renderGallery();
  await waitFor(() => expect(result.current.status).toBe('ready'));
  await act(async () => result.current.open(1));
  await act(async () => result.current.retry());
  await waitFor(() => expect(result.current.photos).toHaveLength(1));
  expect(result.current.viewerIndex).toBe(0);
});
