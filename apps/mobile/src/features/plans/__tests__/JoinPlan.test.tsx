import type { PlaAmbRol } from '@talaia/shared';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ApiError, apiGet, apiPost } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { plan } from '../__fixtures__/plans';
import { PlansScreen } from '../PlansScreen';
import { joinErrorKey } from '../useJoinPlanViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
  apiPost: jest.fn(),
}));
jest.mock('@/shared/ui/Sheet', () => ({
  // Sense animació: `onClosed` arriba quan el full deixa de ser visible.
  Sheet: ({
    visible,
    children,
    onClosed,
  }: {
    visible: boolean;
    children: React.ReactNode;
    onClosed?: () => void;
  }) => {
    const { useEffect, useRef } = jest.requireActual('react');
    const wasVisible = useRef(visible);
    useEffect(() => {
      if (wasVisible.current && !visible) onClosed?.();
      wasVisible.current = visible;
    }, [visible, onClosed]);
    return visible ? children : null;
  },
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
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

function serve(upcoming: PlaAmbRol[]) {
  get.mockImplementation((async (path: string, query?: Record<string, unknown>) => {
    if (path === '/esdeveniments') return { data: [] };
    return query?.quan === 'futurs' ? upcoming : [];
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
  post.mockReset();
  push.mockReset();
  await i18n.changeLanguage('ca');
});

it('un pla on s’ha unit diu «Hi participes» i no es pot esborrar', async () => {
  serve([
    { ...plan({ id: 'meu' }), rol: 'creador' },
    { ...plan({ id: 'convidat' }), rol: 'participant' },
  ]);
  await renderScreen();

  expect(await screen.findByTestId('plan-row-convidat')).toBeOnTheScreen();
  expect(screen.getByTestId('plan-delete-meu')).toBeOnTheScreen();
  expect(screen.queryByTestId('plan-delete-convidat')).toBeNull();
  expect(screen.getAllByText(/· Hi participes$/)).toHaveLength(1);
});

it('s’uneix amb el codi i, quan el full ja ha marxat, obre la fitxa del pla', async () => {
  serve([{ ...plan(), rol: 'creador' }]);
  post.mockResolvedValue({ plaId: 'pla-nou', rol: 'participant' });
  await renderScreen();

  await fireEvent.press(
    await screen.findByRole('button', { name: 'Uneix-te a un pla amb un codi' }),
  );
  await fireEvent.changeText(screen.getByLabelText('Codi del pla'), ' k7mq2xpa ');
  await fireEvent.press(screen.getByRole('button', { name: "Uneix-t'hi" }));

  expect(post).toHaveBeenCalledWith('/plans/unir-se', { codi: ' k7mq2xpa ' });
  expect(push).toHaveBeenCalledWith({ pathname: '/pla/[id]', params: { id: 'pla-nou' } });
  expect(screen.queryByLabelText('Codi del pla')).toBeNull();
});

it('sense plans, també s’hi pot unir; un codi buit no arriba a l’API', async () => {
  serve([]);
  await renderScreen();

  await fireEvent.press(
    await screen.findByRole('button', { name: 'Uneix-te a un pla amb un codi' }),
  );
  await fireEvent.press(screen.getByRole('button', { name: "Uneix-t'hi" }));

  expect(screen.getByText('Escriu el codi.')).toBeOnTheScreen();
  expect(post).not.toHaveBeenCalled();
});

it('un codi que no és de cap pla es diu al camp, i el full continua obert', async () => {
  serve([]);
  post.mockRejectedValue(new ApiError(404, 'invite_code_not_found', 'x'));
  await renderScreen();

  await fireEvent.press(
    await screen.findByRole('button', { name: 'Uneix-te a un pla amb un codi' }),
  );
  await fireEvent.changeText(screen.getByLabelText('Codi del pla'), 'AAAABBBB');
  await fireEvent.press(screen.getByRole('button', { name: "Uneix-t'hi" }));

  expect(await screen.findByText("Aquest codi no és de cap pla. Revisa'l.")).toBeOnTheScreen();
  expect(push).not.toHaveBeenCalled();
});

it('joinErrorKey: cada resposta de l’API té el seu text', () => {
  expect(joinErrorKey(new ApiError(404, 'invite_code_not_found', 'x'))).toBe('plans.join.notFound');
  expect(joinErrorKey(new ApiError(400, 'validation_error', 'x'))).toBe('plans.join.notFound');
  expect(joinErrorKey(new ApiError(409, 'participant_limit_reached', 'x'))).toBe('plans.join.full');
  expect(joinErrorKey(new ApiError(429, 'too_many_requests', 'x'))).toBe('plans.join.tooMany');
  expect(joinErrorKey(new Error('offline'))).toBe('plans.join.error');
});
