import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { createQueryWrapper } from '@/test-utils/queryWrapper';
import { useEditViewpointViewModel } from '../useEditViewpointViewModel';
import { viewpointsRepository } from '../viewpointsRepository';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), canDismiss: jest.fn(() => true), replace: jest.fn() },
}));
jest.mock('../viewpointsRepository', () => ({
  viewpointsKey: ['viewpoints'],
  viewpointsRepository: { rename: jest.fn(), remove: jest.fn() },
}));
const point = {
  id: 'one',
  nom: 'Bosc',
  lat: 41,
  lon: 2,
  dataCreacio: '2026-12-01T10:00:00Z',
  dataActualitzacio: '2026-12-02T10:00:00Z',
};
beforeEach(() => jest.clearAllMocks());

it('desa el nom sense espais sobrants i torna a la llista', async () => {
  jest.mocked(viewpointsRepository.rename).mockResolvedValue(point);
  const { result } = await renderHook(() => useEditViewpointViewModel(point), {
    wrapper: createQueryWrapper(),
  });
  expect(result.current.coordinates).toBe('41.00000, 2.00000');
  expect(result.current.createdAt).not.toBe('—');
  expect(result.current.updatedAt).not.toBe('—');
  await act(() => result.current.setName('  Nou nom  '));
  await act(() => result.current.save.mutate());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(viewpointsRepository.rename).toHaveBeenCalledWith(expect.anything(), 'one', {
    nom: 'Nou nom',
  });
});
