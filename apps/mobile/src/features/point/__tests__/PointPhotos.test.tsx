import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { pickPhoto } from '@/core/photos/photos';
import { useAuthState } from '@/features/auth/AuthProvider';

import { pointPhotosRepository } from '../pointPhotosRepository';
import { PointPhotos } from '../PointPhotos';

jest.mock('@/shared/ui/Sheet', () => ({
  // Sense animació: `onClosed` arriba quan el full deixa de ser visible.
  Sheet: ({
    visible,
    children,
    onClosed,
  }: {
    visible: boolean;
    children: React.ReactNode;
    onClosed?: () => void;
  }) => {
    const { useEffect, useRef } = jest.requireActual('react');
    const wasVisible = useRef(visible);
    useEffect(() => {
      if (wasVisible.current && !visible) onClosed?.();
      wasVisible.current = visible;
    }, [visible, onClosed]);
    return visible ? children : null;
  },
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuthState: jest.fn() }));
jest.mock('@/core/photos/photos', () => ({
  ...jest.requireActual('@/core/photos/photos'),
  pickPhoto: jest.fn(),
}));
// La galeria (TG-219) té els seus tests: aquí només el quadrat «Afegeix una foto», que hi va a dins.
jest.mock('../PointGallery', () => ({
  PointGallery: ({ addTile }: { addTile: ReactElement }) => addTile,
}));
jest.mock('../pointPhotosRepository', () => ({
  pointPhotosRepository: { requestUpload: jest.fn(), upload: jest.fn() },
}));

const photo = { uri: 'file://foto.jpg', tipus: 'image/jpeg' as const };

function signIn(user: { id: string } | null) {
  jest.mocked(useAuthState).mockReturnValue({ user } as ReturnType<typeof useAuthState>);
}

/** «Afegeix una foto» → «Galeria» al full. */
async function chooseGallery() {
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix una foto' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Galeria' }));
}

beforeEach(async () => {
  await i18n.changeLanguage('ca');
  signIn({ id: 'u' });
  jest.mocked(pickPhoto).mockResolvedValue({ status: 'ok', photo });
  jest.mocked(pointPhotosRepository.requestUpload).mockResolvedValue({} as never);
  jest.mocked(pointPhotosRepository.upload).mockResolvedValue();
});

test('diu que les fotos no es veuen fins que s’aproven i confirma l’enviament', async () => {
  await render(<PointPhotos pointId="punt" />);
  expect(screen.getByRole('header', { name: 'Fotos' })).toBeOnTheScreen();
  expect(
    screen.getByText('Les fotos que hi afegeixes no les veu ningú fins que s’aproven.'),
  ).toBeOnTheScreen();
  await chooseGallery();
  expect(screen.getByText('Foto enviada. Sortirà a la fitxa quan s’aprovi.')).toBeOnTheScreen();
});

test('sense sessió, el botó està desactivat i demana iniciar la sessió', async () => {
  signIn(null);
  await render(<PointPhotos pointId="punt" />);
  expect(screen.getByRole('button', { name: 'Afegeix una foto' })).toBeDisabled();
  expect(screen.getByText('Inicia la sessió per afegir fotos.')).toBeOnTheScreen();
});

test('el límit de fotos es diu sense oferir de tornar-ho a provar', async () => {
  jest
    .mocked(pointPhotosRepository.requestUpload)
    .mockRejectedValueOnce(new ApiError(409, 'photo_limit_reached', ''));
  await render(<PointPhotos pointId="punt" />);
  await chooseGallery();
  expect(screen.getByRole('alert')).toHaveTextContent('Ja has afegit 5 fotos a aquest punt.');
  expect(screen.queryByRole('button', { name: 'Torna-ho a provar' })).toBeNull();
});

test('una pujada fallida es pot tornar a provar', async () => {
  jest.mocked(pointPhotosRepository.upload).mockRejectedValueOnce(new Error('xarxa'));
  await render(<PointPhotos pointId="punt" />);
  await chooseGallery();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'No s’ha pogut pujar la foto. Torna-ho a provar.',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(screen.getByText('Foto enviada. Sortirà a la fitxa quan s’aprovi.')).toBeOnTheScreen();
});

test('a iOS, VoiceOver anuncia que la foto s’ha enviat', async () => {
  const platform = Platform.OS;
  Platform.OS = 'ios';
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await render(<PointPhotos pointId="punt" />);
  await chooseGallery();
  expect(announce).toHaveBeenCalledWith('Foto enviada. Sortirà a la fitxa quan s’aprovi.');
  announce.mockRestore();
  Platform.OS = platform;
});
