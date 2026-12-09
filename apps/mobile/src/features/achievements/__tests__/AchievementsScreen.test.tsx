import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';

import { AchievementsScreen } from '../AchievementsScreen';
import { useAchievements } from '../useAchievements';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useSegments: () => [],
  router: { back: jest.fn() },
}));
jest.mock('@/features/auth/useAuthViewModel', () => ({ useAuthViewModel: jest.fn() }));
jest.mock('../useAchievements', () => ({ useAchievements: jest.fn() }));
jest.mock('@/shared/ui/Sheet', () => ({
  Sheet: ({
    visible,
    header,
    children,
  }: {
    visible: boolean;
    header: React.ReactNode;
    children: React.ReactNode;
  }) =>
    visible ? (
      <>
        {header}
        {children}
      </>
    ) : null,
}));

beforeEach(async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(useAuthViewModel).mockReturnValue({ user: { id: 'one' } } as never);
  jest.mocked(useAchievements).mockReturnValue({
    trophies: {
      data: [
        {
          codi: 'observador',
          nom: 'Observador',
          descripcio: 'Registra observacions',
          icona: 'estels',
          nivellAssolit: 1,
          nivellSeguent: 2,
          progres: 3,
          objectiu: 5,
          nivells: [
            { nivell: 1, objectiu: 1, assolit: true },
            { nivell: 2, objectiu: 5, assolit: false },
          ],
        },
      ],
    },
    badges: {
      data: {
        total: 22,
        descobertes: 1,
        insignies: [
          {
            codi: 'petit_pas',
            nom: 'Un petit pas',
            descripcio: 'Una nit especial',
            icona: 'lluna',
            assolidaEl: '2026-07-20T12:00:00Z',
            edicions: [],
          },
        ],
      },
    },
  } as never);
});

function show(kind: 'trophies' | 'badges') {
  return render(
    <ThemeProvider name="normal">
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 320, height: 568 },
          insets: { top: 20, bottom: 0, left: 0, right: 0 },
        }}
      >
        <AchievementsScreen kind={kind} />
      </SafeAreaProvider>
    </ThemeProvider>,
  );
}

it('mostra el progrés i els detalls de la família', async () => {
  await show('trophies');
  expect(screen.getByRole('button', { name: 'Observador, Nivell 1, 3 de 5' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Observador, Nivell 1, 3 de 5' }));
  expect(screen.getByText('Registra observacions')).toBeOnTheScreen();
  expect(screen.getByLabelText('Nivell 2 · 5, pendent')).toBeOnTheScreen();
});

it('mostra només les insígnies descobertes i el detall', async () => {
  await show('badges');
  expect(screen.getByLabelText('1 de 22 descobertes')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Un petit pas' }));
  expect(screen.getByText('Una nit especial')).toBeOnTheScreen();
});

it('manté completada una família encara que el progrés actual hagi baixat', async () => {
  jest.mocked(useAchievements).mockReturnValue({
    trophies: {
      data: [
        {
          codi: 'test',
          nom: 'Explorador',
          icona: 'punt',
          nivellAssolit: 2,
          nivellSeguent: null,
          progres: 2,
          objectiu: 5,
          nivells: [
            { nivell: 1, objectiu: 1, assolit: true },
            { nivell: 2, objectiu: 5, assolit: true },
          ],
        },
      ],
    },
    badges: {},
  } as never);
  await show('trophies');
  await fireEvent.press(screen.getByRole('button', { name: 'Explorador, Completat, 2 de 5' }));
  expect(screen.getByLabelText('Nivell 2 · 5, assolit')).toBeOnTheScreen();
});

it('distingeix una família encara no assolida sense mostrar nivell zero', async () => {
  jest.mocked(useAchievements).mockReturnValue({
    trophies: {
      data: [
        {
          codi: 'test',
          nom: 'Col·leccionador',
          icona: 'colleccio',
          nivellAssolit: 0,
          nivellSeguent: 1,
          progres: 2,
          objectiu: 6,
          nivells: [{ nivell: 1, objectiu: 6, assolit: false }],
        },
      ],
    },
    badges: {},
  } as never);
  await show('trophies');
  expect(
    screen.getByRole('button', { name: 'Col·leccionador, Encara no, 2 de 6' }),
  ).toBeOnTheScreen();
  expect(screen.queryByText('Nivell 0')).toBeNull();
});

it('mostra un estat buit quan encara no hi ha insígnies', async () => {
  jest.mocked(useAchievements).mockReturnValue({
    trophies: {},
    badges: { data: { total: 22, descobertes: 0, insignies: [] } },
  } as never);
  await show('badges');
  expect(screen.getByLabelText('0 de 22 descobertes')).toBeOnTheScreen();
  expect(screen.getAllByLabelText('Per descobrir')).toHaveLength(22);
});

it('permet tornar a carregar els trofeus si falla la consulta', async () => {
  const refetch = jest.fn();
  jest
    .mocked(useAchievements)
    .mockReturnValue({ trophies: { isError: true, refetch }, badges: {} } as never);
  await show('trophies');
  expect(screen.getByText('No s’han pogut carregar els assoliments')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});
