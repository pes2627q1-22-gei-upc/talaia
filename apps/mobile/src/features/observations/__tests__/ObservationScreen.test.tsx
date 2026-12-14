import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StyleSheet } from 'react-native';

import i18n from '@/core/i18n';

import { ObservationScreen } from '../ObservationScreen';
import { observationsRepository } from '../observationsRepository';

const mockInvalidateQueries = jest.fn();
const mockMiradorsQuery = jest.fn(() => ({
  isPending: false,
  isError: false,
  refetch: jest.fn(),
  data: [{ id: 'm1', nom: 'Casa', lat: 41, lon: 2 }],
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQuery: () => mockMiradorsQuery(),
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));
jest.mock('@/features/auth/useAuthViewModel', () => ({
  useAuthViewModel: () => ({ user: { id: 'user' } }),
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
jest.mock('@/features/map/mapRepository', () => ({
  useMapPointsQuery: () => ({
    isPending: false,
    isError: false,
    refetch: jest.fn(),
    data: {
      features: [
        { properties: { id: 'montsec', nom: 'Serra del Montsec', municipi: 'Àger' } },
        { properties: { id: 'prades', nom: 'Coll de Prades', municipi: 'Prades' } },
      ],
    },
  }),
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('expo-image-picker', () => ({
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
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

test('la valoració és accessible i habilita el desament', async () => {
  await i18n.changeLanguage('ca');
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  expect(screen.getByRole('button', { name: 'Lloc: Montsec' })).toBeTruthy();
  const save = screen.getByRole('button', { name: 'Desa l’observació' });
  expect(save.props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: '4 estrelles' }));
  expect(
    screen.getByRole('button', { name: '4 estrelles' }).props.accessibilityState.selected,
  ).toBe(true);
  expect(
    screen.getByRole('button', { name: 'Desa l’observació' }).props.accessibilityState.disabled,
  ).toBe(false);
});

test('afegir fotos obre el full de Càmera o Galeria i permet triar la galeria', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: true, assets: null });
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix fotos' }));
  expect(screen.getByRole('button', { name: 'Càmera' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Galeria' }));
  await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled());
  expect(screen.queryByRole('button', { name: 'Galeria' })).toBeNull();
});

test('es pot triar un fenomen disponible de manera opcional', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(observationsRepository.events)
    .mockResolvedValue({ data: [{ id: 'lluna', nom: 'Lluna plena' } as never] });
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Fenomen (opcional): Cap en concret' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Lluna plena' })).toBeTruthy());
  await fireEvent.press(screen.getByRole('radio', { name: 'Lluna plena' }));
  expect(screen.getByRole('button', { name: 'Fenomen (opcional): Lluna plena' })).toBeTruthy();
});

test('una foto es pot ampliar, tancar i eliminar', async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file://foto.jpg', mimeType: 'image/jpeg', fileSize: 1024 } as never],
  });
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix fotos' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Galeria' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Mostra la foto 1' })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Mostra la foto 1' }));
  const removeButtons = screen.getAllByRole('button', { name: 'Elimina la foto 1' });
  await fireEvent.press(removeButtons[removeButtons.length - 1]!);
  expect(screen.queryByRole('button', { name: 'Mostra la foto 1' })).toBeNull();
});

test('en venir d’un pla es poden canviar el dia, l’hora i el fenomen', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(observationsRepository.events)
    .mockResolvedValue({ data: [{ id: 'lluna', nom: 'Lluna plena' } as never] });
  await render(
    <ObservationScreen
      puntId="punt"
      nom="Montsec"
      dataHora="2026-01-15T20:00:00.000Z"
      esdevenimentId="lluna"
      nomFenomen="Lluna plena"
    />,
  );
  await waitFor(() => expect(screen.getByText('Lluna plena')).toBeTruthy());
  expect(screen.getByRole('button', { name: /Dia:/ })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /Hora:/ }));
  expect(screen.getByRole('adjustable', { name: 'Hores' })).toBeTruthy();
  expect(screen.getByRole('adjustable', { name: 'Minuts' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Fenomen (opcional): Lluna plena' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Cap en concret' }));
  expect(screen.getByRole('button', { name: 'Fenomen (opcional): Cap en concret' })).toBeTruthy();
});

test('des del perfil cal triar un punt abans de desar', async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(observationsRepository.create).mockResolvedValue({ pujades: [] } as never);
  await render(<ObservationScreen puntId="" nom="" />);
  await fireEvent.press(screen.getByRole('button', { name: '4 estrelles' }));
  expect(
    screen.getByRole('button', { name: 'Desa l’observació' }).props.accessibilityState.disabled,
  ).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  expect(screen.getByPlaceholderText('Cerca per nom o municipi')).toBeTruthy();
  expect(screen.getByLabelText('Cerca per nom o municipi')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('point-search'), 'prades');
  expect(screen.queryByRole('radio', { name: 'Serra del Montsec, Àger' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Coll de Prades, Prades' }));
  expect(screen.getByRole('button', { name: 'Lloc: Coll de Prades' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Desa l’observació' }));
  await waitFor(() =>
    expect(observationsRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ puntId: 'prades' }),
    ),
  );
  expect(
    screen.getByRole('button', { name: 'Desa l’observació' }).props.accessibilityState.disabled,
  ).toBe(false);
});

test('la llista conserva l’alçada quan la cerca no troba punts', async () => {
  await i18n.changeLanguage('ca');
  await render(<ObservationScreen puntId="" nom="" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  const height = StyleSheet.flatten(screen.getByTestId('point-results').props.style).height;
  await fireEvent.changeText(screen.getByTestId('point-search'), 'sense-resultats');
  expect(screen.queryByRole('radio', { name: 'Coll de Prades, Prades' })).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('point-results').props.style).height).toBe(height);
});

test('la indicació de desament explica què falta i desapareix quan el formulari és vàlid', async () => {
  await i18n.changeLanguage('ca');
  await render(<ObservationScreen puntId="" nom="" />);
  expect(screen.getByText('Per desar, tria un lloc i posa com a mínim una estrella.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Coll de Prades, Prades' }));
  expect(screen.getByText('Per desar, posa com a mínim una estrella.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: '1 estrella' }));
  expect(screen.queryByText('Per desar, posa com a mínim una estrella.')).toBeNull();
});

test('mentre es desa mostra que està treballant i impedeix tornar a desar', async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(observationsRepository.create).mockReset();
  let finish!: (value: never) => void;
  jest.mocked(observationsRepository.create).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  await fireEvent.press(screen.getByRole('button', { name: '3 estrelles' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa l’observació' }));
  expect(screen.getByText('Desant l’observació…')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Desant…' }).props.accessibilityState.disabled).toBe(
    true,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Desant…' }));
  expect(observationsRepository.create).toHaveBeenCalledTimes(1);
  finish({ pujades: [] } as never);
  await waitFor(() => expect(screen.queryByText('Desant l’observació…')).toBeNull());
});

test('la valoració del lloc surt en triar el punt, és opcional i va a part de la de la nit (HU53)', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  await render(<ObservationScreen puntId="" nom="" />);
  expect(screen.queryByText('Com valoraries el lloc?')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  await fireEvent.changeText(screen.getByTestId('point-search'), 'prades');
  await fireEvent.press(screen.getByRole('radio', { name: 'Coll de Prades, Prades' }));
  expect(screen.getByText('Com valoraries el lloc?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: '4 estrelles' }));
  // Opcional: amb la de la nit ja es pot desar.
  expect(
    screen.getByRole('button', { name: 'Desa l’observació' }).props.accessibilityState.disabled,
  ).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc, 3 estrelles' }));
  expect(
    screen.getByRole('button', { name: 'Lloc, 3 estrelles' }).props.accessibilityState.selected,
  ).toBe(true);
  expect(
    screen.getByRole('button', { name: '4 estrelles' }).props.accessibilityState.selected,
  ).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Desa l’observació' }));
  await waitFor(() =>
    expect(observationsRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ puntId: 'prades', valoracio: 4, valoracioLloc: 3 }),
    ),
  );
});

test('tria un mirador personal i envia miradorId', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(observationsRepository.create)
    .mockReset()
    .mockResolvedValue({ pujades: [] } as never);
  await render(<ObservationScreen puntId="" nom="" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  await fireEvent.changeText(screen.getByTestId('point-search'), 'casa');
  await fireEvent.press(screen.getByRole('radio', { name: 'Casa, Mirador personal' }));
  // Un mirador personal no es valora (HU53).
  expect(screen.queryByText('Com valoraries el lloc?')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: '4 estrelles' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa l’observació' }));
  await waitFor(() =>
    expect(observationsRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ miradorId: 'm1' }),
    ),
  );
  expect(jest.mocked(observationsRepository.create).mock.calls[0]![0]).not.toHaveProperty('puntId');
});

test('agrupa els miradors abans dels punts i filtra les seccions', async () => {
  await i18n.changeLanguage('ca');
  await render(<ObservationScreen puntId="" nom="" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  const rows = screen.getAllByRole('radio');
  expect(rows[0]?.props.accessibilityLabel).toBe('Casa, Mirador personal');
  expect(screen.getByRole('header', { name: 'Els teus miradors' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Punts' })).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('point-search'), 'prades');
  expect(screen.queryByRole('header', { name: 'Els teus miradors' })).toBeNull();
  expect(screen.getByRole('header', { name: 'Punts' })).toBeTruthy();
});

test('si fallen els miradors, el selector ofereix reintentar', async () => {
  await i18n.changeLanguage('ca');
  const retry = jest.fn();
  mockMiradorsQuery.mockReturnValueOnce({
    isPending: false,
    isError: true,
    refetch: retry,
    data: [],
  });
  await render(<ObservationScreen puntId="" nom="" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lloc: Tria un lloc' }));
  expect(screen.getByText('No hem pogut carregar els llocs')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(retry).toHaveBeenCalled();
});

describe('mode edició (TG-204)', () => {
  const saved = {
    id: 'obs',
    punt: null,
    mirador: { id: 'mirador', nom: 'Terrat de casa' },
    esdevenimentId: 'geminides',
    dataHora: '2026-12-08T21:00:00.000Z',
    nit: '2026-12-08',
    valoracio: 4,
    notes: 'Fred',
    fotos: [
      { id: 'f1', ordre: 0, url: 'https://example.com/1', dataCreacio: '2026-12-08T21:10:00Z' },
      { id: 'f2', ordre: 1, url: 'https://example.com/2', dataCreacio: '2026-12-08T21:11:00Z' },
    ],
  } as never as import('@talaia/shared').RegistreObservacio;

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('ca');
  });

  test('el formulari surt ple i el lloc és només de lectura', async () => {
    await render(<ObservationScreen observation={saved} nomFenomen="Gemínides" />);
    expect(screen.getByText('Edita l’observació')).toBeTruthy();
    // El lloc no és un botó: no obre el full de punts.
    expect(screen.getByLabelText('Lloc: Terrat de casa')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lloc: Terrat de casa' })).toBeNull();
    expect(screen.getByText('El lloc d’una observació desada no es pot canviar.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Fenomen (opcional): Gemínides' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '4 estrelles' }).props.accessibilityState.selected,
    ).toBe(true);
    expect(screen.getByDisplayValue('Fred')).toBeTruthy();
    expect(screen.getByText('Fotos (2/5)')).toBeTruthy();
    expect(screen.getByLabelText('Foto 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Desa els canvis' })).toBeTruthy();
    // La data i el fenomen desats no es tornen a comprovar en obrir-lo.
    expect(observationsRepository.events).not.toHaveBeenCalled();
  });

  test('en editar l’observació d’un punt no surt la valoració del lloc (el PATCH no l’admet)', async () => {
    const delPunt = {
      ...saved,
      punt: { id: 'prades', nom: 'Coll de Prades', municipi: 'Prades', publicat: true },
      mirador: null,
    } as typeof saved;
    await render(<ObservationScreen observation={delPunt} nomFenomen="Gemínides" />);
    expect(screen.getByLabelText('Lloc: Coll de Prades')).toBeTruthy();
    expect(screen.queryByText('Com valoraries el lloc?')).toBeNull();
  });

  test('treure una foto desada demana confirmació abans d’esborrar-la', async () => {
    jest.mocked(observationsRepository.removePhoto).mockResolvedValue();
    await render(<ObservationScreen observation={saved} nomFenomen="Gemínides" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Elimina la foto 1' }));
    expect(
      screen.getByText(
        'La foto s’esborra de l’observació ara mateix, encara que no desis els altres canvis.',
      ),
    ).toBeTruthy();
    expect(observationsRepository.removePhoto).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Elimina la foto' }));
    await waitFor(() =>
      expect(
        screen.queryByText(
          'La foto s’esborra de l’observació ara mateix, encara que no desis els altres canvis.',
        ),
      ).toBeNull(),
    );
    expect(observationsRepository.removePhoto).toHaveBeenCalledWith('obs', 'f1');
    expect(screen.getByText('Fotos (1/5)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Elimina la foto 2' })).toBeNull();
  });

  test('cancel·lar la confirmació no treu la foto', async () => {
    await render(<ObservationScreen observation={saved} nomFenomen="Gemínides" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Elimina la foto 2' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel·la' }));
    expect(
      screen.queryByText(
        'La foto s’esborra de l’observació ara mateix, encara que no desis els altres canvis.',
      ),
    ).toBeNull();
    expect(observationsRepository.removePhoto).not.toHaveBeenCalled();
    expect(screen.getByText('Fotos (2/5)')).toBeTruthy();
  });

  test('al full del fenomen, després de triar «Cap en concret», només n’hi ha un de marcat', async () => {
    jest.mocked(observationsRepository.events).mockResolvedValue({
      data: [{ id: 'geminides', nom: 'Gemínides' } as never, { id: 'lluna', nom: 'Lluna plena' }],
    } as never);
    await render(<ObservationScreen observation={saved} nomFenomen="Gemínides" />);
    const selected = (name: string) =>
      screen.getByRole('radio', { name }).props.accessibilityState.selected;
    await fireEvent.press(screen.getByRole('button', { name: 'Fenomen (opcional): Gemínides' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Gemínides' })).toBeTruthy());
    expect(selected('Gemínides')).toBe(true);
    expect(selected('Cap en concret')).toBe(false);
    await fireEvent.press(screen.getByRole('radio', { name: 'Cap en concret' }));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Fenomen (opcional): Cap en concret' }),
    );
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Gemínides' })).toBeTruthy());
    expect(selected('Cap en concret')).toBe(true);
    expect(selected('Gemínides')).toBe(false);
  });

  test('triar al calendari el mateix dia no desfà «Cap en concret»', async () => {
    jest.mocked(observationsRepository.events).mockResolvedValue({
      data: [{ id: 'geminides', nom: 'Gemínides' } as never],
    } as never);
    // El calendari fa servir gestos: cal l'arrel de react-native-gesture-handler.
    await render(
      <GestureHandlerRootView>
        <ObservationScreen observation={saved} nomFenomen="Gemínides" />
      </GestureHandlerRootView>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Fenomen (opcional): Gemínides' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Cap en concret' })).toBeTruthy());
    await fireEvent.press(screen.getByRole('radio', { name: 'Cap en concret' }));
    await fireEvent.press(screen.getByRole('button', { name: /Dia:/ }));
    // El dia desat (8 de desembre, hora del mòbil), el que ja hi ha.
    await fireEvent.press(screen.getByLabelText('8 de desembre'));
    expect(screen.getByRole('button', { name: 'Fenomen (opcional): Cap en concret' })).toBeTruthy();
  });

  test('una foto nova té el mateix número a la miniatura i a la previsualització', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file://foto.jpg', mimeType: 'image/jpeg', fileSize: 1024 } as never],
    });
    await render(<ObservationScreen observation={saved} nomFenomen="Gemínides" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix fotos' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Galeria' }));
    // Dues de desades: la nova és la tercera.
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mostra la foto 3' })).toBeTruthy(),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Mostra la foto 3' }));
    expect(screen.getAllByLabelText('Mostra la foto 3')).toHaveLength(2);
    // La miniatura i la previsualització; «Elimina la foto 1» continua sent només la desada.
    expect(screen.getAllByRole('button', { name: 'Elimina la foto 3' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Elimina la foto 1' })).toHaveLength(1);
  });

  test('la confirmació de treure una foto no ensenya l’error d’un desat anterior', async () => {
    jest.mocked(observationsRepository.update).mockRejectedValue(new Error('503'));
    const saveError = 'No s’ha pogut desar l’observació. Torna-ho a provar.';
    await render(<ObservationScreen observation={saved} nomFenomen="Gemínides" />);
    await fireEvent.press(screen.getByRole('button', { name: '5 estrelles' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desa els canvis' }));
    await waitFor(() => expect(screen.getByText(saveError)).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Elimina la foto 1' }));
    expect(
      screen.getByText(
        'La foto s’esborra de l’observació ara mateix, encara que no desis els altres canvis.',
      ),
    ).toBeTruthy();
    // Només el del formulari, no al full.
    expect(screen.getAllByText(saveError)).toHaveLength(1);
  });

  test('amb 5 fotos desades no se n’hi poden afegir més', async () => {
    const full = {
      ...saved,
      fotos: [0, 1, 2, 3, 4].map((ordre) => ({
        id: `f${ordre}`,
        ordre,
        url: `https://example.com/${ordre}`,
        dataCreacio: '2026-12-08T21:10:00Z',
      })),
    };
    await render(<ObservationScreen observation={full} nomFenomen="Gemínides" />);
    expect(screen.getByText('Fotos (5/5)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Afegeix fotos' })).toBeNull();
  });
});
