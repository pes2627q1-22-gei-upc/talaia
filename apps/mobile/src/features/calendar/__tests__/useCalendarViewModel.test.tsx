import type { Esdeveniment } from '@talaia/shared';
import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';

import i18n from '@/core/i18n';

import {
  useCalendarEventsQuery,
  useUpcomingEventsQuery,
  useCalendarPreviewEventsQuery,
} from '../calendarRepository';
import { useCalendarViewModel } from '../useCalendarViewModel';

import { useEventQuery } from '@/features/event/eventRepository';

jest.mock('../calendarRepository', () => ({
  useCalendarEventsQuery: jest.fn(),
  useCalendarPreviewEventsQuery: jest.fn(() => ({ data: { data: [] } })),
  useUpcomingEventsQuery: jest.fn(() => ({ data: { data: [] } })),
}));
jest.mock('@/features/event/useEventRecommendations', () => ({
  useEventRecommendations: () => ({
    label: 'On veure-ho',
    onPress: jest.fn(),
    disabled: false,
    message: null,
  }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/event/eventRepository', () => ({
  useEventQuery: jest.fn(() => ({ data: undefined })),
}));

const query = jest.mocked(useCalendarEventsQuery);
const event = (id: string, date: string): Esdeveniment => ({
  id,
  tipus: 'fase_llunar',
  nom: id,
  inici: `${date}T20:00:00Z`,
  fi: `${date}T21:00:00Z`,
  maxim: `${date}T20:30:00Z`,
  descripcio: '',
  ubicacio: { nom: 'Catalunya', latitud: 41.39, longitud: 2.17 },
  font: 'test',
});

describe('useCalendarViewModel', () => {
  afterEach(() => jest.useRealTimers());

  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    jest
      .mocked(useUpcomingEventsQuery)
      .mockReturnValue({ data: { data: [] } } as unknown as ReturnType<
        typeof useUpcomingEventsQuery
      >);
    query.mockReturnValue({
      data: { data: [] },
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useCalendarEventsQuery>);
  });

  it('prepara les marques de la previsualització amb els filtres i els passats', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    jest.mocked(useCalendarPreviewEventsQuery).mockReturnValue({
      data: { data: [event('passat', '2026-10-21'), event('futur', '2026-10-26')] },
    } as unknown as ReturnType<typeof useCalendarPreviewEventsQuery>);
    const { result } = await renderHook(() => useCalendarViewModel());
    await act(() => result.current.monthPicker.open());
    expect(result.current.monthPicker.markersByDay.has('2026-10-21')).toBe(false);
    expect(result.current.monthPicker.markersByDay.has('2026-10-26')).toBe(true);
    expect(result.current.dayLabel('2026-10-26')).toContain('1 fenomen');
    await act(() => result.current.toggleShowPast());
    expect(result.current.monthPicker.markersByDay.has('2026-10-21')).toBe(true);
    await act(() => result.current.selectFilter('meteor'));
    expect(result.current.monthPicker.markersByDay.size).toBe(0);
  });

  it('tocar un fenomen n’obre la fitxa (HU10)', async () => {
    const { result } = await renderHook(() => useCalendarViewModel());
    result.current.openEvent('orionids-2026');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/calendari/[id]',
      params: { id: 'orionids-2026' },
    });
  });

  it('canvia de mes i torna a mostrar el mes complet', async () => {
    const { result } = await renderHook(() => useCalendarViewModel());
    const current = result.current.month;
    expect(result.current.monthLabel).toMatch(new RegExp(` ${current.year}$`));
    expect(result.current.monthLabel).not.toContain(`de ${current.year}`);
    const selected = `${current.year}-${String(current.month + 1).padStart(2, '0')}-15`;
    await act(() => result.current.selectDay(selected));
    expect(result.current.selectedDay).toBe(selected);
    await act(() => result.current.nextMonth());
    expect(result.current.month).not.toEqual(current);
    expect(result.current.selectedDay).toBeNull();
  });

  it('filtra per dia i permet tornar al mes complet', async () => {
    const { result } = await renderHook(() => useCalendarViewModel());
    const current = result.current.month;
    const selected = `${current.year}-${String(current.month + 1).padStart(2, '0')}-21`;
    await act(() => result.current.selectDay(selected));
    expect(result.current.selectedDay).toBe(selected);
    expect(result.current.emptyMessage).toBe('No hi ha fenòmens pendents aquest dia');
    await act(() => result.current.selectDay(selected));
    expect(result.current.selectedDay).toBeNull();
    await act(() => result.current.selectDay(selected));
    await act(() => result.current.clearSelectedDay());
    expect(result.current.selectedDay).toBeNull();
    expect(result.current.emptyMessage).toBe('No hi ha fenòmens pendents aquest mes');
  });

  it('previsualitza el mes i torna a l’actual sense aplicar fins a confirmar', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    const { result } = await renderHook(() => useCalendarViewModel());
    await act(() => result.current.monthPicker.open());
    await act(() => result.current.monthPicker.selectMonth({ year: 2027, month: 2 }));
    expect(result.current.month).toEqual({ year: 2026, month: 9 });
    expect(useCalendarPreviewEventsQuery).toHaveBeenLastCalledWith({ year: 2027, month: 2 }, true);
    await act(() => result.current.monthPicker.currentMonth());
    expect(result.current.monthPicker.month).toEqual({ year: 2026, month: 9 });
    await act(() => result.current.monthPicker.selectDay('2026-10-25'));
    expect(result.current.selectedDay).toBeNull();
    await act(() => result.current.monthPicker.confirm());
    expect(result.current.selectedDay).toBe('2026-10-25');
    expect(result.current.monthPicker.visible).toBe(false);
  });

  it('tria el destacat més proper dels tipus seleccionats i etiqueta els llunyans', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    const near = event('lluna', '2026-10-23');
    const distant = { ...event('pluja', '2026-11-02'), tipus: 'pluja_estels' as const };
    const past = event('passat', '2026-10-21');
    jest
      .mocked(useUpcomingEventsQuery)
      .mockReturnValue({ data: { data: [distant, past, near] } } as ReturnType<
        typeof useUpcomingEventsQuery
      >);
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.featured?.id).toBe('lluna');
    expect(result.current.labels.week).toBe('En els propers dies');
    await act(() => result.current.selectFilter('meteor'));
    expect(result.current.featured?.id).toBe('pluja');
    expect(result.current.labels.week).toBe('Pròxim fenomen');
    await act(() => result.current.selectFilter('sun'));
    await act(() => result.current.selectFilter('meteor'));
    expect(result.current.featured).toBeUndefined();
  });

  describe('«Apunta al cel» del destacat (TG-247)', () => {
    const detail = jest.mocked(useEventQuery);
    const withFeatured = () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
      jest
        .mocked(useUpcomingEventsQuery)
        .mockReturnValue({ data: { data: [event('lluna', '2026-10-23')] } } as ReturnType<
          typeof useUpcomingEventsQuery
        >);
    };
    const detailReturns = (data: unknown) =>
      detail.mockReturnValue({ data } as ReturnType<typeof useEventQuery>);
    afterEach(() =>
      detail.mockReturnValue({ data: undefined } as ReturnType<typeof useEventQuery>),
    );

    it('obre la vista amb l’objectiu del detall del destacat', async () => {
      withFeatured();
      detailReturns({ ...event('lluna', '2026-10-23'), objectiuCel: { tipus: 'lluna' } });
      const { result } = await renderHook(() => useCalendarViewModel());
      expect(detail).toHaveBeenLastCalledWith('lluna', 'ca', true);
      expect(result.current.featuredSky).toMatchObject({
        label: 'Apunta al cel',
        variant: 'secondary',
      });
      result.current.featuredSky!.onPress();
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/apunta-al-cel',
        params: { objectiu: 'moon' },
      });
    });

    it('no surt mentre el detall no ha arribat, sense objectiu o amb el detall d’un altre', async () => {
      withFeatured();
      const { result, rerender } = await renderHook(() => useCalendarViewModel());
      expect(result.current.featuredSky).toBeNull();
      detailReturns({ ...event('lluna', '2026-10-23'), objectiuCel: null });
      await rerender({});
      expect(result.current.featuredSky).toBeNull();
      detailReturns({ ...event('altre', '2026-10-23'), objectiuCel: { tipus: 'lluna' } });
      await rerender({});
      expect(result.current.featuredSky).toBeNull();
    });

    it('sense destacat, no demana cap detall', async () => {
      await renderHook(() => useCalendarViewModel());
      expect(detail).toHaveBeenLastCalledWith('', 'ca', false);
    });
  });

  it('només deixa retrocedir fins al mes anterior, també en canviar d’any', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-01-22T12:00:00Z'));
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.minDate).toBe('2026-12-01');

    await act(() => result.current.previousMonth());
    expect(result.current.month).toEqual({ year: 2026, month: 11 });
    await act(() => result.current.previousMonth());
    expect(result.current.month).toEqual({ year: 2026, month: 11 });
    await act(() => result.current.selectMonth({ year: 2026, month: 10 }));
    expect(result.current.month).toEqual({ year: 2026, month: 11 });
  });

  it('mostra l’error real quan falla la consulta', async () => {
    query.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useCalendarEventsQuery>);
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.isError).toBe(true);
    expect(result.current.events).toHaveLength(0);
  });

  it('manté buida una resposta sense esdeveniments', async () => {
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.isError).toBe(false);
    expect(result.current.events).toHaveLength(0);
  });

  it('manté el filtre en canviar de dia i de mes', async () => {
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.filterMenuOpen).toBe(false);
    await act(() => result.current.toggleFilterMenu());
    expect(result.current.filterMenuOpen).toBe(true);
    await act(() => result.current.selectFilter('meteor'));
    expect(result.current.filter).toBe('meteor');
    expect(result.current.filterMenuOpen).toBe(true);
    expect(result.current.activeFilterShortLabel).toBe('Estels');
    await act(() => result.current.closeFilterMenu());
    expect(result.current.filterMenuOpen).toBe(false);
    await act(() => result.current.toggleFilterMenu());
    const { year, month } = result.current.month;
    await act(() => result.current.selectDay(`${year}-${String(month + 1).padStart(2, '0')}-21`));
    expect(result.current.filterMenuOpen).toBe(false);
    await act(() => result.current.nextMonth());
    expect(result.current.filter).toBe('meteor');
    expect(result.current.selectedDay).toBeNull();
  });

  it('inclou els passats a la llista i als punts del calendari', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    query.mockReturnValue({
      data: { data: [event('past', '2026-10-21'), event('future', '2026-10-26')] },
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useCalendarEventsQuery>);
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.events.find((item) => item.id === 'past')).toBeUndefined();
    await act(() => result.current.toggleShowPast());
    expect(result.current.events.find((item) => item.id === 'past')?.past).toBe(true);
    expect(result.current.markersByDay.has('2026-10-21')).toBe(true);
    await act(() => result.current.selectDay('2026-10-21'));
    expect(result.current.events.map((item) => item.id)).toEqual(['past']);
  });

  it('mostra els passats al mes anterior i recupera la preferència en tornar', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.showPast).toBe(false);
    await act(() => result.current.previousMonth());
    expect(result.current).toMatchObject({ pastMonth: true, showPast: true });
    await act(() => result.current.toggleShowPast());
    expect(result.current.showPast).toBe(true);
    await act(() => result.current.nextMonth());
    expect(result.current).toMatchObject({ pastMonth: false, showPast: false });
    await act(() => result.current.toggleShowPast());
    await act(() => result.current.previousMonth());
    await act(() => result.current.nextMonth());
    expect(result.current.showPast).toBe(true);
  });

  it('mostra una pluja activa cada dia i no la marca passada després del màxim', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    const shower = {
      ...event('pluja', '2026-10-21'),
      tipus: 'pluja_estels' as const,
      inici: '2026-10-18T00:00:00Z',
      fi: '2026-11-02T23:59:59Z',
    };
    query.mockReturnValue({
      data: { data: [shower] },
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useCalendarEventsQuery>);
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.events).toHaveLength(1);
    expect(result.current.events[0]?.past).toBe(false);
    expect(result.current.events[0]?.period).toBe('18 d’oct. – 2 de nov.');
    expect(result.current.markersByDay.has('2026-10-18')).toBe(false);
    expect(result.current.markersByDay.has('2026-10-21')).toBe(true);
    expect(result.current.markersByDay.has('2026-10-25')).toBe(false);
    await act(() => result.current.selectDay('2026-10-25'));
    expect(result.current.events.map((item) => item.id)).toEqual(['pluja']);
    await act(() => result.current.selectDay('2026-10-17'));
    expect(result.current.events).toHaveLength(0);
  });

  it('destaca i ordena primer el màxim del dia seleccionat', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00Z'));
    const active = {
      ...event('actiu', '2026-10-21'),
      tipus: 'pluja_estels' as const,
      inici: '2026-10-18T00:00:00Z',
      fi: '2026-11-02T23:59:59Z',
    };
    const peak = event('maxim', '2026-10-25');
    query.mockReturnValue({
      data: { data: [active, peak] },
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof useCalendarEventsQuery>);
    const { result } = await renderHook(() => useCalendarViewModel());
    await act(() => result.current.selectDay('2026-10-25'));
    expect(result.current.events.map(({ id, selected }) => ({ id, selected }))).toEqual([
      { id: 'maxim', selected: true },
      { id: 'actiu', selected: false },
    ]);
  });

  it('només consulta el mes visible, també després de lliscar-hi', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-20T12:00:00Z'));
    query.mockClear();
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.month).toEqual({ year: 2026, month: 9 });
    expect(query).toHaveBeenCalled();
    expect(query.mock.calls.every(([month]) => month.year === 2026 && month.month === 9)).toBe(
      true,
    );

    query.mockClear();
    await act(() => result.current.nextMonth());
    expect(result.current.month).toEqual({ year: 2026, month: 10 });
    expect(query).toHaveBeenCalled();
    expect(query.mock.calls.every(([month]) => month.year === 2026 && month.month === 10)).toBe(
      true,
    );
  });

  it('mostra sempre els mesos veïns sense l’any', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-20T12:00:00Z'));
    const { result } = await renderHook(() => useCalendarViewModel());
    expect(result.current.previousMonthLabel).toBe('nov');
    expect(result.current.nextMonthLabel).toBe('gen');
    await act(() => result.current.nextMonth());
    expect(result.current.previousMonthLabel).toBe('des');
    expect(result.current.nextMonthLabel).toBe('febr');
  });
});
