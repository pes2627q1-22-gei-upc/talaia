import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ApiError } from '@/core/api/httpClient';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { observationsRepository } from '../observationsRepository';
import { useObservationViewModel } from '../useObservationViewModel';

jest.mock('@/core/api/httpClient', () => ({ ApiError: class ApiError extends Error {} }));
jest.mock('@/features/plans/planModel', () => ({
  localDate: (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
// La mida la llegeix expo-file-system quan el selector no la dona (TG-217).
jest.mock('expo-file-system', () => ({
  File: class {
    size = 5 * 1024 * 1024 + 1;
  },
}));
const mockInvalidate = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidate }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../observationsRepository', () => ({
  observationsRepository: { create: jest.fn(), upload: jest.fn(), events: jest.fn() },
}));

test('una pujada fallida es reprèn sense crear una segona observació', async () => {
  const upload = { ordre: 0, path: 'path', token: 'token', fotoId: 'photo' };
  jest.mocked(observationsRepository.create).mockResolvedValue({ pujades: [upload] } as never);
  jest
    .mocked(observationsRepository.upload)
    .mockRejectedValueOnce(new Error('xarxa'))
    .mockResolvedValueOnce();
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(4);
    result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
  });
  await act(async () => {
    await result.current.save();
  });
  expect(result.current.error).toBe('observation.uploadError');
  await act(async () => {
    await result.current.save();
  });
  expect(observationsRepository.create).toHaveBeenCalledTimes(1);
  expect(observationsRepository.upload).toHaveBeenCalledTimes(2);
});

test('després de reintentar les fotos conserva tots els assoliments nous', async () => {
  jest.mocked(router.back).mockClear();
  const resultCreated = {
    pujades: [{ ordre: 0, path: 'path', token: 'token', fotoId: 'photo' }],
    trofeusNous: [{ familiaCodi: 'observador', nivell: 1 }],
    insigniesNoves: [{ codi: 'petit_pas', anyEdicio: null }],
  };
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue(resultCreated as never);
  jest
    .mocked(observationsRepository.upload)
    .mockReset()
    .mockRejectedValueOnce(new Error('xarxa'))
    .mockResolvedValueOnce();
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(4);
    result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
  });
  await act(async () => {
    await result.current.save();
  });
  expect(result.current.celebration).toBeNull();
  await act(async () => {
    await result.current.save();
  });
  expect(observationsRepository.create).toHaveBeenCalledTimes(1);
  expect(result.current.celebration).toEqual(resultCreated);
  expect(router.back).not.toHaveBeenCalled();
});

test('si no hi ha assoliments torna a la pantalla anterior', async () => {
  jest.mocked(router.back).mockClear();
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [], trofeusNous: [], insigniesNoves: [] } as never);
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => result.current.setRating(4));
  await act(async () => {
    await result.current.save();
  });
  expect(result.current.celebration).toBeNull();
  expect(router.back).toHaveBeenCalledTimes(1);
});

test('en canviar el dia es neteja el fenomen i es desa la data escollida', async () => {
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(3);
    result.current.setEvent({ id: 'event', nom: 'Lluna' } as never);
  });
  await act(() => {
    result.current.changeDate('2026-01-15');
  });
  expect(result.current.event).toBeNull();
  await act(async () => {
    await result.current.save();
  });
  const payload = jest.mocked(observationsRepository.create).mock.calls[0]![0];
  const saved = new Date(payload.dataHora);
  expect([saved.getFullYear(), saved.getMonth(), saved.getDate()]).toEqual([2026, 0, 15]);
  expect(payload.esdevenimentId).toBeUndefined();
});

test('desa el fenomen seleccionat amb la valoració', async () => {
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(5);
    result.current.setEvent({ id: 'lluna', nom: 'Lluna plena' } as never);
  });
  await act(async () => {
    await result.current.save();
  });
  expect(observationsRepository.create).toHaveBeenCalledWith(
    expect.objectContaining({ esdevenimentId: 'lluna', valoracio: 5 }),
  );
});

test('preselecciona la data i el fenomen del pla quan és elegible', async () => {
  jest
    .mocked(observationsRepository.events)
    .mockResolvedValue({ data: [{ id: 'lluna', nom: 'Lluna plena' } as never] });
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  const { result } = await renderHook(() =>
    useObservationViewModel('punt', '2026-01-15T20:00:00.000Z', 'lluna'),
  );
  await waitFor(() => expect(result.current.event?.id).toBe('lluna'));
  await act(() => result.current.setRating(4));
  await act(async () => {
    await result.current.save();
  });
  expect(observationsRepository.create).toHaveBeenCalledWith(
    expect.objectContaining({ dataHora: '2026-01-15T20:00:00.000Z', esdevenimentId: 'lluna' }),
  );
});

test('no desa sense el fenomen fix si no està disponible', async () => {
  jest.mocked(observationsRepository.events).mockResolvedValue({ data: [] });
  jest.mocked(observationsRepository.create).mockReset();
  const { result } = await renderHook(() =>
    useObservationViewModel('punt', '2026-01-15T20:00:00.000Z', 'lluna'),
  );
  await waitFor(() => expect(result.current.initialEventError).toBe('unavailable'));
  await act(() => result.current.setRating(4));
  await act(async () => {
    await result.current.save();
  });
  expect(observationsRepository.create).not.toHaveBeenCalled();
});

test('informa de la foto que s’està pujant', async () => {
  const upload = { ordre: 0, path: 'path', token: 'token', fotoId: 'photo' };
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [upload] } as never);
  let finish!: () => void;
  jest
    .mocked(observationsRepository.upload)
    .mockReset()
    .mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(4);
    result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
  });
  let saving!: Promise<void>;
  await act(async () => {
    saving = result.current.save();
  });
  expect(result.current.uploadProgress).toEqual({ current: 1, total: 1 });
  await act(async () => {
    finish();
    await saving;
  });
  expect(result.current.uploadProgress).toBeNull();
});

test('la data i l’hora del pla es poden canviar i invaliden el fenomen', async () => {
  const { result } = await renderHook(() =>
    useObservationViewModel('punt', '2026-01-15T20:00:00.000Z'),
  );
  await act(() => {
    result.current.setEvent({ id: 'event' } as never);
    result.current.changeDate('2026-01-16');
  });
  await act(() => result.current.changeTime(23, 45));
  expect(result.current.event).toBeNull();
  expect(result.current.day).toBe('2026-01-16');
  expect(result.current.date.getHours()).toBe(23);
  expect(result.current.date.getMinutes()).toBe(45);
});

test('rebutja fotos massa grans abans de crear el registre', async () => {
  jest.spyOn(ImagePicker, 'launchImageLibraryAsync').mockResolvedValue({
    canceled: false,
    assets: [
      { uri: 'file://large', mimeType: 'image/jpeg', fileSize: 5 * 1024 * 1024 + 1 } as never,
    ],
  });
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(async () => {
    await result.current.pick(false);
  });
  expect(result.current.photos).toHaveLength(0);
  expect(result.current.error).toBe('observation.photoTooLarge');
});

test('comprova la mida si el selector no la proporciona', async () => {
  jest.spyOn(ImagePicker, 'launchImageLibraryAsync').mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file://large', mimeType: 'image/jpeg' } as never],
  });
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(async () => {
    await result.current.pick(false);
  });
  expect(result.current.photos).toHaveLength(0);
  expect(result.current.error).toBe('observation.photoTooLarge');
});

test('no tanca la pantalla de sota si el formulari es desmunta mentre desa', async () => {
  jest.mocked(router.back).mockClear();
  let finish!: (value: never) => void;
  jest.mocked(observationsRepository.create).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result, unmount } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => result.current.setRating(4));
  let saving!: Promise<void>;
  await act(async () => {
    saving = result.current.save();
  });
  await unmount();
  await act(async () => {
    finish({ pujades: [] } as never);
    await saving;
  });
  expect(router.back).not.toHaveBeenCalled();
});

test.each([
  ['observation_already_exists', 'duplicateError'],
  ['observation_limit_reached', 'limitError'],
  ['event_outside_observation_window', 'eventWindowError'],
  ['validation_error', 'validationError'],
])('mostra un missatge específic per a %s', async (code, key) => {
  jest
    .mocked(observationsRepository.create)
    .mockRejectedValueOnce(Object.assign(new ApiError(400, code, 'error'), { code }));
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => result.current.setRating(3));
  await act(async () => {
    await result.current.save();
  });
  expect(result.current.error).toBe(`observation.${key}`);
});

test('diferencia un error de xarxa d’un fenomen no disponible', async () => {
  jest.mocked(observationsRepository.events).mockRejectedValueOnce(new Error('xarxa'));
  const { result } = await renderHook(() =>
    useObservationViewModel('punt', '2026-01-15T20:00:00.000Z', 'lluna'),
  );
  await waitFor(() => expect(result.current.initialEventError).toBe('network'));
  jest.mocked(observationsRepository.events).mockResolvedValueOnce({ data: [] });
  await act(() => result.current.retryInitialEvent());
  await waitFor(() => expect(result.current.initialEventError).toBe('unavailable'));
  await act(() => result.current.setEvent(null));
  expect(result.current.initialEventError).toBeNull();
});

test('envia la valoració del lloc només si se n’ha posat una (HU53)', async () => {
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(2);
  });
  await act(async () => {
    await result.current.save();
  });
  expect(jest.mocked(observationsRepository.create).mock.calls[0]![0]).not.toHaveProperty(
    'valoracioLloc',
  );
  const second = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    second.result.current.setRating(2);
    second.result.current.setPlaceRating(5);
  });
  await act(async () => {
    await second.result.current.save();
  });
  expect(observationsRepository.create).toHaveBeenLastCalledWith(
    expect.objectContaining({ valoracio: 2, valoracioLloc: 5 }),
  );
});

test('amb un mirador personal no envia mai la valoració del lloc (HU53)', async () => {
  mockInvalidate.mockClear();
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  const { result } = await renderHook(() =>
    useObservationViewModel('m1', undefined, undefined, 'mirador'),
  );
  await act(() => {
    result.current.setRating(3);
    result.current.setPlaceRating(5);
  });
  await act(async () => {
    await result.current.save();
  });
  const payload = jest.mocked(observationsRepository.create).mock.calls[0]![0];
  expect(payload).toMatchObject({ miradorId: 'm1', valoracio: 3 });
  expect(payload).not.toHaveProperty('valoracioLloc');
  expect(mockInvalidate).not.toHaveBeenCalled();
});

test('en crear l’observació refresca la fitxa del punt, encara que falli una foto (HU53)', async () => {
  mockInvalidate.mockClear();
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({
      pujades: [{ ordre: 0, path: 'path', token: 'token', fotoId: 'photo' }],
    } as never);
  jest.mocked(observationsRepository.upload).mockReset().mockRejectedValue(new Error('xarxa'));
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(() => {
    result.current.setRating(4);
    result.current.setPlaceRating(5);
    result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
  });
  await act(async () => {
    await result.current.save();
  });
  expect(result.current.error).toBe('observation.uploadError');
  expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ['punts', 'detail', 'punt'] });
});
