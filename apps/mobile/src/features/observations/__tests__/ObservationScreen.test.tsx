import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Platform, StyleSheet } from 'react-native';

import i18n from '@/core/i18n';

import { ObservationScreen } from '../ObservationScreen';
import { observationsRepository } from '../observationsRepository';

jest.mock('@/shared/ui/Sheet', () => ({
  Sheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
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
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('../observationsRepository', () => ({
  observationsRepository: { create: jest.fn(), upload: jest.fn(), events: jest.fn() },
}));

test('la valoració és accessible i habilita el desament', async () => {
  await i18n.changeLanguage('ca');
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  expect(screen.getByRole('button', { name: 'Punt: Montsec' })).toBeTruthy();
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

test('afegir fotos obre les opcions natives i permet triar la galeria', async () => {
  await i18n.changeLanguage('ca');
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: true, assets: null });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const actionSheet = jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => {});
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix fotos' }));
  if (Platform.OS === 'ios') {
    expect(actionSheet).toHaveBeenCalled();
    const callback = actionSheet.mock.calls[0]![1];
    await callback(1);
  } else {
    expect(alert).toHaveBeenCalled();
    const buttons = alert.mock.calls[0]![2]!;
    await buttons[1]!.onPress!();
  }
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
  alert.mockRestore();
  actionSheet.mockRestore();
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
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const actionSheet = jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => {});
  await render(<ObservationScreen puntId="punt" nom="Montsec" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix fotos' }));
  if (Platform.OS === 'ios') actionSheet.mock.calls[0]![1](1);
  else alert.mock.calls[0]![2]![1]!.onPress!();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Mostra la foto 1' })).toBeTruthy(),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Mostra la foto 1' }));
  const removeButtons = screen.getAllByRole('button', { name: 'Elimina la foto 1' });
  await fireEvent.press(removeButtons[removeButtons.length - 1]!);
  expect(screen.queryByRole('button', { name: 'Mostra la foto 1' })).toBeNull();
  alert.mockRestore();
  actionSheet.mockRestore();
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
  await fireEvent.press(screen.getByRole('button', { name: 'Punt: Tria un punt' }));
  expect(screen.getByPlaceholderText('Cerca per nom o municipi')).toBeTruthy();
  expect(screen.getByLabelText('Cerca per nom o municipi')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('point-search'), 'prades');
  expect(screen.queryByRole('radio', { name: 'Serra del Montsec, Àger' })).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Coll de Prades, Prades' }));
  expect(screen.getByRole('button', { name: 'Punt: Coll de Prades' })).toBeTruthy();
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
  await fireEvent.press(screen.getByRole('button', { name: 'Punt: Tria un punt' }));
  const height = StyleSheet.flatten(screen.getByTestId('point-results').props.style).height;
  await fireEvent.changeText(screen.getByTestId('point-search'), 'sense-resultats');
  expect(screen.queryByRole('radio', { name: 'Coll de Prades, Prades' })).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('point-results').props.style).height).toBe(height);
});

test('la indicació de desament explica què falta i desapareix quan el formulari és vàlid', async () => {
  await i18n.changeLanguage('ca');
  await render(<ObservationScreen puntId="" nom="" />);
  expect(screen.getByText('Per desar, tria un lloc i posa com a mínim una estrella.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Punt: Tria un punt' }));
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
