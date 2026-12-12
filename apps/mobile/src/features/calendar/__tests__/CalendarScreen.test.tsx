import type { Esdeveniment } from '@talaia/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { motion, sizes } from '@/core/theme/tokens';

import { useEventQuery } from '@/features/event/eventRepository';

import { CalendarScreen } from '../CalendarScreen';
import { useCalendarEventsQuery, useUpcomingEventsQuery } from '../calendarRepository';

jest.mock('@/features/event/useEventRecommendations', () => ({
  useEventRecommendations: () => ({
    label: 'On veure-ho',
    onPress: jest.fn(),
    disabled: false,
    message: null,
  }),
}));
/**
 * La mida de la lletra del sistema (`fontScale`). El mock de React Native la deixa al 200 %; els
 * tests de «Apunta al cel» la canvien (cal substituir el mòdul, com a `EventDetailScreen.test`).
 */
let mockFontScale = 2;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 393, height: 852, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('@/features/event/eventRepository', () => ({
  useEventQuery: jest.fn(() => ({ data: undefined })),
}));
jest.mock('../calendarRepository', () => ({
  useCalendarEventsQuery: jest.fn(),
  useCalendarPreviewEventsQuery: jest.fn(() => ({ data: { data: mockEvents } })),
  useUpcomingEventsQuery: jest.fn(() => ({ data: { data: [] } })),
}));

const query = jest.mocked(useCalendarEventsQuery);
const refetch = jest.fn();
const event = (id: string, date: string, tipus: Esdeveniment['tipus']): Esdeveniment => ({
  id,
  tipus,
  nom: id,
  inici: `${date}T20:00:00Z`,
  fi: `${date}T21:00:00Z`,
  maxim: `${date}T20:30:00Z`,
  descripcio: `Descripció de ${id}`,
  ubicacio: { nom: 'Catalunya', latitud: 41.39, longitud: 2.17 },
  font: 'test',
});
const mockEvents = [
  event('Lluna passada', '2026-10-21', 'fase_llunar'),
  event('Lluna plena', '2026-10-22', 'fase_llunar'),
  event('Oriònids', '2026-10-26', 'pluja_estels'),
];

function setQuery(overrides: Partial<ReturnType<typeof useCalendarEventsQuery>> = {}) {
  query.mockReturnValue({
    data: { data: mockEvents },
    isPending: false,
    isError: false,
    refetch,
    ...overrides,
  } as ReturnType<typeof useCalendarEventsQuery>);
}

function calendar() {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 393, height: 852 },
        insets: { top: 59, left: 0, right: 0, bottom: 34 },
      }}
    >
      <CalendarScreen />
    </SafeAreaProvider>
  );
}

function renderCalendar() {
  return render(calendar());
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
  await i18n.changeLanguage('ca');
  setQuery();
  jest
    .mocked(useUpcomingEventsQuery)
    .mockReturnValue({ data: { data: [] } } as unknown as ReturnType<
      typeof useUpcomingEventsQuery
    >);
});

afterEach(() => jest.useRealTimers());

it('mostra els passats quan s’activa l’opció', async () => {
  await renderCalendar();
  expect(screen.getByRole('header', { name: 'Calendari' })).toBeOnTheScreen();
  expect(screen.queryByText('Lluna passada')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Filtra fenòmens: Tots els fenòmens' }));
  await fireEvent.press(screen.getByRole('switch', { name: 'Mostra els passats' }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tanca els filtres', includeHiddenElements: true }),
  );
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  expect(screen.getByText('Lluna passada')).toBeOnTheScreen();
  expect(screen.getByText('Ja ha passat')).toBeOnTheScreen();
});

it('filtra amb el selector i conserva el canvi de mes', async () => {
  await renderCalendar();
  await fireEvent.press(screen.getByRole('button', { name: 'Filtra fenòmens: Tots els fenòmens' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: "Pluges d'estels" }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tanca els filtres', includeHiddenElements: true }),
  );
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  expect(
    screen.getByRole('button', { name: "Filtra fenòmens: Pluges d'estels" }),
  ).toBeOnTheScreen();
  expect(screen.getByText('Oriònids')).toBeOnTheScreen();
  expect(screen.queryByText('Lluna plena')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Mes' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Mes següent: nov' }));
  expect(query).toHaveBeenLastCalledWith({ year: 2026, month: 9 });
  await fireEvent.press(screen.getByRole('button', { name: 'Veure aquest mes' }));
  expect(query).toHaveBeenLastCalledWith({ year: 2026, month: 10 });
});

it('no presenta un fals estat buit durant la càrrega i mostra les dades quan arriben', async () => {
  setQuery({ data: undefined, isPending: true });
  const view = await renderCalendar();
  expect(screen.getByRole('header', { name: 'Calendari' })).toBeOnTheScreen();
  expect(screen.queryByText('No hi ha fenòmens pendents aquest mes')).toBeNull();
  expect(screen.queryByText('No hem pogut carregar els fenòmens')).toBeNull();
  expect(screen.queryByText('Lluna plena')).toBeNull();
  setQuery();
  await view.rerender(calendar());
  expect(screen.getByText('Lluna plena')).toBeOnTheScreen();
});

it('mostra l’error i connecta el reintent a la consulta', async () => {
  setQuery({ data: undefined, isError: true });
  await renderCalendar();
  expect(screen.getByText('No hem pogut carregar els fenòmens')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('mostra el mes buit', async () => {
  setQuery({ data: { data: [] } });
  await renderCalendar();
  expect(screen.getByText('No hi ha fenòmens pendents aquest mes')).toBeOnTheScreen();
});

it('mostra el fenomen destacat i el seu botó principal', async () => {
  jest
    .mocked(useUpcomingEventsQuery)
    .mockReturnValue({ data: { data: mockEvents } } as unknown as ReturnType<
      typeof useUpcomingEventsQuery
    >);
  await renderCalendar();
  expect(screen.getByText('En els propers dies')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'On veure-ho' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Apunta al cel' })).toBeNull();
});

describe('«Apunta al cel» al destacat (TG-247)', () => {
  beforeEach(() => {
    jest
      .mocked(useUpcomingEventsQuery)
      .mockReturnValue({ data: { data: mockEvents } } as unknown as ReturnType<
        typeof useUpcomingEventsQuery
      >);
    jest.mocked(useEventQuery).mockReturnValue({
      data: { ...mockEvents[1], objectiuCel: { tipus: 'lluna' } },
    } as ReturnType<typeof useEventQuery>);
  });
  afterEach(() => {
    mockFontScale = 2;
    jest
      .mocked(useEventQuery)
      .mockReturnValue({ data: undefined } as ReturnType<typeof useEventQuery>);
  });

  it('va a l’esquerra d’«On veure-ho», a parts iguals', async () => {
    mockFontScale = 1;
    await renderCalendar();
    expect(
      StyleSheet.flatten(screen.getByTestId('calendar-featured-actions').props.style),
    ).toMatchObject({ flexDirection: 'row' });
    const sky = screen.getByRole('button', { name: 'Apunta al cel' });
    const where = screen.getByRole('button', { name: 'On veure-ho' });
    for (const button of [sky, where])
      expect(StyleSheet.flatten(button.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    const row = screen.getByTestId('calendar-featured-actions');
    expect(within(row).getAllByRole('button')).toEqual([sky, where]);
  });

  it('amb el text gran, un sota l’altre', async () => {
    mockFontScale = 1.3;
    await renderCalendar();
    expect(
      StyleSheet.flatten(screen.getByTestId('calendar-featured-actions').props.style),
    ).toMatchObject({ flexDirection: 'column' });
  });
});

it('bloqueja els passats al mes anterior i ho explica', async () => {
  await renderCalendar();
  await fireEvent.press(screen.getByRole('button', { name: 'Mes' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior: set' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Veure aquest mes' }));
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  await fireEvent.press(screen.getByRole('button', { name: /Filtra fenòmens: Tots els fenòmens/ }));
  expect(screen.getByRole('switch', { name: 'Mostra els passats' })).toHaveProp(
    'accessibilityState',
    { checked: true, disabled: true },
  );
  expect(screen.getByText('En mesos passats es mostren sempre.')).toBeOnTheScreen();
});

it('permet seleccionar diverses categories alhora', async () => {
  await renderCalendar();
  await fireEvent.press(screen.getByRole('button', { name: 'Filtra fenòmens: Tots els fenòmens' }));
  expect(screen.getByRole('radio', { name: 'Tots els fenòmens' })).toBeChecked();
  await fireEvent.press(screen.getByRole('checkbox', { name: "Pluges d'estels" }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Lluna' }));
  expect(screen.getByRole('radio', { name: 'Tots els fenòmens' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: "Pluges d'estels" })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Lluna' })).toBeChecked();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tanca els filtres', includeHiddenElements: true }),
  );
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  expect(screen.getByText('Lluna plena')).toBeOnTheScreen();
  expect(screen.getByText('Oriònids')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Filtra fenòmens: 2 categories' })).toBeOnTheScreen();
});

it('aplica el dia només en confirmar i permet tornar al mes complet', async () => {
  await renderCalendar();
  await fireEvent.press(screen.getByRole('button', { name: 'Mes' }));
  await fireEvent.press(screen.getByRole('button', { name: /22 d’octubre: 1 fenomen/ }));
  expect(screen.queryByText('octubre 2026 · Dia 22')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Veure aquest dia' }));
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  expect(screen.getByText('octubre 2026 · Dia 22')).toBeOnTheScreen();
  expect(screen.queryByText('Oriònids')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Mostra tot el mes' }));
  expect(screen.getByText('Oriònids')).toBeOnTheScreen();
});

it('descarta el mes provisional en tancar el calendari', async () => {
  await renderCalendar();
  await fireEvent.press(screen.getByRole('button', { name: 'Mes' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Mes següent: nov' }));
  await fireEvent.press(
    screen.getByRole('button', { name: 'Tanca el calendari', includeHiddenElements: true }),
  );
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  expect(query).toHaveBeenLastCalledWith({ year: 2026, month: 9 });
});

it('torna al mes actual dins del selector sense aplicar-lo automàticament', async () => {
  await renderCalendar();
  await fireEvent.press(screen.getByRole('button', { name: 'Mes' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Mes següent: nov' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Torna al mes actual' }));
  expect(screen.getByRole('header', { name: 'octubre 2026' })).toBeOnTheScreen();
  expect(query).toHaveBeenLastCalledWith({ year: 2026, month: 9 });
});

it('limita el desplaçament a la capçalera del mes sense afegir espai buit', async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo');
  await renderCalendar();
  await fireEvent(screen.getByTestId('calendar-month-header'), 'layout', {
    nativeEvent: { layout: { y: 140 } },
  });
  await fireEvent.scroll(screen.getByTestId('calendar-scroll'), {
    nativeEvent: { contentOffset: { x: 0, y: 500 } },
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Mes' }));
  await fireEvent.press(screen.getByRole('button', { name: /22 d’octubre: 1 fenomen/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Veure aquest dia' }));
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 140, animated: false });
  expect(
    StyleSheet.flatten(screen.getByTestId('calendar-scroll').props.contentContainerStyle).minHeight,
  ).toBeUndefined();
  await act(() => jest.advanceTimersByTime(motion.base + 100));
  const allMonth = screen.getByRole('button', { name: 'Mostra tot el mes' });
  expect(StyleSheet.flatten(allMonth.props.style).minHeight).toBeGreaterThanOrEqual(sizes.touch);
  await fireEvent.press(allMonth);
  expect(
    StyleSheet.flatten(screen.getByTestId('calendar-scroll').props.contentContainerStyle).minHeight,
  ).toBeUndefined();
  scrollTo.mockRestore();
});

it('permet plegar i desplegar la descripció del destacat', async () => {
  jest
    .mocked(useUpcomingEventsQuery)
    .mockReturnValue({ data: { data: mockEvents } } as unknown as ReturnType<
      typeof useUpcomingEventsQuery
    >);
  await renderCalendar();
  expect(screen.getAllByText('Descripció de Lluna plena')).toHaveLength(2);
  await fireEvent.press(screen.getByRole('button', { name: 'Amaga la descripció' }));
  expect(screen.getAllByText('Descripció de Lluna plena')).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Mostra la descripció' }));
  expect(screen.getAllByText('Descripció de Lluna plena')).toHaveLength(2);
});
