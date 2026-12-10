import type { Esdeveniment } from '@talaia/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Linking } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiGet, apiPost, apiPut } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { asBreakdown, asPointResponse, hour, point } from '@/features/point/__fixtures__/point';

import { NewPlanScreen } from '../NewPlanScreen';
import { plan } from '../__fixtures__/plan';
import { CalendarPermissionError, planCalendarRepository } from '../planCalendarRepository';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
}));
jest.mock('../planCalendarRepository', () => ({
  ...jest.requireActual('../planCalendarRepository'),
  planCalendarRepository: {
    isSupported: jest.fn(() => false),
    requestCalendars: jest.fn(),
    createEvent: jest.fn(),
  },
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('expo-haptics');

const get = jest.mocked(apiGet);
const post = jest.mocked(apiPost);
const back = jest.fn();
const replace = jest.fn();
jest
  .mocked(useRouter)
  .mockReturnValue({ back, replace } as unknown as ReturnType<typeof useRouter>);

const orionides = {
  id: 'orionides-2026',
  tipus: 'pluja_estels',
  nom: 'Oriònides',
  inici: '2026-10-02T00:00:00Z',
  fi: '2026-11-07T00:00:00Z',
  maxim: '2026-10-21T20:00:00Z',
  descripcio: '',
  ubicacio: 'global',
  font: 'IMO',
} as unknown as Esdeveniment;

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

/** Els punts del full «On» es guarden una hora (`useMapPointsQuery`): sense buidar-los, Jest no surt. */
const clients: QueryClient[] = [];

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  clients.push(client);
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={METRICS}>
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }
  return render(<NewPlanScreen puntId="montsec" inici="2026-10-21T21:15:00Z" />, {
    wrapper: Wrapper,
  });
}

// Pantalla sencera: en paral·lel amb la resta, l'entorn de Skia endarrereix el primer render.
jest.setTimeout(15_000);

beforeEach(async () => {
  // Dimecres 21 d'octubre de 2026 a les 18:07; només el rellotge, no els temporitzadors.
  jest.useFakeTimers({
    now: new Date(2026, 9, 21, 18, 7),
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
  get.mockImplementation((async (path: string) =>
    path === '/esdeveniments'
      ? { data: [orionides] }
      : path.endsWith('/index')
        ? asBreakdown(point, [{ ...hour, hora: '2026-10-21T21:00:00Z', valor: 87 }])
        : asPointResponse()) as typeof apiGet);
  post.mockReset();
  jest.mocked(apiPut).mockReset();
  jest.mocked(apiPut).mockResolvedValue(undefined);
  jest.mocked(planCalendarRepository.isSupported).mockReturnValue(false);
  jest.mocked(planCalendarRepository.requestCalendars).mockReset();
  jest.mocked(planCalendarRepository.requestCalendars).mockResolvedValue({
    status: 'ready',
    calendars: [
      { id: 'google', title: 'Personal', account: 'Google' },
      { id: 'local', title: 'Local', account: 'Mòbil' },
    ],
  });
  jest.mocked(planCalendarRepository.createEvent).mockReset();
  jest.mocked(planCalendarRepository.createEvent).mockResolvedValue('event-1');
  back.mockReset();
  replace.mockReset();
  await i18n.changeLanguage('ca');
});

afterEach(async () => {
  await cleanup();
  clients.splice(0).forEach((client) => client.clear());
  jest.useRealTimers();
});

it.each(['ca', 'es', 'en'])(
  'permet triar el calendari i recuperar un error sense perdre el pla (%s)',
  async (language) => {
    await i18n.changeLanguage(language);
    jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
    post.mockResolvedValue(plan);
    jest
      .mocked(planCalendarRepository.createEvent)
      .mockRejectedValueOnce(new Error('calendar failure'));
    await renderScreen();
    await fireEvent.press(screen.getByRole('switch', { name: i18n.t('plans.new.calendarLabel') }));
    const target = await screen.findByRole('button', {
      name: `${i18n.t('plans.calendar.target')}: Personal · Google`,
    });
    await fireEvent.press(target);
    expect(
      screen.getByRole('radio', { name: 'Personal, Google', selected: true }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Local, Mòbil' }));
    expect(
      screen.getByRole('button', { name: `${i18n.t('plans.calendar.target')}: Local · Mòbil` }),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('plans.new.save') }));
    expect(
      await screen.findByRole('header', { name: i18n.t('plans.calendar.savedTitle') }),
    ).toBeOnTheScreen();
    expect(await screen.findByText(i18n.t('plans.calendar.syncErrors.create'))).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('button', { name: i18n.t('plans.new.retry') }));
    expect(
      await screen.findByRole('header', { name: i18n.t('plans.saved.title') }),
    ).toBeOnTheScreen();
    expect(back).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledTimes(1);
    expect(planCalendarRepository.createEvent).toHaveBeenLastCalledWith(
      'local',
      expect.objectContaining({ location: 'Serra del Montsec, Àger' }),
    );
  },
);

it('Continua passa a «Pla desat» i conserva el pla si falla el calendari', async () => {
  jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
  post.mockResolvedValue(plan);
  jest.mocked(planCalendarRepository.createEvent).mockRejectedValue(new Error('calendar failure'));
  await renderScreen();
  await fireEvent.press(screen.getByRole('switch', { name: i18n.t('plans.new.calendarLabel') }));
  await screen.findByRole('button', { name: /Personal · Google/ });
  await fireEvent.press(screen.getByRole('button', { name: i18n.t('plans.new.save') }));
  await screen.findByText(i18n.t('plans.calendar.syncErrors.create'));
  await fireEvent.press(screen.getByText(i18n.t('plans.calendar.continue')));
  expect(await screen.findByRole('header', { name: 'Pla desat' })).toBeOnTheScreen();
  expect(back).not.toHaveBeenCalled();
  expect(post).toHaveBeenCalledTimes(1);
});

it('la ✕ de la tasca queda fora de la llista desplaçable i també surt en desar el calendari', async () => {
  jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
  post.mockResolvedValue(plan);
  jest.mocked(planCalendarRepository.createEvent).mockRejectedValue(new Error('calendar failure'));
  await renderScreen();
  const closeLabel = i18n.t('nav.close');
  expect(screen.getByRole('button', { name: closeLabel })).toBeOnTheScreen();
  expect(
    within(screen.getByTestId('new-plan-scroll')).queryByRole('button', { name: closeLabel }),
  ).toBeNull();
  // «Desa el pla» queda a baix, fora de la llista, a l'abast del polze.
  expect(
    within(screen.getByTestId('new-plan-scroll')).queryByRole('button', { name: 'Desa el pla' }),
  ).toBeNull();

  await fireEvent.press(screen.getByRole('switch', { name: i18n.t('plans.new.calendarLabel') }));
  await screen.findByRole('button', { name: /Personal · Google/ });
  await fireEvent.press(screen.getByRole('button', { name: i18n.t('plans.new.save') }));
  await screen.findByText(i18n.t('plans.calendar.syncErrors.create'));
  await fireEvent.press(screen.getByRole('button', { name: closeLabel }));
  expect(back).toHaveBeenCalledTimes(1);
});

it('Obre la configuració després de revocar el permís en desar el pla', async () => {
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
  post.mockResolvedValue(plan);
  jest
    .mocked(planCalendarRepository.createEvent)
    .mockRejectedValue(new CalendarPermissionError(false));
  await renderScreen();
  await fireEvent.press(screen.getByRole('switch', { name: i18n.t('plans.new.calendarLabel') }));
  await screen.findByRole('button', { name: /Personal · Google/ });
  await fireEvent.press(screen.getByRole('button', { name: i18n.t('plans.new.save') }));
  await fireEvent.press(
    await screen.findByRole('button', { name: i18n.t('plans.calendar.settings') }),
  );
  expect(openSettings).toHaveBeenCalledTimes(1);
  openSettings.mockRestore();
});

it('sense suport natiu mostra l’avís, desactiva l’opció i permet desar el pla', async () => {
  await renderScreen();
  expect(screen.getByRole('switch', { name: i18n.t('plans.new.calendarLabel') })).toBeDisabled();
  expect(screen.getByText(i18n.t('plans.calendar.unavailable'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: i18n.t('plans.new.save') })).toBeEnabled();
  expect(planCalendarRepository.requestCalendars).not.toHaveBeenCalled();
});

it('ensenya la pantalla 12A: el títol, una fila per a cada cosa i el calendari del mòbil', async () => {
  jest.mocked(planCalendarRepository.isSupported).mockReturnValue(true);
  await renderScreen();
  // Un sol títol, el de la capçalera de la tasca (TG-314).
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(screen.getByRole('header', { name: 'El teu pla' })).toBeOnTheScreen();
  expect(
    screen.getByText("L'hem omplert amb el que miraves. Toca una fila per canviar-la."),
  ).toBeOnTheScreen();
  expect(await screen.findByRole('button', { name: 'On, Serra del Montsec' })).toBeOnTheScreen();
  for (const name of [
    'Què veuràs, Qualsevol cel ras',
    'Quina nit, dc. 21 · 87/100',
    'Hores, De 23:00 a 06:00',
    'Sortida, 23:15',
  ]) {
    expect(await screen.findByRole('button', { name })).toBeOnTheScreen();
  }
  // El calendari del mòbil fa d'avís per sortir, i no demana permís en entrar.
  expect(
    screen.getByRole('switch', { name: 'Afegeix-lo al calendari del mòbil', checked: false }),
  ).toBeOnTheScreen();
  expect(screen.getByText("Amb l'hora de sortida i el punt")).toBeOnTheScreen();
  expect(planCalendarRepository.requestCalendars).not.toHaveBeenCalled();
  // Ja no és un formulari: ni notes ni «Avisa'm per sortir».
  expect(screen.queryByLabelText('Notes')).toBeNull();
  expect(screen.getByRole('button', { name: 'Desa el pla' })).toBeEnabled();
});

it('«Sortida» s’obre en un full amb les rodes d’hora i minuts', async () => {
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Sortida, 23:15' }));
  expect(screen.getByRole('header', { name: 'Sortida' })).toBeOnTheScreen();
  await fireEvent(screen.getByRole('adjustable', { name: 'Hora' }), 'accessibilityAction', {
    nativeEvent: { actionName: 'decrement' },
  });
  expect(screen.getByRole('button', { name: 'Sortida, 22:15' })).toBeOnTheScreen();
  expect(screen.getByRole('adjustable', { name: 'Minuts' })).toBeOnTheScreen();
  // Les hores no es mouen.
  expect(screen.getByRole('button', { name: 'Hores, De 23:00 a 06:00' })).toBeOnTheScreen();
});

it('«Hores» s’obre en el full de la franja, i la sortida s’hi mou igual', async () => {
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Hores, De 23:00 a 06:00' }));
  expect(screen.getByRole('header', { name: 'Hores' })).toBeOnTheScreen();
  await fireEvent(screen.getByRole('adjustable', { name: 'Des de' }), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  expect(screen.getByRole('button', { name: 'Hores, De 00:00 a 06:00' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sortida, 00:15' })).toBeOnTheScreen();
});

it('una hora passada desactiva el botó i ho explica', async () => {
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Sortida, 23:15' }));
  for (let step = 0; step < 6; step += 1) {
    await fireEvent(screen.getByRole('adjustable', { name: 'Hora' }), 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
  }
  expect(screen.getByRole('button', { name: 'Sortida, 17:15' })).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent(
    "L'hora de sortida ja ha passat. Tria'n una de més tard.",
  );
  expect(screen.getByRole('button', { name: 'Desa el pla' })).toBeDisabled();
});

it('«Què veuràs» es tria en un full, amb «Qualsevol cel ras» primer', async () => {
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Què veuràs, Qualsevol cel ras' }));
  expect(screen.getByRole('header', { name: 'Què veuràs' })).toBeOnTheScreen();
  const options = await screen.findAllByRole('radio');
  expect(options.map((option) => option.props.accessibilityLabel)).toEqual([
    'Qualsevol cel ras',
    "Pluja d'estels: Oriònides, Dc. 21 d'oct.",
  ]);
  expect(options[0]).toBeSelected();
  await fireEvent.press(options[1]!);
  expect(screen.getByRole('button', { name: 'Què veuràs, Oriònides' })).toBeOnTheScreen();
});

it('«Quina nit» s’obre en el calendari i hi mou el pla', async () => {
  await renderScreen();
  await fireEvent.press(await screen.findByRole('button', { name: 'Quina nit, dc. 21 · 87/100' }));
  expect(screen.getByRole('header', { name: 'Quina nit' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByLabelText("24 d'octubre"));
  expect(
    await screen.findByRole('button', { name: 'Quina nit, ds. 24 · 87/100' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sortida, 23:15' })).toBeOnTheScreen();
});

it('desa el pla i ensenya «Pla desat» (13): «Veure el pla» obre el pla i el text torna a la fitxa', async () => {
  post.mockResolvedValue(plan);
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Desa el pla' }));
  expect(await screen.findByRole('header', { name: 'Pla desat' })).toBeOnTheScreen();
  expect(post).toHaveBeenCalledWith(
    '/plans',
    expect.objectContaining({ puntId: 'montsec', notes: null }),
  );
  expect(screen.getByText(/^Cel estrellat a Àger, nit de /)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Desa el pla' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Veure el pla' }));
  expect(replace).toHaveBeenCalledWith({
    pathname: '/pla/[id]',
    params: { id: 'plan-1', des: 'plans' },
  });
  await fireEvent.press(screen.getByText('Torna a la fitxa'));
  expect(back).toHaveBeenCalledTimes(1);
});

it("ensenya l'error de l'API sota el botó", async () => {
  post.mockRejectedValue(new ApiError(409, 'plan_limit_reached', ''));
  await renderScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Desa el pla' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Has arribat al màxim de 20 plans pendents.',
  );
  expect(back).not.toHaveBeenCalled();
});

it('en castellà, les files i el botó', async () => {
  await i18n.changeLanguage('es');
  await renderScreen();
  expect(screen.getByRole('header', { name: 'Tu plan' })).toBeOnTheScreen();
  expect(
    screen.getByRole('button', { name: 'Qué verás, Cualquier cielo despejado' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Salida, 23:15' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Guarda el plan' })).toBeOnTheScreen();
});
