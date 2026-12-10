import type { MissatgePla } from '@talaia/shared';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiGet, apiPost } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { CHAT_PAGE, CHAT_POLL_MS, mergeMessages, readCursor, sendErrorKey } from '../chatModel';
import { PlanChatScreen } from '../PlanChatScreen';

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

let messagesCalls: { des?: string; abans?: string }[] = [];

function serve(pages: (cursor: { des?: string; abans?: string }) => MissatgePla[] | Error) {
  messagesCalls = [];
  get.mockImplementation((async (path: string, query?: { des?: string; abans?: string }) => {
    if (path === '/perfil') return { id: 'me' };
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
Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });

afterEach(() => {
  jest.useRealTimers();
});

beforeEach(async () => {
  get.mockReset();
  post.mockReset();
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
  view.unmount();

  await act(async () => {
    await jest.advanceTimersByTimeAsync(CHAT_POLL_MS * 3);
  });
  expect(messagesCalls).toHaveLength(1);
});
