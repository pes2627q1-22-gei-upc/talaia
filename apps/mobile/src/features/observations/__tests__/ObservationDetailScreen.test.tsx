import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useEventQuery } from '@/features/event/eventRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { ObservationDetailScreen } from '../ObservationDetailScreen';
import { EditObservationScreen } from '../ObservationScreen';
import { observationsRepository } from '../observationsRepository';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    canDismiss: jest.fn(() => true),
    replace: jest.fn(),
    push: jest.fn(),
  },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/features/auth/useAuthViewModel', () => ({ useAuthViewModel: jest.fn() }));
jest.mock('@/features/event/eventRepository', () => ({ useEventQuery: jest.fn() }));
jest.mock('../observationsRepository', () => ({
  observationsRepository: { detail: jest.fn(), remove: jest.fn() },
}));

async function show(screenElement = <ObservationDetailScreen id="one" />) {
  const QueryWrapper = createQueryWrapper();
  const tree = (element: React.ReactElement) => (
    <QueryWrapper>
      <ThemeProvider name="normal">
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 568 },
            insets: { top: 20, left: 0, right: 0, bottom: 0 },
          }}
        >
          {element}
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>
  );
  const view = await render(tree(screenElement));
  // Torna a pintar dins del mateix QueryClient (no es perd la memòria cau).
  return { ...view, rerenderIn: (element: React.ReactElement) => view.rerender(tree(element)) };
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest
    .mocked(useAuthViewModel)
    .mockReturnValue({ user: { id: 'user' } } as ReturnType<typeof useAuthViewModel>);
  await i18n.changeLanguage('ca');
});

it('mostra les dades, el fenomen, la nota i les fotos privades', async () => {
  jest.mocked(observationsRepository.detail).mockResolvedValue({
    id: 'one',
    punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
    esdevenimentId: 'geminides',
    dataHora: '2026-12-13T21:00:00Z',
    valoracio: 4,
    notes: 'Cel ben clar',
    fotos: [
      { id: 'f', url: 'https://example.com/photo', ordre: 0 },
      { id: 'g', url: null, ordre: 1 },
      { id: 'h', url: 'https://example.com/photo2', ordre: 2 },
    ],
  } as never);
  jest
    .mocked(useEventQuery)
    .mockReturnValue({ data: { nom: 'Gemínides', tipus: 'pluja_estels' } } as never);
  await show();
  expect(await screen.findByRole('header', { name: 'Montsec' })).toBeOnTheScreen();
  expect(screen.getByText('Àger')).toBeOnTheScreen();
  expect(screen.getByText('Gemínides')).toBeOnTheScreen();
  expect(screen.getByText("pluja d'estels")).toBeOnTheScreen();
  expect(screen.getByText('Cel ben clar')).toBeOnTheScreen();
  expect(screen.getByLabelText('4 de 5 estrelles')).toBeOnTheScreen();
  expect(screen.getByLabelText('Mostra la foto 1')).toBeOnTheScreen();
  expect(screen.getByText('Foto no disponible')).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText('Mostra la foto 1'));
  expect(screen.getByText('1 / 2')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Següent'));
  expect(screen.getByText('2 / 2')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Anterior'));
  expect(screen.getByText('1 / 2')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Tanca'));
});

it('permet tornar-ho a provar si la consulta falla', async () => {
  jest.mocked(observationsRepository.detail).mockRejectedValue(new Error('offline'));
  await show();
  expect(await screen.findByText('No s’ha pogut carregar l’observació')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Torna-ho a provar' })).toBeOnTheScreen();
});

it('«Edita» obre el formulari amb l’observació (TG-204)', async () => {
  jest.mocked(observationsRepository.detail).mockResolvedValue({
    id: 'one',
    punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: null,
    dataHora: '2026-12-13T21:00:00Z',
    valoracio: 4,
    notes: null,
    fotos: [],
  } as never);
  await show();
  await fireEvent.press(await screen.findByRole('button', { name: 'Edita' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/observacio', params: { id: 'one' } });
});

it('mentre carrega no ensenya «Edita»', async () => {
  jest.mocked(observationsRepository.detail).mockReturnValue(new Promise(() => {}));
  await show();
  expect(screen.queryByRole('button', { name: 'Edita' })).toBeNull();
});

it('el formulari d’edició espera el registre i el nom del fenomen', async () => {
  jest.mocked(observationsRepository.detail).mockResolvedValue({
    id: 'one',
    punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: 'geminides',
    dataHora: '2026-12-13T21:00:00Z',
    valoracio: 4,
    notes: null,
    fotos: [],
  } as never);
  jest.mocked(useEventQuery).mockReturnValue({
    isPending: false,
    data: { nom: 'Gemínides', tipus: 'pluja_estels' },
  } as never);
  await show(<EditObservationScreen id="one" />);
  expect(await screen.findByLabelText('Lloc: Montsec')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Fenomen (opcional): Gemínides' })).toBeOnTheScreen();
  expect(useEventQuery).toHaveBeenLastCalledWith('geminides', 'ca', true);
});

it.each([
  ['ca', 'Fenomen (opcional): Fenomen no disponible'],
  ['es', 'Fenómeno (opcional): Fenómeno no disponible'],
  ['en', 'Phenomenon (optional): Phenomenon not available'],
])(
  '%s: si el fenomen desat no es pot carregar, ho diu en lloc de «Cap en concret»',
  async (lng, name) => {
    await i18n.changeLanguage(lng);
    jest.mocked(observationsRepository.detail).mockResolvedValue({
      id: 'one',
      punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
      mirador: null,
      esdevenimentId: 'geminides',
      dataHora: '2026-12-13T21:00:00Z',
      valoracio: 4,
      notes: null,
      fotos: [],
    } as never);
    jest.mocked(useEventQuery).mockReturnValue({
      isPending: false,
      isError: true,
      data: undefined,
    } as never);
    await show(<EditObservationScreen id="one" />);
    expect(await screen.findByRole('button', { name })).toBeOnTheScreen();
  },
);

it('un cop ensenyat, el formulari no torna a l’esquelet si el fenomen nou encara carrega', async () => {
  jest.mocked(observationsRepository.detail).mockResolvedValue({
    id: 'one',
    punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: 'geminides',
    dataHora: '2026-12-13T21:00:00Z',
    valoracio: 4,
    notes: null,
    fotos: [],
  } as never);
  jest.mocked(useEventQuery).mockReturnValue({
    isPending: false,
    data: { nom: 'Gemínides', tipus: 'pluja_estels' },
  } as never);
  const view = await show(<EditObservationScreen id="one" />);
  expect(await screen.findByLabelText('Lloc: Montsec')).toBeOnTheScreen();
  // Després d'un desat, el detall nou porta un altre fenomen, que encara es carrega.
  jest.mocked(useEventQuery).mockReturnValue({ isPending: true, data: undefined } as never);
  await view.rerenderIn(<EditObservationScreen id="one" />);
  expect(screen.getByLabelText('Lloc: Montsec')).toBeOnTheScreen();
});

describe('«Esborra l’observació» (HU24, TG-205)', () => {
  const OBSERVACIO = {
    id: 'one',
    punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: null,
    dataHora: '2026-12-13T21:00:00Z',
    valoracio: 4,
    notes: null,
    fotos: [],
  };

  it('demana confirmació en un full i, en confirmar, esborra i torna enrere', async () => {
    jest.mocked(observationsRepository.detail).mockResolvedValue(OBSERVACIO as never);
    jest.mocked(observationsRepository.remove).mockResolvedValue(undefined);
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Esborra l’observació' }));
    expect(screen.getByText('Vols esborrar l’observació?')).toBeOnTheScreen();
    expect(screen.getByText(/No es pot desfer/)).toBeOnTheScreen();
    expect(observationsRepository.remove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Esborra' }));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(observationsRepository.remove).toHaveBeenCalledWith('one');
  });

  it('«Cancel·la» tanca el full sense esborrar', async () => {
    jest.mocked(observationsRepository.detail).mockResolvedValue(OBSERVACIO as never);
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Esborra l’observació' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'Cancel·la' }).at(-1)!);
    await waitFor(() => expect(screen.queryByText('Vols esborrar l’observació?')).toBeNull());
    expect(observationsRepository.remove).not.toHaveBeenCalled();
  });

  it('si falla, l’error surt al full com una alerta', async () => {
    jest.mocked(observationsRepository.detail).mockResolvedValue(OBSERVACIO as never);
    jest.mocked(observationsRepository.remove).mockRejectedValue(new Error('offline'));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Esborra l’observació' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Esborra' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No s’ha pogut esborrar l’observació. Comprova la connexió i torna-ho a provar.',
    );
    expect(screen.getByText('Vols esborrar l’observació?')).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('mentre carrega no ensenya «Esborra l’observació»', async () => {
    jest.mocked(observationsRepository.detail).mockReturnValue(new Promise(() => {}));
    await show();
    expect(screen.queryByRole('button', { name: 'Esborra l’observació' })).toBeNull();
  });
});
