import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { pickPhoto } from '@/core/photos/photos';
import { useAuthState } from '@/features/auth/AuthProvider';

import { pointPhotosRepository } from '../pointPhotosRepository';
import { PointPhotos } from '../PointPhotos';

jest.mock('@/features/auth/AuthProvider', () => ({ useAuthState: jest.fn() }));
jest.mock('@/core/photos/photos', () => ({
  ...jest.requireActual('@/core/photos/photos'),
  pickPhoto: jest.fn(),
}));
// La galeria (TG-219) té els seus tests: aquí només «Afegeix una foto».
jest.mock('../PointGallery', () => ({ PointGallery: () => null }));
jest.mock('../pointPhotosRepository', () => ({
  pointPhotosRepository: { requestUpload: jest.fn(), upload: jest.fn() },
}));

const photo = { uri: 'file://foto.jpg', tipus: 'image/jpeg' as const };

function signIn(user: { id: string } | null) {
  jest.mocked(useAuthState).mockReturnValue({ user } as ReturnType<typeof useAuthState>);
}

/** Tria «Galeria» al diàleg d'Android. */
async function chooseGallery() {
  const alert = jest.spyOn(Alert, 'alert');
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix una foto' }));
  const buttons = alert.mock.calls.at(-1)![2]!;
  await act(async () => buttons.find((button) => button.text === 'Galeria')!.onPress!());
}

const platform = Platform.OS;
afterAll(() => {
  Platform.OS = platform;
});

beforeEach(async () => {
  // El diàleg d'Android (`Alert`); a iOS és un full d'accions natiu que Jest no té.
  Platform.OS = 'android';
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
