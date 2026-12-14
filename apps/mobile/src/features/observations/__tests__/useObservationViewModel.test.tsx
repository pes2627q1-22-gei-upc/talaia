import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ApiError } from '@/core/api/httpClient';
import { localDate } from '@/features/plans/planModel';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { observationsRepository } from '../observationsRepository';
import {
  observationChanges,
  useObservationViewModel,
  validationErrorKey,
} from '../useObservationViewModel';

const mockInvalidateQueries = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));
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
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../observationsRepository', () => ({
  observationsRepository: {
    create: jest.fn(),
    upload: jest.fn(),
    events: jest.fn(),
    update: jest.fn(),
    addPhoto: jest.fn(),
    removePhoto: jest.fn(),
  },
}));

test('una pujada fallida es reprèn sense crear una segona observació', async () => {
  const upload = { ordre: 0, path: 'path', token: 'token', fotoId: 'photo' };
  jest.mocked(observationsRepository.create).mockResolvedValue({ pujades: [upload] } as never);
  jest
    .mocked(observationsRepository.upload)
    .mockRejectedValueOnce(new Error('xarxa'))
    .mockResolvedValueOnce('confirmed');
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
    .mockResolvedValueOnce('confirmed');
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
  let finish!: (value: 'confirmed') => void;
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
    finish('confirmed');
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
  ['observation_already_exists', 'error', 'duplicateError'],
  ['observation_limit_reached', 'error', 'limitError'],
  ['event_outside_observation_window', 'error', 'eventWindowError'],
  ['validation_error', 'dataHora no pot ser més d’1 h en el futur', 'validationError'],
  ['validation_error', 'valoracio: valoracio ha de ser un enter de 1 a 5', 'invalidError'],
  // Una API anterior a la TG-328 (la v0.3.0) no coneix la valoració del lloc: no és la data.
  ['validation_error', 'Unrecognized key: "valoracioLloc"', 'invalidError'],
])('mostra un missatge específic per a %s («%s»)', async (code, message, key) => {
  jest
    .mocked(observationsRepository.create)
    .mockRejectedValueOnce(Object.assign(new ApiError(400, code, message), { code, message }));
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

test.each([
  ['dataHora ha de ser una data ISO 8601 amb zona', 'validationError'],
  [
    'valoracio: valoracio ha de ser un enter de 1 a 5; dataHora: dataHora ha de ser entre el 2000 i el 2100',
    'validationError',
  ],
  ['notes: notes pot tenir com a molt 2000 caràcters', 'invalidError'],
  ['', 'invalidError'],
])('validationErrorKey(%j) és %s', (message, key) => {
  expect(validationErrorKey(message)).toBe(key);
});

describe('modificar una observació (TG-204)', () => {
  const saved = {
    id: 'obs',
    punt: { id: 'montsec', nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: 'geminides',
    dataHora: '2026-12-08T21:00:00.000Z',
    nit: '2026-12-08',
    valoracio: 3,
    notes: 'Fred',
    fotos: [
      { id: 'f1', ordre: 0, url: 'https://example.com/1', dataCreacio: '2026-12-08T21:10:00Z' },
      { id: 'f2', ordre: 2, url: 'https://example.com/2', dataCreacio: '2026-12-08T21:11:00Z' },
    ],
  } as never as import('@talaia/shared').RegistreObservacio;
  const values = {
    date: new Date(saved.dataHora),
    rating: 3,
    notes: 'Fred',
    event: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockInvalidateQueries.mockResolvedValue(undefined);
  });

  test('observationChanges només porta els camps que canvien', () => {
    expect(observationChanges(saved, values, false)).toEqual({});
    expect(observationChanges(saved, { ...values, rating: 5, notes: '  ' }, false)).toEqual({
      valoracio: 5,
      notes: null,
    });
    // L'esdeveniment només s'envia si s'ha tocat: treure'l és `null`.
    expect(observationChanges(saved, values, true)).toEqual({ esdevenimentId: null });
    expect(
      observationChanges(
        saved,
        { ...values, date: new Date('2026-12-08T22:30:00.000Z'), notes: ' Molt fred ' },
        false,
      ),
    ).toEqual({ dataHora: '2026-12-08T22:30:00.000Z', notes: 'Molt fred' });
  });

  test('arrenca amb els valors desats i envia només el que canvia', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    expect(result.current.editing).toBe(true);
    expect(result.current.rating).toBe(3);
    expect(result.current.notes).toBe('Fred');
    expect(result.current.date.toISOString()).toBe(saved.dataHora);
    expect(result.current.savedPhotos).toHaveLength(2);
    await act(() => result.current.setRating(5));
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { valoracio: 5 });
    expect(observationsRepository.create).not.toHaveBeenCalled();
    expect(observationsRepository.events).not.toHaveBeenCalled();
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['observacions'] });
    expect(router.back).toHaveBeenCalled();
  });

  test("una observació d'un mirador es modifica igual, sense punt", async () => {
    const atViewpoint = {
      ...saved,
      punt: null,
      mirador: { id: 'mirador', nom: 'Terrat' },
      esdevenimentId: null,
      fotos: [],
    } as never as typeof saved;
    jest.mocked(observationsRepository.update).mockResolvedValue(atViewpoint);
    const { result } = await renderHook(() =>
      useObservationViewModel('', undefined, undefined, atViewpoint),
    );
    await act(() => result.current.setNotes(''));
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { notes: null });
    expect(router.back).toHaveBeenCalled();
  });

  test('sense canvis no fa el PATCH, però hi puja les fotos noves fins a 5 en total', async () => {
    jest
      .mocked(observationsRepository.addPhoto)
      .mockResolvedValueOnce({ fotoId: 'n1', ordre: 1, path: 'p1', token: 't1' })
      .mockResolvedValueOnce({ fotoId: 'n2', ordre: 3, path: 'p2', token: 't2' });
    jest.mocked(observationsRepository.upload).mockResolvedValue('confirmed');
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    expect(result.current.maxNewPhotos).toBe(3);
    const photo = (n: number) => ({ uri: `file://${n}`, tipus: 'image/jpeg' as const });
    await act(() => result.current.setPhotos([photo(1), photo(2)]));
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).not.toHaveBeenCalled();
    expect(observationsRepository.addPhoto).toHaveBeenNthCalledWith(1, 'obs', 'image/jpeg');
    expect(observationsRepository.upload).toHaveBeenNthCalledWith(2, 'obs', photo(2), {
      fotoId: 'n2',
      ordre: 3,
      path: 'p2',
      token: 't2',
    });
    expect(router.back).toHaveBeenCalled();
  });

  test('una pujada fallida es reprèn sense repetir el PATCH ni demanar una altra posició', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    jest
      .mocked(observationsRepository.addPhoto)
      .mockResolvedValue({ fotoId: 'n1', ordre: 1, path: 'p1', token: 't1' });
    jest
      .mocked(observationsRepository.upload)
      .mockRejectedValueOnce(new Error('xarxa'))
      .mockResolvedValueOnce('confirmed');
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    await act(() => {
      result.current.setRating(4);
      result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
    });
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.error).toBe('observation.uploadError');
    expect(router.back).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledTimes(1);
    expect(observationsRepository.addPhoto).toHaveBeenCalledTimes(1);
    expect(observationsRepository.upload).toHaveBeenCalledTimes(2);
    expect(router.back).toHaveBeenCalled();
  });

  test('un error del PATCH es mostra amb el mateix missatge que en crear-la', async () => {
    jest.mocked(observationsRepository.update).mockRejectedValue(
      Object.assign(new ApiError(409, 'observation_already_exists', 'error'), {
        code: 'observation_already_exists',
      }),
    );
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    await act(() => result.current.changeTime(23, 15));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.error).toBe('observation.duplicateError');
    expect(result.current.created).toBe(false);
  });

  test('treure una foto desada la treu de la llista i refresca l’historial i el detall', async () => {
    jest.mocked(observationsRepository.removePhoto).mockResolvedValue();
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    let removed = false;
    await act(async () => {
      removed = await result.current.removeSavedPhoto('f1');
    });
    expect(removed).toBe(true);
    expect(observationsRepository.removePhoto).toHaveBeenCalledWith('obs', 'f1');
    expect(result.current.savedPhotos.map(({ id }) => id)).toEqual(['f2']);
    expect(result.current.maxNewPhotos).toBe(4);
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['observacions'] });
  });

  test('si no es pot treure la foto, es queda i ho diu', async () => {
    jest.mocked(observationsRepository.removePhoto).mockRejectedValue(new Error('503'));
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    let removed = true;
    await act(async () => {
      removed = await result.current.removeSavedPhoto('f1');
    });
    expect(removed).toBe(false);
    expect(result.current.savedPhotos).toHaveLength(2);
    // Al full de confirmació, no a l'error del formulari.
    expect(result.current.removePhotoError).toBe('observation.removePhotoError');
    expect(result.current.error).toBe('');
    await act(() => result.current.clearRemovePhotoError());
    expect(result.current.removePhotoError).toBe('');
  });

  test('si el PATCH va bé però falla una foto, invalida igualment l’observació', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    jest
      .mocked(observationsRepository.addPhoto)
      .mockResolvedValue({ fotoId: 'n1', ordre: 1, path: 'p1', token: 't1' });
    jest.mocked(observationsRepository.upload).mockRejectedValueOnce(new Error('xarxa'));
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    await act(() => {
      result.current.setRating(5);
      result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
    });
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.error).toBe('observation.uploadError');
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['observacions'] });
    expect(router.back).not.toHaveBeenCalled();
  });

  test('si el PATCH falla, no invalida res', async () => {
    jest.mocked(observationsRepository.update).mockRejectedValue(new Error('503'));
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    await act(() => result.current.setRating(5));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.error).toBe('observation.saveError');
    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });

  test('amb segons a la data desada, tornar al mateix minut conserva la data i el fenomen', async () => {
    // Desada a les 22:14:37 (hora del mòbil); `changeTime` posa els segons a 0.
    const withSeconds = { ...saved, dataHora: new Date(2026, 11, 8, 22, 14, 37).toISOString() };
    jest.mocked(observationsRepository.update).mockResolvedValue(withSeconds);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, withSeconds),
    );
    await act(() => result.current.changeTime(23, 15));
    await act(() => result.current.changeTime(22, 14));
    expect(result.current.eventEdited).toBe(false);
    expect(result.current.date.toISOString()).toBe(withSeconds.dataHora);
    await act(() => result.current.setRating(5));
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { valoracio: 5 });
  });

  test('canviar la data i tornar-la a posar conserva el fenomen desat', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    const original = localDate(new Date(saved.dataHora));
    await act(() => result.current.changeDate('2026-12-10'));
    expect(result.current.eventEdited).toBe(true);
    await act(() => result.current.changeDate(original));
    expect(result.current.eventEdited).toBe(false);
    await act(() => result.current.setRating(5));
    await act(async () => {
      await result.current.save();
    });
    // Ni `esdevenimentId: null` ni `dataHora`: només la valoració.
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { valoracio: 5 });
  });

  test('corregir l’hora manté el fenomen desat i el 422 avisa si ja no hi encaixa', async () => {
    jest.mocked(observationsRepository.update).mockRejectedValue(
      Object.assign(new ApiError(422, 'event_outside_observation_window', 'error'), {
        code: 'event_outside_observation_window',
      }),
    );
    const geminides = { id: 'geminides' } as never as import('@talaia/shared').Esdeveniment;
    jest.mocked(observationsRepository.events).mockResolvedValue({ data: [geminides] } as never);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, 'geminides', saved),
    );
    await waitFor(() => expect(result.current.event).toBe(geminides));
    await act(() => result.current.changeTime(22, 30));
    expect(result.current.eventEdited).toBe(false);
    expect(result.current.event).toBe(geminides);
    await act(async () => {
      await result.current.save();
    });
    // Només la `dataHora`: el fenomen desat no s'envia ni es treu, i l'API el torna a validar.
    const changes = jest.mocked(observationsRepository.update).mock.calls[0]![1];
    expect(changes).toEqual({ dataHora: expect.any(String) });
    expect(new Date(changes.dataHora!).getMinutes()).toBe(30);
    expect(result.current.error).toBe('observation.eventWindowError');
  });

  test('canviar el dia i l’hora i tornar als desats restaura el fenomen: no s’envia esdevenimentId', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    const original = new Date(saved.dataHora);
    await act(() => result.current.changeDate('2026-12-10'));
    await act(() => result.current.changeTime(23, 15));
    expect(result.current.eventEdited).toBe(true);
    await act(() => result.current.changeDate(localDate(original)));
    await act(() => result.current.changeTime(original.getHours(), original.getMinutes()));
    expect(result.current.eventEdited).toBe(false);
    expect(result.current.date.toISOString()).toBe(saved.dataHora);
    await act(() => result.current.setRating(5));
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { valoracio: 5 });
  });

  test('amb «Cap en concret», tornar al dia i l’hora desats envia esdevenimentId: null', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    const original = new Date(saved.dataHora);
    await act(() => result.current.setEvent(null));
    await act(() => result.current.changeDate('2026-12-10'));
    await act(() => result.current.changeTime(23, 15));
    await act(() => result.current.changeDate(localDate(original)));
    await act(() => result.current.changeTime(original.getHours(), original.getMinutes()));
    expect(result.current.eventEdited).toBe(true);
    expect(result.current.event).toBeNull();
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { esdevenimentId: null });
  });

  test('triar un altre fenomen i tornar a l’hora desada el manté', async () => {
    jest.mocked(observationsRepository.update).mockResolvedValue(saved);
    const { result } = await renderHook(() =>
      useObservationViewModel('montsec', undefined, undefined, saved),
    );
    const original = new Date(saved.dataHora);
    await act(() => result.current.setEvent({ id: 'X' } as never));
    await act(() => result.current.changeTime(original.getHours(), original.getMinutes()));
    expect(result.current.event).toEqual({ id: 'X' });
    await act(async () => {
      await result.current.save();
    });
    expect(observationsRepository.update).toHaveBeenCalledWith('obs', { esdevenimentId: 'X' });
  });

  test('en registrar-ne una de nova, canviar l’hora encara treu el fenomen triat', async () => {
    const { result } = await renderHook(() => useObservationViewModel('montsec'));
    await act(() => result.current.setEvent({ id: 'lluna' } as never));
    await act(() => result.current.changeTime(1, 0));
    expect(result.current.event).toBeNull();
  });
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
  mockInvalidateQueries.mockClear();
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  const { result } = await renderHook(() =>
    useObservationViewModel('m1', undefined, undefined, undefined, 'mirador'),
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
  expect(mockInvalidateQueries).not.toHaveBeenCalled();
});

test('en crear l’observació refresca la fitxa del punt, encara que falli una foto (HU53)', async () => {
  mockInvalidateQueries.mockClear();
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
  expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['punts', 'detail', 'punt'] });
});

test.each([
  ['observation_deleted', true],
  ['unconfirmed', false],
] as const)('en crear-la, una pujada %s invalida l’observació: %s', async (resultat, invalida) => {
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({
      id: 'obs-1',
      pujades: [{ fotoId: 'f1', ordre: 0, path: 'p1', token: 't1' }],
    } as never);
  jest.mocked(observationsRepository.upload).mockReset().mockResolvedValue(resultat);
  const { result } = await renderHook(() =>
    useObservationViewModel('m1', undefined, undefined, undefined, 'mirador'),
  );
  await act(() => {
    result.current.setRating(3);
    result.current.setPhotos([{ uri: 'file://foto', tipus: 'image/jpeg' }]);
  });
  mockInvalidateQueries.mockClear();
  await act(async () => {
    await result.current.save();
  });
  // La pujada no falla encara que la confirmació no hagi anat bé: el fitxer ja hi és.
  expect(result.current.error).toBe('');
  expect(observationsRepository.upload).toHaveBeenCalledTimes(1);
  if (invalida) {
    expect(mockInvalidateQueries).toHaveBeenCalledWith({ queryKey: ['observacions'] });
  } else {
    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  }
});
