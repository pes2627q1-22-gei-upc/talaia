import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRouter } from 'expo-router';

import { apiGet } from '@/core/api/httpClient';
import i18n, { LANGUAGE_KEY, restoreLanguage } from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { useProfileViewModel, useSavedRows } from '../useProfileViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiGet: jest.fn(),
}));

jest.mock('@/features/auth/useAuthViewModel', () => ({
  useAuthViewModel: () => ({
    isAuthenticated: true,
    logoutLabel: 'Tanca la sessió',
    user: { id: 'u', email: 'maria@example.com' },
  }),
}));

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
const push = jest.fn();
jest.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);

describe('useProfileViewModel', () => {
  beforeEach(async () => {
    jest.mocked(apiGet).mockResolvedValue({
      id: 'p1',
      rol: 'usuari',
      authUserId: 'u',
      email: 'maria@example.com',
      nom: 'Maria Puig',
      avatarUrl: null,
      dataCreacio: '2026-11-01T00:00:00Z',
      dataActualitzacio: '2026-11-01T00:00:00Z',
    });
    await i18n.changeLanguage('ca');
  });

  it("ofereix els tres idiomes i marca l'actual", async () => {
    const { result } = await renderHook(() => useProfileViewModel(), {
      wrapper: createQueryWrapper(),
    });
    expect(result.current.languages.map((l) => l.code)).toEqual(['ca', 'es', 'en']);
    expect(result.current.languages.find((l) => l.selected)?.code).toBe('ca');
    expect(result.current.title).toBe('Perfil');
  });

  it("si l'idioma del dispositiu no és dels tres, marca el català", async () => {
    await i18n.changeLanguage('fr');
    const { result } = await renderHook(() => useProfileViewModel(), {
      wrapper: createQueryWrapper(),
    });
    expect(result.current.currentLanguage).toBe('ca');
  });

  it('exposa la sessió tal com la dona useAuthViewModel (el logout és a la pantalla)', async () => {
    const { result } = await renderHook(() => useProfileViewModel(), {
      wrapper: createQueryWrapper(),
    });
    expect(result.current.auth).toMatchObject({ isAuthenticated: true });
    expect(result.current.email).toBe('maria@example.com');
    // Amb sessió, «Dades del compte», amb el nom quan arriba el perfil (TG-314).
    await waitFor(() => expect(result.current.account?.detail).toBe('Maria Puig'));
    expect(result.current.account?.title).toBe('Dades del compte');
    result.current.account?.onPress();
    expect(push).toHaveBeenCalledWith('/el-meu-perfil');
    // L'estat del servidor és per a l'equip: als tests (__DEV__) surt; a la build publicada, no.
    expect(result.current.showApiStatus).toBe(true);
  });

  it("canvia l'idioma de l'app i el desa per a la propera vegada", async () => {
    const { result } = await renderHook(() => useProfileViewModel(), {
      wrapper: createQueryWrapper(),
    });
    await act(() => result.current.selectLanguage('en'));
    expect(result.current.currentLanguage).toBe('en');
    expect(result.current.languageLabel).toBe('Language');
    expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe('en');
  });

  it("en arrencar, l'idioma desat mana sobre el del dispositiu", async () => {
    await AsyncStorage.setItem(LANGUAGE_KEY, 'es');
    await restoreLanguage();
    expect(i18n.language).toBe('es');
    // Un valor que no és dels tres no canvia res.
    await AsyncStorage.setItem(LANGUAGE_KEY, 'fr');
    await i18n.changeLanguage('ca');
    await restoreLanguage();
    expect(i18n.language).toBe('ca');
  });
});

describe('useSavedRows', () => {
  beforeEach(async () => {
    jest.mocked(apiGet).mockReset();
    await i18n.changeLanguage('ca');
  });

  it('dona les tres llistes amb el comptador de les consultes que ja hi ha (TG-314)', async () => {
    jest
      .mocked(apiGet)
      .mockImplementation((async (path: string) =>
        path === '/alertes'
          ? [{ activa: true }, { activa: false }]
          : path === '/plans'
            ? [{ id: 'p' }, { id: 'q' }, { id: 'r' }]
            : [{ id: 'f' }]) as typeof apiGet);
    const { result } = await renderHook(() => useSavedRows(true), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() =>
      expect(result.current?.map(({ title, detail }) => [title, detail])).toEqual([
        ['Els meus plans', '3 propers'],
        ['Alertes', '1 activa'],
        ['Observacions i trofeus', undefined],
        ['Els meus favorits', '1'],
        ['Els meus miradors', '1'],
      ]),
    );
    result.current?.[1]?.onPress();
    expect(push).toHaveBeenLastCalledWith('/alertes');
  });

  it('sense sessió no hi ha files ni es demana res', async () => {
    const { result } = await renderHook(() => useSavedRows(false), {
      wrapper: createQueryWrapper(),
    });
    expect(result.current).toBeNull();
    expect(apiGet).not.toHaveBeenCalled();
  });
});
