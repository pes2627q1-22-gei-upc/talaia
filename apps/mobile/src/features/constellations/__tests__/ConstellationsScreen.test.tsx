import { fireEvent, render, screen } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';

import { ConstellationsScreen } from '../ConstellationsScreen';
import { useConstellationsViewModel } from '../useConstellationsViewModel';

jest.mock('../useConstellationsViewModel');
const viewModel = jest.mocked(useConstellationsViewModel);
const back = jest.fn();
const retry = jest.fn();
const base = {
  title: 'Constel·lacions',
  searchLabel: 'Cerca constel·lacions',
  closeSearchLabel: 'Tanca la cerca',
  search: '',
  searchOpen: false,
  toggleSearch: jest.fn(),
  setSearch: jest.fn(),
  tonight: 'Aquesta nit',
  placeName: 'Girona',
  backLabel: 'Torna a Explora',
  backDestination: 'Explora',
  back,
  sky: { status: 'ready', label: 'Índex del cel ara · 23:00', index: { valor: 87, franja: 'ras' } },
  status: 'ready',
  message: '',
  hint: undefined,
  retryLabel: 'Torna-ho a provar',
  retry,
  empty: 'No hi ha constel·lacions visibles aquesta nit',
  visibleNow: false,
  visibleNowLabel: 'Visibles ara',
  toggleVisibleNow: jest.fn(),
  illustrationSource: 'Il·lustracions: Stellarium',
  licenseOpen: false,
  licenseLabel: 'Mostra la llicència',
  toggleLicense: jest.fn(),
  items: [
    {
      codi: 'Ori',
      name: 'Orió',
      maximum: 'Més alta a les 23:30',
      interval: 'Visible de 21:00 a 02:00',
    },
  ],
};
function wrapper({ children }: PropsWithChildren) {
  return (
    <ThemeProvider name="normal">
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 393, height: 852 },
          insets: { top: 59, left: 0, right: 0, bottom: 34 },
        }}
      >
        {children}
      </SafeAreaProvider>
    </ThemeProvider>
  );
}
function show(value: object) {
  viewModel.mockReturnValue(value as ReturnType<typeof useConstellationsViewModel>);
  return render(<ConstellationsScreen />, { wrapper });
}

test('mostra les constel·lacions i permet tornar a Explora', async () => {
  await i18n.changeLanguage('ca');
  await show(base);
  expect(screen.getByRole('header', { name: 'Constel·lacions' })).toBeOnTheScreen();
  expect(screen.getByText('Aquesta nit des de Girona')).toBeOnTheScreen();
  expect(screen.getByText('Explora')).toBeOnTheScreen();
  expect(screen.getByText('Orió')).toBeOnTheScreen();
  expect(screen.getByText('Més alta a les 23:30')).toBeOnTheScreen();
  expect(screen.getByText('Índex del cel ara · 23:00')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: base.searchLabel }));
  expect(base.toggleSearch).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Enrere, Explora' }));
  expect(back).toHaveBeenCalled();
});

test('mostra càrrega, error amb reintent i llista buida', async () => {
  const rendered = await show({ ...base, status: 'loading' });
  expect(screen.getByTestId('constellations-loading')).toBeOnTheScreen();
  viewModel.mockReturnValue({ ...base, status: 'error', message: 'Error' } as unknown as ReturnType<
    typeof useConstellationsViewModel
  >);
  await rendered.rerender(<ConstellationsScreen />);
  expect(screen.getByText('Error')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(retry).toHaveBeenCalled();
  viewModel.mockReturnValue({ ...base, items: [] } as unknown as ReturnType<
    typeof useConstellationsViewModel
  >);
  await rendered.rerender(<ConstellationsScreen />);
  expect(screen.getByText(base.empty)).toBeOnTheScreen();
});

test('la font i la llicència de les il·lustracions només surten si hi ha constel·lacions', async () => {
  const rendered = await show(base);
  expect(screen.getByText(base.illustrationSource)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: base.licenseLabel }));
  expect(base.toggleLicense).toHaveBeenCalled();
  viewModel.mockReturnValue({ ...base, visibleNow: true, items: [] } as unknown as ReturnType<
    typeof useConstellationsViewModel
  >);
  await rendered.rerender(<ConstellationsScreen />);
  expect(screen.getByText(base.empty)).toBeOnTheScreen();
  expect(screen.queryByText(base.illustrationSource)).toBeNull();
  expect(screen.queryByRole('button', { name: base.licenseLabel })).toBeNull();
});
