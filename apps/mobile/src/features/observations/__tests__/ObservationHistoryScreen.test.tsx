import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { achievementsRepository } from '@/features/achievements/achievementsRepository';
import { useEventQuery } from '@/features/event/eventRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { ObservationHistoryScreen } from '../ObservationHistoryScreen';
import { observationsRepository } from '../observationsRepository';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: jest.fn(),
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('@/features/event/eventRepository', () => ({ useEventQuery: jest.fn() }));
jest.mock('@/features/auth/useAuthViewModel', () => ({ useAuthViewModel: jest.fn() }));
jest.mock('@/features/achievements/achievementsRepository', () => ({
  ...jest.requireActual('@/features/achievements/achievementsRepository'),
  achievementsRepository: { trophies: jest.fn(), badges: jest.fn() },
}));
jest.mock('../observationsRepository', () => ({ observationsRepository: { list: jest.fn() } }));

async function show(history = false) {
  const QueryWrapper = createQueryWrapper();
  return render(
    <QueryWrapper>
      <ThemeProvider name="normal">
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 568 },
            insets: { top: 20, left: 0, right: 0, bottom: 0 },
          }}
        >
          <ObservationHistoryScreen history={history} />
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>,
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(achievementsRepository.trophies).mockResolvedValue([
    {
      codi: 'observador',
      nom: 'Observador',
      icona: 'telescopi',
      nivellAssolit: 3,
      progres: 10,
      objectiu: 20,
    },
  ] as never);
  jest
    .mocked(achievementsRepository.badges)
    .mockResolvedValue({ total: 22, descobertes: 2, insignies: [] } as never);
  jest
    .mocked(useAuthViewModel)
    .mockReturnValue({ user: { id: 'one' } } as ReturnType<typeof useAuthViewModel>);
  await i18n.changeLanguage('ca');
});

it('mostra el resum i obre l’historial i el registre', async () => {
  jest.mocked(observationsRepository.list).mockResolvedValue([
    {
      id: '1',
      punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
      dataHora: '2026-12-01T22:00:00Z',
      nit: '2026-12-01',
      valoracio: 4,
      miniatura: null,
    } as never,
  ]);
  await show();
  expect(await screen.findByText('Montsec')).toBeOnTheScreen();
  expect(screen.getByText('nits observades')).toBeOnTheScreen();
  expect(await screen.findByText('5')).toBeOnTheScreen();
  expect(screen.getByText('assoliments')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Trofeus' }));
  expect(mockPush).toHaveBeenCalledWith('/trofeus');
  await fireEvent.press(screen.getByRole('button', { name: 'Insígnies' }));
  expect(mockPush).toHaveBeenCalledWith('/insignies');
  expect(screen.getByLabelText('4 de 5 estrelles')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Última observació, Montsec' }));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/observacio-detall/[id]',
    params: { id: '1', des: 'resum' },
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Veure tot l’historial' }));
  expect(mockPush).toHaveBeenCalledWith('/historial-observacions');
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix una observació' }));
  expect(mockPush).toHaveBeenCalledWith('/observacio');
});

it('mostra l’estat buit', async () => {
  jest.mocked(observationsRepository.list).mockResolvedValue([]);
  await show(true);
  expect(await screen.findByText('Encara no tens observacions')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Afegeix una observació' })).toBeOnTheScreen();
});

it('mostra un error amb reintent', async () => {
  jest.mocked(observationsRepository.list).mockRejectedValue(new Error('offline'));
  await show();
  expect(await screen.findByText('No s’han pogut carregar les observacions')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Torna-ho a provar' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Trofeus' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Insígnies' })).toBeOnTheScreen();
  expect(screen.getAllByText('—')).toHaveLength(2);
  await fireEvent.press(screen.getByRole('button', { name: 'Trofeus' }));
  expect(mockPush).toHaveBeenCalledWith('/trofeus');
  await fireEvent.press(screen.getByRole('button', { name: 'Insígnies' }));
  expect(mockPush).toHaveBeenCalledWith('/insignies');
});

it('permet accedir als assoliments mentre es carreguen les observacions', async () => {
  jest.mocked(observationsRepository.list).mockImplementation(() => new Promise(() => {}));
  await show();
  expect(screen.getByRole('button', { name: 'Trofeus' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Insígnies' })).toBeOnTheScreen();
  expect(await screen.findByText('5')).toBeOnTheScreen();
  expect(screen.getAllByText('—')).toHaveLength(2);
});

it('mostra el fenomen i el seu tipus al costat de la valoració', async () => {
  jest
    .mocked(useEventQuery)
    .mockReturnValue({ data: { nom: 'Gemínides', tipus: 'pluja_estels' } } as never);
  jest.mocked(observationsRepository.list).mockResolvedValue([
    {
      id: '1',
      punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
      esdevenimentId: 'geminides',
      dataHora: '2026-12-13T21:00:00Z',
      nit: '2026-12-13',
      valoracio: 4,
      miniatura: null,
    } as never,
  ]);
  await show();
  expect(await screen.findByText('Gemínides · Montsec')).toBeOnTheScreen();
  expect(screen.getByText("· pluja d'estels")).toBeOnTheScreen();
  expect(screen.getByText('13')).toBeOnTheScreen();
  expect(screen.getByText('des.')).toBeOnTheScreen();
});

it('obre la fitxa de la fila seleccionada de l’historial', async () => {
  jest.mocked(observationsRepository.list).mockResolvedValue([
    {
      id: 'one',
      punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
      dataHora: '2026-12-13T21:00:00Z',
      nit: '2026-12-13',
      valoracio: 4,
      miniatura: null,
    } as never,
  ]);
  await show(true);
  await fireEvent.press(await screen.findByRole('button', { name: 'Obre l’observació a Montsec' }));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/observacio-detall/[id]',
    params: { id: 'one' },
  });
});

it('mostra el fenomen i el tipus també a la llista de l’historial', async () => {
  jest
    .mocked(useEventQuery)
    .mockReturnValue({ data: { nom: 'Gemínides', tipus: 'pluja_estels' } } as never);
  jest.mocked(observationsRepository.list).mockResolvedValue([
    {
      id: 'one',
      punt: { id: 'p', nom: 'Montsec', municipi: 'Àger', publicat: true },
      esdevenimentId: 'geminides',
      dataHora: '2026-12-13T21:00:00Z',
      nit: '2026-12-13',
      valoracio: 4,
      miniatura: null,
    } as never,
  ]);
  await show(true);
  expect(await screen.findByText('Gemínides · Montsec')).toBeOnTheScreen();
  expect(screen.getByText("· pluja d'estels")).toBeOnTheScreen();
});

it('prioritza les famílies pendents més properes al següent nivell', async () => {
  jest.mocked(observationsRepository.list).mockResolvedValue([]);
  jest.mocked(achievementsRepository.trophies).mockResolvedValue([
    { codi: 'a', nom: 'A', nivellAssolit: 5, nivellSeguent: null, progres: 100, objectiu: 100 },
    { codi: 'b', nom: 'B', nivellAssolit: 3, nivellSeguent: 4, progres: 2, objectiu: 10 },
    { codi: 'c', nom: 'C', nivellAssolit: 1, nivellSeguent: 2, progres: 4, objectiu: 5 },
    { codi: 'd', nom: 'D', nivellAssolit: 0, nivellSeguent: 1, progres: 3, objectiu: 4 },
    { codi: 'e', nom: 'E', nivellAssolit: 1, nivellSeguent: 2, progres: 5, objectiu: 10 },
  ] as never);
  await show();
  expect(await screen.findByRole('button', { name: 'C, Nivell 1, 4 de 5' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'D, Encara no, 3 de 4' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'E, Nivell 1, 5 de 10' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'A, Nivell 5, 100 de 100' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'B, Nivell 3, 2 de 10' })).toBeNull();
});

it('mostra les insígnies per descobrir quan encara no se n’ha obtingut cap', async () => {
  jest.mocked(observationsRepository.list).mockResolvedValue([]);
  jest
    .mocked(achievementsRepository.badges)
    .mockResolvedValue({ total: 22, descobertes: 0, insignies: [] } as never);
  await show();
  await fireEvent.press(await screen.findByRole('button', { name: '22 insígnies més' }));
  expect(mockPush).toHaveBeenCalledWith('/insignies');
});
