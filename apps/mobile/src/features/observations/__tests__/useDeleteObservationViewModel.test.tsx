import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';

import { observationsRepository } from '../observationsRepository';
import { useDeleteObservationViewModel } from '../useDeleteObservationViewModel';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('../observationsRepository', () => ({ observationsRepository: { remove: jest.fn() } }));

const DETAIL = ['observacions', 'detail', 'user', 'ca', 'one'];
const OTHER_DETAIL = ['observacions', 'detail', 'user', 'ca', 'two'];
const LIST = ['observacions', 'list', 'user', 'ca'];
const POINT = ['punts', 'detail', 'p1', 'ca'];
const OTHER_POINT = ['punts', 'detail', 'p2', 'ca'];

async function setup(puntId: string | null = null) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  for (const key of [DETAIL, OTHER_DETAIL, LIST, POINT, OTHER_POINT])
    client.setQueryData(key, { key });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = await renderHook(
    () => useDeleteObservationViewModel('one', '/historial-observacions', puntId),
    {
      wrapper,
    },
  );
  return { client, ...hook };
}

const stale = (client: QueryClient, key: string[]) => client.getQueryState(key)?.isInvalidated;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(router.canDismiss).mockReturnValue(true);
  await i18n.changeLanguage('ca');
});

it('no esborra res fins que es confirma al full', async () => {
  const { result } = await setup();
  expect(result.current.sheet.visible).toBe(false);
  expect(result.current.action.label).toBe('Esborra l’observació');
  await act(() => result.current.action.onPress());
  expect(result.current.sheet).toMatchObject({
    visible: true,
    title: 'Vols esborrar l’observació?',
    confirmLabel: 'Esborra',
    cancelLabel: 'Cancel·la',
    error: null,
  });
  expect(result.current.sheet.message).toContain('No es pot desfer');
  await act(() => result.current.sheet.onCancel());
  expect(result.current.sheet.visible).toBe(false);
  expect(observationsRepository.remove).not.toHaveBeenCalled();
});

it('en confirmar, esborra, torna enrere i invalida les observacions, menys aquest detall', async () => {
  jest.mocked(observationsRepository.remove).mockResolvedValue(undefined);
  const { client, result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(observationsRepository.remove).toHaveBeenCalledWith('one');
  expect(result.current.sheet.visible).toBe(false);
  expect(stale(client, LIST)).toBe(true);
  expect(stale(client, OTHER_DETAIL)).toBe(true);
  // Tornar-lo a demanar seria un 404 mentre la pantalla encara es veu.
  expect(stale(client, DETAIL)).toBe(false);
});

it('d’un punt, invalida també la fitxa del punt (la mitjana del lloc, HU53)', async () => {
  jest.mocked(observationsRepository.remove).mockResolvedValue(undefined);
  const { client, result } = await setup('p1');
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(stale(client, POINT)).toBe(true);
  expect(stale(client, OTHER_POINT)).toBe(false);
});

it('d’un mirador (sense punt), no toca cap fitxa', async () => {
  jest.mocked(observationsRepository.remove).mockResolvedValue(undefined);
  const { client, result } = await setup(null);
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(stale(client, POINT)).toBe(false);
});

it('sense pantalla a sota, substitueix per l’historial', async () => {
  jest.mocked(router.canDismiss).mockReturnValue(false);
  jest.mocked(observationsRepository.remove).mockResolvedValue(undefined);
  const { result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/historial-observacions'));
  expect(router.back).not.toHaveBeenCalled();
});

it('mentre s’esborra, el full no es pot tancar ni tornar a confirmar', async () => {
  let resolve!: () => void;
  jest
    .mocked(observationsRepository.remove)
    .mockReturnValue(new Promise<void>((r) => (resolve = r)));
  const { result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(result.current.sheet.disabled).toBe(true));
  expect(result.current.sheet.cancelDisabled).toBe(true);
  await act(() => result.current.sheet.onCancel());
  expect(result.current.sheet.visible).toBe(true);
  await act(async () => resolve());
  await waitFor(() => expect(result.current.sheet.visible).toBe(false));
});

it('si falla (p. ex. 503 storage_unavailable), l’error surt al full i no es mou', async () => {
  jest
    .mocked(observationsRepository.remove)
    .mockRejectedValueOnce(new ApiError(503, 'storage_unavailable', 'Storage'))
    .mockResolvedValueOnce(undefined);
  const { client, result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() =>
    expect(result.current.sheet.error).toBe(
      'No s’ha pogut esborrar l’observació. Comprova la connexió i torna-ho a provar.',
    ),
  );
  expect(result.current.sheet.visible).toBe(true);
  expect(result.current.sheet.disabled).toBe(false);
  expect(router.back).not.toHaveBeenCalled();
  expect(stale(client, LIST)).toBe(false);
  // Es pot tornar a provar des del mateix full.
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
});

it('cancel·lar després d’un error treu l’error en tornar-lo a obrir', async () => {
  jest.mocked(observationsRepository.remove).mockRejectedValue(new Error('xarxa'));
  const { result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(result.current.sheet.error).not.toBeNull());
  await act(() => result.current.sheet.onCancel());
  await act(() => result.current.action.onPress());
  expect(result.current.sheet.error).toBeNull();
});

it('una que ja no hi és (404 observation_not_found) es tracta com esborrada', async () => {
  jest
    .mocked(observationsRepository.remove)
    .mockRejectedValue(new ApiError(404, 'observation_not_found', 'No hi és'));
  const { client, result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(result.current.sheet.error).toBeNull();
  expect(stale(client, LIST)).toBe(true);
});

it('a iOS, VoiceOver anuncia l’error', async () => {
  const platform = Platform.OS;
  Platform.OS = 'ios';
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  jest.mocked(observationsRepository.remove).mockRejectedValue(new Error('xarxa'));
  const { result } = await setup();
  await act(() => result.current.action.onPress());
  await act(() => result.current.sheet.onConfirm());
  await waitFor(() =>
    expect(announce).toHaveBeenCalledWith(
      'No s’ha pogut esborrar l’observació. Comprova la connexió i torna-ho a provar.',
    ),
  );
  announce.mockRestore();
  Platform.OS = platform;
});
