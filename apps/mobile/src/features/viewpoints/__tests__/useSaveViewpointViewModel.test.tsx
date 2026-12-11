import type { MiradorPersonal } from '@talaia/shared';
import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { useSaveViewpointViewModel } from '../useSaveViewpointViewModel';
import { viewpointsRepository } from '../viewpointsRepository';

jest.mock('../viewpointsRepository', () => ({
  ...jest.requireActual('../viewpointsRepository'),
  viewpointsRepository: { create: jest.fn() },
}));
const create = jest.mocked(viewpointsRepository.create);

const mirador: MiradorPersonal = {
  id: 'm1',
  nom: 'La Collada',
  lat: 42.01,
  lon: 1.31,
  dataCreacio: '2026-12-09T18:00:00Z',
  dataActualitzacio: '2026-12-09T18:00:00Z',
};
const place = { lat: 42.01, lon: 1.31 };

async function setup() {
  const onSaved = jest.fn();
  const hook = await renderHook(() => useSaveViewpointViewModel(onSaved), {
    wrapper: createQueryWrapper(),
  });
  return { ...hook, onSaved };
}

describe('useSaveViewpointViewModel (TG-311)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    create.mockReset();
  });

  it('s’obre per a un lloc, amb el comptador i el botó desactivat fins que hi ha nom', async () => {
    const { result } = await setup();
    expect(result.current.sheet.visible).toBe(false);
    await act(async () => result.current.open(place));
    expect(result.current.sheet).toMatchObject({
      visible: true,
      title: 'Desa com a mirador',
      name: { value: '', maxLength: 60, counter: '0/60', error: null },
      submit: { label: 'Desa', disabled: true },
    });
    // Només espais no és un nom.
    await act(async () => result.current.sheet.name.onChange('   '));
    expect(result.current.sheet.submit.disabled).toBe(true);
    await act(async () => result.current.sheet.name.onChange('  La Collada '));
    expect(result.current.sheet.name.counter).toBe('10/60');
    expect(result.current.sheet.submit.disabled).toBe(false);
  });

  it('desa el nom sense els espais dels extrems, tanca el full i avisa qui l’ha obert', async () => {
    create.mockResolvedValue(mirador);
    const { result, onSaved } = await setup();
    await act(async () => result.current.open(place));
    await act(async () => result.current.sheet.name.onChange('  La Collada '));
    await act(async () => result.current.sheet.submit.onPress());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(mirador));
    expect(create).toHaveBeenCalledWith({ nom: 'La Collada', lat: 42.01, lon: 1.31 });
    expect(result.current.sheet.visible).toBe(false);
    expect(result.current.sheet.name.value).toBe('');
  });

  it('un nom repetit (409) surt al camp, i desapareix en canviar-lo', async () => {
    create.mockRejectedValue(new ApiError(409, 'viewpoint_name_taken', 'Repetit'));
    const { result, onSaved } = await setup();
    await act(async () => result.current.open(place));
    await act(async () => result.current.sheet.name.onChange('La Collada'));
    await act(async () => result.current.sheet.submit.onPress());
    await waitFor(() =>
      expect(result.current.sheet.name.error).toBe('Ja tens un mirador amb aquest nom.'),
    );
    expect(result.current.sheet.error).toBeNull();
    expect(result.current.sheet.visible).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
    await act(async () => result.current.sheet.name.onChange('La Collada 2'));
    expect(result.current.sheet.name.error).toBeNull();
  });

  it.each([
    ['viewpoint_limit_reached', 409, 'Ja tens 50 miradors.'],
    ['viewpoint_already_exists', 409, 'Ja tens un mirador en aquest lloc.'],
    ['fora_de_catalunya', 422, 'Aquest lloc és fora de Catalunya: no es pot desar.'],
  ])('%s: ho diu sota el camp i conserva el nom', async (code, status, message) => {
    create.mockRejectedValue(new ApiError(status, code, ''));
    const { result } = await setup();
    await act(async () => result.current.open(place));
    await act(async () => result.current.sheet.name.onChange('La Collada'));
    await act(async () => result.current.sheet.submit.onPress());
    await waitFor(() => expect(result.current.sheet.error).toBe(message));
    expect(result.current.sheet.name).toMatchObject({ value: 'La Collada', error: null });
  });

  it('sense xarxa: torna-ho a provar amb el mateix nom, i aquest cop desa', async () => {
    create.mockRejectedValueOnce(new TypeError('Network request failed'));
    create.mockResolvedValueOnce(mirador);
    const { result, onSaved } = await setup();
    await act(async () => result.current.open(place));
    await act(async () => result.current.sheet.name.onChange('La Collada'));
    await act(async () => result.current.sheet.submit.onPress());
    await waitFor(() =>
      expect(result.current.sheet.error).toBe("No s'ha pogut desar. Torna-ho a provar."),
    );
    // Tancar i tornar-lo a obrir al mateix lloc conserva el nom.
    await act(async () => result.current.sheet.onClose());
    await act(async () => result.current.open(place));
    expect(result.current.sheet.name.value).toBe('La Collada');
    await act(async () => result.current.sheet.submit.onPress());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(mirador));
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('si falla, torna a demanar els miradors: un temps esgotat pot haver-lo desat', async () => {
    const invalidate = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    create.mockRejectedValue(new TypeError('Network request failed'));
    const { result } = await setup();
    await act(async () => result.current.open(place));
    await act(async () => result.current.sheet.name.onChange('La Collada'));
    await act(async () => result.current.sheet.submit.onPress());
    await waitFor(() => expect(result.current.sheet.error).not.toBeNull());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['viewpoints'] });
    invalidate.mockRestore();
  });

  it.each([
    ['ios', true],
    ['android', false],
  ] as const)('a %s, l’error s’anuncia amb announceForAccessibility: %s', async (os, announced) => {
    const platform = Platform.OS;
    Platform.OS = os;
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      create.mockRejectedValue(new ApiError(409, 'viewpoint_name_taken', 'Repetit'));
      const { result } = await setup();
      await act(async () => result.current.open(place));
      await act(async () => result.current.sheet.name.onChange('La Collada'));
      await act(async () => result.current.sheet.submit.onPress());
      await waitFor(() => expect(result.current.sheet.name.error).not.toBeNull());
      // A Android ja l'anuncia la regió viva del text.
      const message = 'Ja tens un mirador amb aquest nom.';
      if (announced) expect(announce).toHaveBeenCalledWith(message);
      else expect(announce).not.toHaveBeenCalledWith(message);
    } finally {
      announce.mockRestore();
      Platform.OS = platform;
    }
  });
});
