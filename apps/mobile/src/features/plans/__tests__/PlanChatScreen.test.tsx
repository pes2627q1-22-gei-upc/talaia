import type { MissatgePla } from '@talaia/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiGet, apiPost } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import {
  ANNOUNCE_MAX,
  CHAT_PAGE,
  CHAT_POLL_MS,
  fromOthers,
  mergeMessages,
  readCursor,
  sendErrorKey,
  shorten,
} from '../chatModel';
import { PlanChatScreen } from '../PlanChatScreen';
import { newMessagesAnnouncement } from '../usePlanChatViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
}));
jest.mock('@/features/auth/useAuthViewModel', () => ({
  useAuthViewModel: () => ({ user: { id: 'auth-me' } }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));

const get = jest.mocked(apiGet);
const post = jest.mocked(apiPost);

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

const message = (id: string, autor: string, nom: string | null, minute: number, text = id) => ({
  id,
  autor: { perfilId: autor, nom },
  text,
  dataCreacio: new Date(Date.UTC(2026, 11, 9, 19, minute)).toISOString(),
});

const FIRST: MissatgePla[] = [
  message('m1', 'anna', 'Anna', 0, 'Hi anem a les 22?'),
  message('m2', 'me', 'Joan', 1, 'Sí, porto el trípode'),
];

type Cursor = { des?: string; abans?: string };

let messagesCalls: Cursor[] = [];

function serve(
  pages: (cursor: Cursor) => MissatgePla[] | Error,
  profile: () => Promise<{ id: string }> = async () => ({ id: 'me' }),
) {
  messagesCalls = [];
  get.mockImplementation((async (path: string, query?: Cursor) => {
    if (path === '/perfil') return profile();
    messagesCalls.push(query ?? {});
    const result = pages(query ?? {});
    if (result instanceof Error) throw result;
    return result;
  }) as typeof apiGet);
}

async function show() {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <SafeAreaProvider initialMetrics={METRICS}>
        <QueryWrapper>{children}</QueryWrapper>
      </SafeAreaProvider>
    );
  }
  return render(<PlanChatScreen planId="plan-1" />, { wrapper: Wrapper });
}

// A Jest, l'app no és «active»: el xat només torna a demanar els missatges en primer pla.
function setAppState(status: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { value: status, configurable: true });
}
setAppState('active');

const announce = jest.mocked(AccessibilityInfo.announceForAccessibility);
const listen = jest.spyOn(AppState, 'addEventListener');
const listenByDefault = listen.getMockImplementation();

/** Captura el `change` d'`AppState` del xat i en torna un que també canvia `currentState`. */
function captureAppState() {
  let listener: ((status: AppStateStatus) => void) | undefined;
  listen.mockImplementation((_type, handler) => {
    listener = handler as (status: AppStateStatus) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  return (status: AppStateStatus) =>
    act(async () => {
      setAppState(status);
      listener?.(status);
      await jest.advanceTimersByTimeAsync(0);
    });
}

afterEach(() => {
  jest.useRealTimers();
  if (listenByDefault) listen.mockImplementation(listenByDefault);
  setAppState('active');
});

beforeEach(async () => {
  get.mockReset();
  post.mockReset();
  announce.mockClear();
  jest.useRealTimers();
  await i18n.changeLanguage('ca');
});

it('mergeMessages: sense repetits i en l’ordre de l’API', () => {
  const merged = mergeMessages(FIRST, [FIRST[1]!, message('m3', 'anna', 'Anna', 2)]);
  expect(merged.map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
  expect(mergeMessages(FIRST, [])).toBe(FIRST);
});

it('readCursor: la data més recent del que arriba; sense res nou, la d’abans', () => {
  expect(readCursor(undefined, FIRST)).toBe(FIRST[1]!.dataCreacio);
  expect(readCursor(FIRST[1]!.dataCreacio, [FIRST[0]!])).toBe(FIRST[1]!.dataCreacio);
  expect(readCursor(FIRST[0]!.dataCreacio, [])).toBe(FIRST[0]!.dataCreacio);
});

it('fromOthers: només els que no són teus; sense saber qui ets, cap', () => {
  const pending = [message('m3', 'anna', 'Anna', 2), message('m4', 'me', 'Joan', 3)];
  expect(fromOthers(pending, 'me').map((m) => m.id)).toEqual(['m3']);
  expect(fromOthers(pending, undefined)).toEqual([]);
});

it('newMessagesAnnouncement: qui l’ha escrit i el text retallat, o quants n’han arribat', () => {
  const t = i18n.t.bind(i18n);
  const long = `Hi ha boira  a la vall,\n${'molt '.repeat(30)}espessa`;
  const line = shorten(long);
  expect(line).toHaveLength(ANNOUNCE_MAX);
  expect(line.endsWith('…')).toBe(true);
  expect(line.startsWith('Hi ha boira a la vall, molt')).toBe(true);
  expect(newMessagesAnnouncement(t, [message('a', 'mar', 'Martina', 2, 'Hola')])).toBe(
    'Missatge nou de Martina: Hola',
  );
  expect(newMessagesAnnouncement(t, [message('a', 'anna', 'Anna', 2, 'Hola')])).toBe(
    "Missatge nou d'Anna: Hola",
  );
  expect(newMessagesAnnouncement(t, [message('a', 'x', null, 2, 'Hola')])).toBe(
    'Missatge nou: Hola',
  );
  expect(
    newMessagesAnnouncement(t, [message('a', 'x', 'Pol', 2), message('b', 'y', 'Eva', 3)]),
  ).toBe('2 missatges nous');
});

it('sendErrorKey: cada resposta té el seu text', () => {
  expect(sendErrorKey(new ApiError(429, 'too_many_requests', 'x'))).toBe('plans.chat.tooMany');
  expect(sendErrorKey(new ApiError(403, 'account_blocked', 'x'))).toBe('plans.chat.blocked');
  expect(sendErrorKey(new ApiError(404, 'plan_not_found', 'x'))).toBe('plans.chat.gone');
  expect(sendErrorKey(new Error('offline'))).toBe('plans.chat.sendError');
});

it('envia un missatge, l’afegeix i buida el camp', async () => {
  serve(() => FIRST);
  post.mockResolvedValue(message('m3', 'me', 'Joan', 3, 'Ja hi soc'));
  await show();
  await screen.findByText('Hi anem a les 22?');

  await fireEvent.changeText(screen.getByLabelText('Missatge'), '  Ja hi soc ');
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));

  expect(post).toHaveBeenCalledWith('/plans/plan-1/missatges', { text: 'Ja hi soc' });
  expect(await screen.findByText('Ja hi soc')).toBeOnTheScreen();
  expect(screen.getByLabelText('Missatge').props.value).toBe('');
});

it('si mentre s’envia ja s’escriu el següent, aquest text no s’esborra', async () => {
  serve(() => FIRST);
  let resolve: (sent: MissatgePla) => void = () => undefined;
  post.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }) as never,
  );
  await show();
  await screen.findByText('Hi anem a les 22?');

  await fireEvent.changeText(screen.getByLabelText('Missatge'), 'Primer');
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));
  await fireEvent.changeText(screen.getByLabelText('Missatge'), 'Segon');
  await act(async () => resolve(message('m3', 'me', 'Joan', 3, 'Primer')));

  expect(await screen.findByText('Primer')).toBeOnTheScreen();
  expect(screen.getByLabelText('Missatge').props.value).toBe('Segon');
});

it('si no s’ha pogut enviar, ho diu i el text es queda', async () => {
  serve(() => FIRST);
  post.mockRejectedValue(new ApiError(429, 'too_many_requests', 'x'));
  await show();
  await screen.findByText('Hi anem a les 22?');

  await fireEvent.changeText(screen.getByLabelText('Missatge'), 'Un altre');
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));

  expect(
    await screen.findByText('Has enviat massa missatges en un minut. Espera una mica.'),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Missatge').props.value).toBe('Un altre');
});

it('amb una pàgina plena, «Carrega els anteriors» demana els d’abans del primer', async () => {
  const page = Array.from({ length: CHAT_PAGE }, (_, i) =>
    message(`p${String(i).padStart(3, '0')}`, 'anna', 'Anna', 10 + (i % 40), `Missatge ${i}`),
  );
  serve((cursor) =>
    cursor.abans ? [message('old', 'anna', 'Anna', 0, 'El primer de tots')] : page,
  );
  await show();

  await fireEvent.press(await screen.findByRole('button', { name: 'Carrega els anteriors' }));

  expect(messagesCalls).toContainEqual({ abans: page[0]!.id });
});

it('si la primera càrrega falla, es pot tornar a provar', async () => {
  let fail = true;
  serve(() => (fail ? new Error('offline') : FIRST));
  await show();

  expect(await screen.findByText('No hem pogut carregar el xat')).toBeOnTheScreen();
  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByText('Hi anem a les 22?')).toBeOnTheScreen();
});

it('un pla que ja no existeix (404) ho diu', async () => {
  serve(() => new ApiError(404, 'plan_not_found', 'x'));
  await show();
  expect(await screen.findByText('Aquest pla ja no existeix')).toBeOnTheScreen();
});

it('sense missatges, convida a escriure el primer', async () => {
  serve(() => []);
  await show();
  expect(
    await screen.findByText('Encara no hi ha cap missatge. Escriu el primer.'),
  ).toBeOnTheScreen();
});

it('ensenya els missatges i cada 5 s demana els nous amb el cursor, sense repetir-ne', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const later = message('m3', 'anna', 'Anna', 2, 'Perfecte');
  serve((cursor) => (cursor.des ? [FIRST[1]!, later] : FIRST));
  await show();

  expect(await screen.findByText('Hi anem a les 22?')).toBeOnTheScreen();
  expect(screen.getByText('Anna')).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Tu, .*: Sí, porto el trípode$/)).toBeOnTheScreen();
  expect(messagesCalls).toEqual([{}]);

  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });

  expect(messagesCalls[1]).toEqual({ des: FIRST[1]!.dataCreacio });
  expect(await screen.findByText('Perfecte')).toBeOnTheScreen();
  expect(screen.getAllByText('Sí, porto el trípode')).toHaveLength(1);
});

it('enviar no avança el cursor de lectura: els missatges d’abans dels altres arriben igual', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  // L'Anna escriu a les 19:03, però el sondeig encara no l'ha llegit quan s'envia a les 19:09.
  const missed = message('m3', 'anna', 'Anna', 3, 'Ja soc aquí');
  serve((cursor) => (cursor.des ? [missed] : FIRST));
  post.mockResolvedValue(message('m4', 'me', 'Joan', 9, 'On ets?'));
  await show();
  await screen.findByText('Hi anem a les 22?');

  await fireEvent.changeText(screen.getByLabelText('Missatge'), 'On ets?');
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));
  expect(await screen.findByText('On ets?')).toBeOnTheScreen();

  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  expect(messagesCalls[1]).toEqual({ des: FIRST[1]!.dataCreacio });
  expect(await screen.findByText('Ja soc aquí')).toBeOnTheScreen();
});

it('quan es tanca la pantalla, deixa de demanar-los', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  serve(() => FIRST);
  const view = await show();
  await screen.findByText('Hi anem a les 22?');
  await view.unmount();

  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 3);
  });
  expect(messagesCalls).toHaveLength(1);
});

it('si «Carrega els anteriors» falla, ho diu i es pot tornar a provar', async () => {
  const page = Array.from({ length: CHAT_PAGE }, (_, i) =>
    message(`p${String(i).padStart(3, '0')}`, 'anna', 'Anna', 10 + (i % 40), `Missatge ${i}`),
  );
  let fail = true;
  serve((cursor) => {
    if (!cursor.abans) return page;
    return fail ? new Error('offline') : [message('old', 'anna', 'Anna', 0, 'El primer de tots')];
  });
  await show();

  await fireEvent.press(await screen.findByRole('button', { name: 'Carrega els anteriors' }));
  expect(await screen.findByText('No hem pogut carregar els anteriors.')).toBeOnTheScreen();

  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  await waitFor(() =>
    expect(screen.queryByText('No hem pogut carregar els anteriors.')).not.toBeOnTheScreen(),
  );
  expect(messagesCalls.filter((call) => call.abans)).toEqual([
    { abans: page[0]!.id },
    { abans: page[0]!.id },
  ]);
  // Ja no n'hi ha més: el botó se'n va.
  expect(screen.queryByRole('button', { name: 'Torna-ho a provar' })).not.toBeOnTheScreen();
});

it('en segon pla deixa de demanar-los i, en tornar, els demana de seguida i continua', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const appState = captureAppState();
  serve(() => FIRST);
  await show();
  await screen.findByText('Hi anem a les 22?');
  expect(messagesCalls).toHaveLength(1);

  await appState('background');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 3);
  });
  expect(messagesCalls).toHaveLength(1);

  await appState('active');
  expect(messagesCalls).toEqual([{}, { des: FIRST[1]!.dataCreacio }]);

  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  expect(messagesCalls).toHaveLength(3);
});

it("si una consulta acaba en segon pla, no se'n programa cap altra fins que es torna", async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const appState = captureAppState();
  let release: () => void = () => undefined;
  serve(() => FIRST);
  const served = get.getMockImplementation()!;
  await show();
  await screen.findByText('Hi anem a les 22?');

  // La segona consulta encara és en curs quan l'app passa a segon pla.
  get.mockImplementationOnce((async (path: string, query?: Cursor) => {
    await new Promise<void>((done) => {
      release = done;
    });
    return served(path, query);
  }) as typeof apiGet);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  await appState('background');
  await act(async () => release());
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 3);
  });
  expect(messagesCalls).toHaveLength(2);

  await appState('active');
  expect(messagesCalls).toHaveLength(3);
});

it('mentre no se sap qui ets, no pinta els teus missatges com si fossin d’un altre', async () => {
  let resolveProfile: (profile: { id: string }) => void = () => undefined;
  serve(
    () => FIRST,
    () =>
      new Promise((done) => {
        resolveProfile = done;
      }),
  );
  await show();

  await waitFor(() => expect(messagesCalls).toHaveLength(1));
  expect(screen.getByTestId('chat-loading')).toBeOnTheScreen();
  expect(screen.queryByText('Sí, porto el trípode')).not.toBeOnTheScreen();

  await act(async () => resolveProfile({ id: 'me' }));
  expect(await screen.findByLabelText(/^Tu, .*: Sí, porto el trípode$/)).toBeOnTheScreen();
  expect(screen.queryByText('Joan')).not.toBeOnTheScreen();
});

it('si no se sap qui ets, ho diu i el reintent només torna a demanar el perfil', async () => {
  let fails = true;
  serve(
    () => FIRST,
    async () => {
      if (fails) throw new Error('offline');
      return { id: 'me' };
    },
  );
  await show();

  expect(await screen.findByText('No hem pogut carregar el xat')).toBeOnTheScreen();
  fails = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByLabelText(/^Tu, .*: Sí, porto el trípode$/)).toBeOnTheScreen();
  expect(messagesCalls).toEqual([{}]);
});

it('anuncia els missatges nous dels altres, però no l’historial ni els teus', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  let next: MissatgePla[] = [];
  serve((cursor) => (cursor.des ? next : FIRST));
  // L'historial arriba quan ja se sap qui ets, com quan el perfil ja és a la memòria cau.
  let releaseHistory: () => void = () => undefined;
  const history = new Promise<void>((done) => {
    releaseHistory = done;
  });
  const served = get.getMockImplementation()!;
  get.mockImplementation((async (path: string, query?: Cursor) => {
    if (path !== '/perfil' && !query?.des) await history;
    return served(path, query);
  }) as typeof apiGet);
  const mine = message('m3', 'me', 'Joan', 3, 'Ja hi soc');
  post.mockResolvedValue(mine);
  await show();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
  await act(async () => releaseHistory());
  await screen.findByText('Hi anem a les 22?');
  expect(announce).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText('Missatge'), 'Ja hi soc');
  await fireEvent.press(screen.getByRole('button', { name: 'Envia' }));
  // El que has enviat i un altre teu des d'un altre mòbil: cap anunci.
  next = [mine, message('m4', 'me', 'Joan', 4, 'Surto ara de casa')];
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  expect(await screen.findByText('Surto ara de casa')).toBeOnTheScreen();
  expect(announce).not.toHaveBeenCalled();

  const martina = message('m5', 'martina', 'Martina', 5, 'Porto termos de cafè');
  next = [martina];
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenLastCalledWith('Missatge nou de Martina: Porto termos de cafè');

  // El del marge que ja hi era no compta.
  next = [
    martina,
    message('m6', 'anna', 'Anna', 6),
    message('m7', 'martina', 'Martina', 7),
    message('m8', 'anna', 'Anna', 8),
  ];
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  expect(announce).toHaveBeenCalledTimes(2);
  expect(announce).toHaveBeenLastCalledWith('3 missatges nous');
});

it('si el perfil triga, anuncia els missatges nous quan ja se sap quins són teus', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  let next: MissatgePla[] = [];
  let resolveProfile: (profile: { id: string }) => void = () => undefined;
  serve(
    (cursor) => (cursor.des ? next : FIRST),
    () =>
      new Promise((done) => {
        resolveProfile = done;
      }),
  );
  await show();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(0);
  });
  next = [
    message('m3', 'martina', 'Martina', 3, 'Porto termos de cafè'),
    message('m4', 'me', 'Joan', 4, 'Surto ara de casa'),
  ];
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  expect(announce).not.toHaveBeenCalled();

  await act(async () => {
    resolveProfile({ id: 'me' });
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenLastCalledWith('Missatge nou de Martina: Porto termos de cafè');
});

it('el que arriba en segon pla s’anuncia en tornar, un sol cop', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  const appState = captureAppState();
  let release: () => void = () => undefined;
  let next: MissatgePla[] = [];
  serve((cursor) => (cursor.des ? next : FIRST));
  const served = get.getMockImplementation()!;
  await show();
  await screen.findByText('Hi anem a les 22?');

  next = [message('m3', 'martina', 'Martina', 3, 'Porto termos de cafè')];
  get.mockImplementationOnce((async (path: string, query?: Cursor) => {
    await new Promise<void>((done) => {
      release = done;
    });
    return served(path, query);
  }) as typeof apiGet);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS);
  });
  await appState('background');
  await act(async () => release());
  expect(announce).not.toHaveBeenCalled();

  await appState('active');
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenLastCalledWith('Missatge nou de Martina: Porto termos de cafè');
});

it('a iOS, el teclat es compta des de dalt: la capçalera i el camp són dins del KeyboardAvoidingView', async () => {
  serve(() => FIRST);
  await show();
  await screen.findByText('Hi anem a les 22?');

  const avoider = screen.getByTestId('chat-keyboard');
  expect(within(avoider).getByRole('header', { name: 'Xat del pla' })).toBeOnTheScreen();
  expect(within(avoider).getByLabelText('Missatge')).toBeOnTheScreen();
});
