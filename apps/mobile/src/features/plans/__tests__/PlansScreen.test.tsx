import type { Pla } from '@talaia/shared';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiDelete, apiGet } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { plan } from '../__fixtures__/plans';
import { PlansScreen } from '../PlansScreen';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiDelete: jest.fn(),
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('expo-haptics');

const get = jest.mocked(apiGet);
const push = jest.fn();
const navigate = jest.fn();
const back = jest.fn();
jest
  .mocked(useRouter)
  .mockReturnValue({ push, navigate, back } as unknown as ReturnType<typeof useRouter>);

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

function serve(lists: { futurs: Pla[] | Error; passats: Pla[] | Error }) {
  get.mockImplementation((async (path: string, query?: Record<string, unknown>) => {
    if (path === '/esdeveniments') return { data: [] };
    const list = lists[query?.quan as 'futurs' | 'passats'];
    if (list instanceof Error) throw list;
    return list;
  }) as typeof apiGet);
}

async function renderScreen() {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <SafeAreaProvider initialMetrics={METRICS}>
        <QueryWrapper>{children}</QueryWrapper>
      </SafeAreaProvider>
    );
  }
  await render(<PlansScreen />, { wrapper: Wrapper });
}

beforeEach(async () => {
  get.mockReset();
  push.mockReset();
  navigate.mockReset();
  await i18n.changeLanguage('ca');
});

it('la capçalera porta l’enrere, que torna al perfil, i el títol al costat (TG-314)', async () => {
  serve({ futurs: [plan()], passats: [] });
  await renderScreen();
  expect(screen.getByRole('header', { name: 'Els meus plans' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Enrere, Perfil' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('ensenya els propers amb esquelets mentre carreguen i obre el pla en tocar-ne un', async () => {
  serve({ futurs: [plan()], passats: [] });
  await renderScreen();
  expect(screen.getByText('Els meus plans')).toBeOnTheScreen();
  expect(screen.getByTestId('plans-loading')).toBeOnTheScreen();
  const row = await screen.findByRole('button', {
    name: "Cel estrellat a Àger. 21 d'octubre. Sortida a les 23:15, Serra del Montsec",
  });
  expect(screen.getByText('21')).toBeOnTheScreen();
  // L'abreviatura normativa («oct.»), en majúscules a la vista com al mockup.
  expect(screen.getByText('oct.')).toHaveStyle({ textTransform: 'uppercase' });
  expect(screen.getByText('Cel estrellat a Àger')).toBeOnTheScreen();
  expect(screen.getByText('Sortida a les 23:15, Serra del Montsec')).toBeOnTheScreen();
  expect(screen.queryByTestId('plans-loading')).toBeNull();
  await fireEvent.press(row);
  // HU14 (TG-161): la fila obre l'edició del pla; la fitxa hi és amb «Veure el punt».
  expect(push).toHaveBeenCalledWith({ pathname: '/pla/[id]', params: { id: 'p1' } });
});

it('mostra el nom i l’estat de l’ocurrència retirada', async () => {
  serve({
    futurs: [
      plan({
        esdevenimentId: 'orionides-2026',
        esdeveniment: { nom: 'Oriònides', publicat: false },
      }),
    ],
    passats: [],
  });
  await renderScreen();
  expect(await screen.findByText('Oriònides (retirat) a Àger')).toBeOnTheScreen();
});

it("les pastilles canvien a «Passats»; un pla d'un punt retirat s'obre per triar-ne un altre", async () => {
  const retired = plan({
    id: 'p0',
    punt: { id: 'prades', nom: 'Coll de Prades', municipi: 'Prades', publicat: false },
  });
  serve({ futurs: [plan()], passats: [retired] });
  await renderScreen();
  await screen.findByText('Cel estrellat a Àger');
  await fireEvent.press(screen.getByRole('button', { name: 'Passats' }));
  expect(screen.getByRole('button', { name: 'Passats' })).toBeSelected();
  expect(await screen.findByText('Cel estrellat a Prades')).toBeOnTheScreen();
  expect(screen.getByText('Aquest punt ja no està disponible.')).toBeOnTheScreen();
  expect(screen.queryByText('Cel estrellat a Àger')).toBeNull();
  const row = screen.getByTestId('plan-row-p0');
  expect(row).toBeEnabled();
  await fireEvent.press(row);
  expect(push).toHaveBeenCalledWith({ pathname: '/pla/[id]', params: { id: 'p0' } });
});

it('sense plans, propers o passats, el buit porta un botó cap a Explora (19B)', async () => {
  serve({ futurs: [], passats: [] });
  await renderScreen();
  expect(await screen.findByText('Encara no tens cap pla')).toBeOnTheScreen();
  expect(
    screen.getByText("Quan en desis un, sortirà aquí i a l'inici d'Explora."),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Busca on anar aquesta nit' }));
  expect(navigate).toHaveBeenCalledWith('/');

  await fireEvent.press(screen.getByRole('button', { name: 'Passats' }));
  expect(await screen.findByText('Encara no tens plans passats')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Busca on anar aquesta nit' }));
  expect(navigate).toHaveBeenCalledTimes(2);
});

it('un error es mostra amb «Torna-ho a provar», que torna a demanar els plans', async () => {
  serve({ futurs: new ApiError(500, 'internal', 'boom'), passats: [] });
  await renderScreen();
  expect(await screen.findByText('No hem pogut carregar els plans')).toBeOnTheScreen();
  serve({ futurs: [plan()], passats: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  await waitFor(() => expect(screen.getByText('Cel estrellat a Àger')).toBeOnTheScreen());
});

it('la paperera, també en un pla retirat, demana confirmació i elimina el pla (TG-162)', async () => {
  const retired = plan({
    id: 'p0',
    punt: { id: 'prades', nom: 'Coll de Prades', municipi: 'Prades', publicat: false },
  });
  serve({ futurs: [retired], passats: [] });
  jest.mocked(apiDelete).mockResolvedValue(undefined);
  await renderScreen();
  const trash = await screen.findByRole('button', { name: 'Elimina «Cel estrellat a Prades»' });
  expect(screen.getByTestId('plan-row-p0')).toBeEnabled();
  expect(trash).toBeEnabled();
  await fireEvent.press(trash);
  expect(await screen.findByText('Vols eliminar el pla?')).toBeOnTheScreen();
  expect(
    screen.getByText('«Cel estrellat a Prades» desapareixerà dels teus plans.'),
  ).toBeOnTheScreen();
  serve({ futurs: [], passats: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Elimina' }));
  await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/plans/p0'));
  expect(await screen.findByText('Encara no tens cap pla')).toBeOnTheScreen();
});
