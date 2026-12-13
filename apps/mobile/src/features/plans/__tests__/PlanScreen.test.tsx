import type { EsdevenimentDetall, ParticipantPla, PlaAmbRol } from '@talaia/shared';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Linking, Share } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiGet, apiPost } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { usePointDetailQuery } from '@/features/point/pointRepository';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { plan } from '../__fixtures__/plan';
import { PlanScreen } from '../PlanScreen';
import { nightsUntil } from '../usePlanViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
}));
jest.mock('@/features/point/pointRepository', () => ({
  ...jest.requireActual('@/features/point/pointRepository'),
  usePointDetailQuery: jest.fn(),
}));
jest.mock('@/shared/ui/Sheet', () => ({
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  router: {
    back: jest.fn(),
    canDismiss: jest.fn(() => true),
    replace: jest.fn(),
    push: jest.fn(),
  },
}));
jest.mock('expo-haptics');

const get = jest.mocked(apiGet);
const post = jest.mocked(apiPost);
const push = jest.fn();
jest.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

const PEOPLE: ParticipantPla[] = [
  { perfilId: 'joan', nom: 'Joan', avatarUrl: null, rol: 'creador', dataUnio: plan.dataCreacio },
  { perfilId: 'anna', nom: null, avatarUrl: null, rol: 'participant', dataUnio: plan.dataCreacio },
];

/** El fenomen del pla (`GET /esdeveniments/{id}`), amb què cal buscar al cel. */
let mockEvent: Partial<EsdevenimentDetall> | Error = new ApiError(404, 'event_not_found', '');

function serve(loaded: PlaAmbRol | Error) {
  get.mockImplementation((async (path: string) => {
    if (path.endsWith('/participants')) return PEOPLE;
    if (path.startsWith('/esdeveniments/')) {
      if (mockEvent instanceof Error) throw mockEvent;
      return mockEvent;
    }
    if (loaded instanceof Error) throw loaded;
    return loaded;
  }) as typeof apiGet);
}

async function renderScreen(loaded: PlaAmbRol | Error = { ...plan, rol: 'creador' }) {
  serve(loaded);
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <SafeAreaProvider initialMetrics={METRICS}>
        <QueryWrapper>{children}</QueryWrapper>
      </SafeAreaProvider>
    );
  }
  await render(<PlanScreen planId="plan-1" />, { wrapper: Wrapper });
}

jest.setTimeout(15_000);

beforeEach(async () => {
  // Dilluns 19 d'octubre de 2026 a les 18:00: el pla (dc. 21 a les 23:15) és d'aquí a dues nits.
  jest.useFakeTimers({
    now: new Date(2026, 9, 19, 18, 0),
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'performance',
      'hrtime',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
    ],
  });
  get.mockReset();
  post.mockReset();
  push.mockReset();
  jest.mocked(router.push).mockReset();
  mockEvent = new ApiError(404, 'event_not_found', '');
  jest
    .mocked(usePointDetailQuery)
    .mockReturnValue({ data: { lat: 42.05, lon: 0.73 } } as ReturnType<typeof usePointDetailQuery>);
  await i18n.changeLanguage('ca');
});

afterEach(() => {
  jest.useRealTimers();
});

it('nightsUntil compta les nits per dates, sense que el canvi d’hora hi compti', () => {
  expect(nightsUntil('2026-10-21', '2026-10-19')).toBe(2);
  expect(nightsUntil('2026-10-26', '2026-10-24')).toBe(2);
  expect(nightsUntil('2026-10-19', '2026-10-19')).toBe(0);
});

it('el creador veu quan és el pla, qui hi va i «Edita», que obre l’edició', async () => {
  await renderScreen();

  expect(await screen.findByRole('header', { name: 'Cel estrellat a Àger' })).toBeOnTheScreen();
  expect(screen.getByText('Nit de dc. 21')).toBeOnTheScreen();
  expect(screen.getByText('Falten 2 dies')).toBeOnTheScreen();
  expect(screen.getByText('Sortida a les 23:15, Serra del Montsec')).toBeOnTheScreen();
  expect(await screen.findByLabelText('Qui hi va, 2 persones')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Edita' }));
  expect(push).toHaveBeenCalledWith({ pathname: '/pla/[id]/edita', params: { id: 'plan-1' } });

  await fireEvent.press(screen.getByText('Serra del Montsec'));
  expect(push).toHaveBeenCalledWith({
    pathname: '/punt/[id]',
    params: { id: 'montsec', des: 'pla' },
  });
});

it('«Xat del pla» diu quantes persones hi ha i obre el xat (TG-304), també per a un participant', async () => {
  await renderScreen({ ...plan, rol: 'participant' });
  await fireEvent.press(await screen.findByLabelText('Xat del pla, 2 persones'));
  expect(push).toHaveBeenCalledWith({ pathname: '/pla/[id]/xat', params: { id: 'plan-1' } });
});

it('«Qui hi va» ensenya el creador primer i un nom buit com a «Sense nom»', async () => {
  await renderScreen();
  await fireEvent.press(await screen.findByText('Qui hi va'));
  expect(screen.getByText('Joan')).toBeOnTheScreen();
  expect(screen.getByText('Ha creat el pla')).toBeOnTheScreen();
  expect(screen.getByText('Sense nom')).toBeOnTheScreen();
});

it('el creador obté el codi i el comparteix', async () => {
  post.mockResolvedValue({ codi: 'K7MQ2XPA' });
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await renderScreen();

  await fireEvent.press(await screen.findByText("Codi per unir-s'hi"));

  expect(post).toHaveBeenCalledWith('/plans/plan-1/codi', {});
  expect(await screen.findByLabelText('Codi K 7 M Q 2 X P A')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Comparteix el codi' }));
  expect(share).toHaveBeenCalledWith({
    message: "Vine a «Cel estrellat a Àger». Uneix-t'hi a Talaia amb el codi K7MQ2XPA.",
  });
});

it('si el codi no arriba, ho diu i es pot tornar a demanar', async () => {
  post.mockRejectedValueOnce(new ApiError(503, 'database_unavailable', 'x'));
  await renderScreen();

  await fireEvent.press(await screen.findByText("Codi per unir-s'hi"));
  expect(await screen.findByText('No hem pogut obtenir el codi')).toBeOnTheScreen();

  post.mockResolvedValueOnce({ codi: 'K7MQ2XPA' });
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByLabelText('Codi K 7 M Q 2 X P A')).toBeOnTheScreen();
});

it('un participant només el llegeix: sense «Edita» ni el codi', async () => {
  await renderScreen({ ...plan, rol: 'participant' });

  expect(await screen.findByRole('header', { name: 'Cel estrellat a Àger' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Edita' })).toBeNull();
  expect(screen.queryByText("Codi per unir-s'hi")).toBeNull();
  expect(screen.getByText('Qui hi va')).toBeOnTheScreen();
});

it('«Com arribar» obre el mapa amb les coordenades del punt', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Com arribar' }));
  expect(open).toHaveBeenCalledWith('http://maps.apple.com/?daddr=42.05,0.73');
});

it('un pla esborrat (404) diu que ja no existeix', async () => {
  await renderScreen(new ApiError(404, 'plan_not_found', 'x'));
  expect(await screen.findByText('Aquest pla ja no existeix')).toBeOnTheScreen();
});

describe('«Apunta al cel» (TG-247)', () => {
  /**
   * Espera de debò (la data és falsa i un `findBy` no espera una cosa que no ha de sortir) fins que
   * la fitxa i el fenomen del pla han arribat.
   */
  const settle = async () => {
    for (let i = 0; i < 100; i++) {
      await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
      const eventDone = get.mock.calls.some(([path]) => path.startsWith('/esdeveniments/'));
      if (screen.queryByText('Xat del pla') && eventDone) break;
    }
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
  };
  const withEvent = { ...plan, esdevenimentId: 'lluna-plena', rol: 'participant' as const };
  const lunar = { id: 'lluna-plena', nom: 'Lluna plena', objectiuCel: { tipus: 'lluna' as const } };

  it('obre la vista amb l’objectiu del fenomen del pla', async () => {
    mockEvent = lunar;
    await renderScreen(withEvent);
    fireEvent.press(await screen.findByRole('button', { name: 'Apunta al cel' }));
    expect(get).toHaveBeenCalledWith('/esdeveniments/lluna-plena', undefined, expect.anything());
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/apunta-al-cel',
      params: { objectiu: 'moon' },
    });
  });

  it('no surt en un pla sense fenomen, i no en demana cap', async () => {
    await renderScreen();
    await settle();
    expect(screen.getByRole('header', { name: 'Cel estrellat a Àger' })).toBeOnTheScreen();
    expect(get).not.toHaveBeenCalledWith(
      expect.stringMatching(/^\/esdeveniments\//),
      undefined,
      expect.anything(),
    );
    expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
  });

  it('no surt si el fenomen no té res a buscar al cel', async () => {
    mockEvent = { ...lunar, objectiuCel: null };
    await renderScreen(withEvent);
    await settle();
    expect(screen.getByText('Xat del pla')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
  });

  it('no surt si el detall del fenomen falla', async () => {
    mockEvent = new ApiError(500, 'internal', '');
    await renderScreen(withEvent);
    await settle();
    expect(screen.getByText('Xat del pla')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
  });

  it('no surt en un pla acabat', async () => {
    mockEvent = lunar;
    await renderScreen({
      ...withEvent,
      dataHoraInici: '2026-10-10T21:15:00.000Z',
      dataHoraFi: '2026-10-11T00:00:00.000Z',
    });
    await settle();
    expect(screen.getByText('Aquest pla ja ha passat')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
  });
});
