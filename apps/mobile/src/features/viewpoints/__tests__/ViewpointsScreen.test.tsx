import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { apiDelete, apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { createQueryWrapper } from '@/test-utils/queryWrapper';
import { ViewpointsScreen } from '../ViewpointsScreen';

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual('react-native');
  return function MockSwipeable({
    children,
    renderRightActions,
  }: {
    children: React.ReactNode;
    renderRightActions: (a: unknown, b: unknown, c: { close: () => void }) => React.ReactNode;
  }) {
    return (
      <View>
        {children}
        {renderRightActions(null, null, { close: () => {} })}
      </View>
    );
  };
});
jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiDelete: jest.fn(),
}));
jest.mock('@/features/auth/useAuthViewModel', () => ({ useAuthViewModel: jest.fn() }));
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    navigate: jest.fn(),
    back: jest.fn(),
    canDismiss: jest.fn(() => true),
  },
}));

beforeEach(async () => {
  jest.clearAllMocks();
  jest
    .mocked(useAuthViewModel)
    .mockReturnValue({ user: { id: 'one' } } as ReturnType<typeof useAuthViewModel>);
  await i18n.changeLanguage('ca');
});

it('ordena els miradors i obre el mapa i l’edició amb el lloc triat', async () => {
  jest.mocked(apiGet).mockResolvedValue([
    { id: 'b', nom: 'Bosc', lat: 41, lon: 2 },
    { id: 'a', nom: 'Alt', lat: 42, lon: 1 },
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
          <ViewpointsScreen />
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>,
  );
  expect(await screen.findByText('2 miradors')).toBeOnTheScreen();
  expect(
    screen.getByText(
      'Ordenats alfabèticament · Toca un mirador per obrir-lo al mapa. Llisca cap a l’esquerra per gestionar-lo.',
    ),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Obre Alt al mapa')).toHaveProp('accessibilityActions', [
    { name: 'edit', label: 'Edita Alt' },
    { name: 'delete', label: 'Elimina Alt' },
  ]);
  const names = screen.getAllByText(/^(Alt|Bosc)$/);
  expect(names.map((item) => item.props.children)).toEqual(['Alt', 'Bosc']);
  await fireEvent.press(screen.getByLabelText('Obre Alt al mapa'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/mirador-mapa',
    params: { idMirador: 'a', latMirador: '42', lonMirador: '1', nomMirador: 'Alt' },
  });
  await fireEvent.press(screen.getByLabelText('Edita Bosc'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/mirador/[id]', params: { id: 'b' } });
});

it('demana confirmació abans d’eliminar un mirador lliscant', async () => {
  jest.mocked(apiGet).mockResolvedValue([{ id: 'a', nom: 'Alt', lat: 42, lon: 1 }]);
  jest.mocked(apiDelete).mockResolvedValue(undefined);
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
          <ViewpointsScreen />
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>,
  );
  await fireEvent.press(await screen.findByLabelText('Elimina Alt'));
  expect(apiDelete).not.toHaveBeenCalled();
  expect(await screen.findByText('Vols eliminar «Alt»?')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Elimina el mirador'));
  expect(apiDelete).toHaveBeenCalledWith('/perfil/miradors/a');
});
