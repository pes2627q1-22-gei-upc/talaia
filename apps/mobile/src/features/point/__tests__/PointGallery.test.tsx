import type { FotoPunt } from '@talaia/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable } from 'react-native';

import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { PointGallery } from '../PointGallery';
import { pointPhotosRepository } from '../pointPhotosRepository';

const fotos: FotoPunt[] = [
  { id: 'a', url: 'https://storage/a.jpg', dataCreacio: '2026-12-03T20:00:00Z' },
  { id: 'b', url: 'https://storage/b.jpg', dataCreacio: '2026-11-28T21:30:00Z' },
];

const list = jest.spyOn(pointPhotosRepository, 'list');

beforeEach(async () => {
  list.mockReset();
  await i18n.changeLanguage('ca');
});

function renderGallery() {
  const addTile = <Pressable accessibilityRole="button" accessibilityLabel="Afegeix una foto" />;
  return render(<PointGallery pointId="punt" addTile={addTile} />, {
    wrapper: createQueryWrapper(),
  });
}

test('ensenya l’esquelet i després les miniatures amb etiqueta', async () => {
  list.mockResolvedValue(fotos);
  await renderGallery();
  expect(screen.getByLabelText('Carregant les fotos…')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Afegeix una foto' })).toBeOnTheScreen();
  expect(
    await screen.findByRole('imagebutton', { name: 'Foto 1 de 2, del 3 de desembre del 2026' }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole('imagebutton', { name: 'Foto 2 de 2, del 28 de novembre del 2026' }),
  ).toBeOnTheScreen();
  // El quadrat d'afegir és al final de la fila.
  expect(screen.getByRole('button', { name: 'Afegeix una foto' })).toBeOnTheScreen();
});

test('sense fotos aprovades, ho diu i continua oferint el quadrat d’afegir-ne', async () => {
  list.mockResolvedValue([]);
  await renderGallery();
  expect(await screen.findByText('Encara no hi ha cap foto d’aquest punt.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Afegeix una foto' })).toBeOnTheScreen();
});

test('si falla, avisa i permet tornar-ho a provar', async () => {
  list.mockRejectedValueOnce(new Error('503')).mockResolvedValueOnce(fotos);
  await renderGallery();
  expect(await screen.findByText('No s’han pogut carregar les fotos.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findAllByRole('imagebutton')).toHaveLength(2);
});

test('tocar una miniatura obre la foto gran, amb la posició i els botons per passar-les', async () => {
  list.mockResolvedValue(fotos);
  await renderGallery();
  await fireEvent.press(
    await screen.findByRole('imagebutton', { name: 'Foto 1 de 2, del 3 de desembre del 2026' }),
  );
  expect(screen.getByText('1 de 2')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Següent' }));
  expect(screen.getByText('2 de 2')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Següent' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
  expect(screen.queryByText('2 de 2')).toBeNull();
});
