import * as ImagePicker from 'expo-image-picker';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { observationsRepository } from '../observationsRepository';
import { useObservationViewModel } from '../useObservationViewModel';

jest.mock('@/features/plans/planModel', () => ({
  localDate: (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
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
  await waitFor(() => expect(result.current.initialEventError).toBe(true));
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
  jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockResolvedValue({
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
  jest
    .spyOn(ImagePicker, 'launchImageLibraryAsync')
    .mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://large', mimeType: 'image/jpeg' } as never],
    });
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(5 * 1024 * 1024 + 1),
    } as Response);
  const { result } = await renderHook(() => useObservationViewModel('punt'));
  await act(async () => {
    await result.current.pick(false);
  });
  expect(result.current.photos).toHaveLength(0);
  expect(result.current.error).toBe('observation.photoTooLarge');
  fetchMock.mockRestore();
});
