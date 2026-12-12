import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { createQueryWrapper } from '@/test-utils/queryWrapper';
import { EditViewpointScreen } from '../EditViewpointScreen';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
}));
jest.mock('@/features/auth/useAuthViewModel', () => ({ useAuthViewModel: jest.fn() }));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'one' }),
  router: { back: jest.fn(), canDismiss: jest.fn(() => true) },
}));

it('mostra les dades del mirador i permet editar només el nom', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(useAuthViewModel)
    .mockReturnValue({ user: { id: 'user' } } as ReturnType<typeof useAuthViewModel>);
  jest.mocked(apiGet).mockResolvedValue([
    {
      id: 'one',
      nom: 'Bosc',
      lat: 41.5,
      lon: 2.1,
      dataCreacio: '2026-12-01T10:00:00Z',
      dataActualitzacio: '2026-12-02T10:00:00Z',
    },
  ]);
  const QueryWrapper = createQueryWrapper();
  await render(
    <QueryWrapper>
      <ThemeProvider name="normal">
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 568 },
            insets: { top: 20, left: 0, right: 0, bottom: 0 },
          }}
        >
          <EditViewpointScreen />
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>,
  );
  expect(await screen.findByDisplayValue('Bosc')).toBeOnTheScreen();
  expect(screen.getByText('41.50000, 2.10000')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Informació del mirador' })).toBeOnTheScreen();
  expect(screen.getByText('Aquestes dades no es poden editar.')).toBeOnTheScreen();
  expect(screen.getByText('Desat el')).toBeOnTheScreen();
  expect(screen.getByText('Última modificació')).toBeOnTheScreen();
  expect(screen.queryByText('Elimina el mirador')).toBeNull();
});
