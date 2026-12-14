import type { PuntProposat } from '@talaia/shared';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { usePreventRemove, useRouter } from 'expo-router';

import { ApiError, apiPost } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { proposalConfirmation } from '../proposalConfirmation';
import { proposalDraft } from '../proposalDraft';
import { type ProposePointParams, useProposePointViewModel } from '../useProposePointViewModel';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiPost: jest.fn(),
}));
jest.mock('expo-router', () => ({ useRouter: jest.fn(), usePreventRemove: jest.fn() }));
jest.mock('expo-haptics');

const post = jest.mocked(apiPost);
const back = jest.fn();
jest.mocked(useRouter).mockReturnValue({ back } as unknown as ReturnType<typeof useRouter>);
const allowRemove = jest.fn();
const preventRemove = jest.mocked(usePreventRemove);

/** El que demana la pantalla a l'últim render: si es pot sortir o no. */
const leavingBlocked = () => preventRemove.mock.calls.at(-1)?.[0];

const created: PuntProposat = {
  id: 'b7c1',
  nom: 'Mirador del Puig',
  municipi: 'Tavertet',
  descripcio: 'Cingle sobre el pantà.',
  lat: 42.01123456,
  lon: 1.30891234,
  estat: 'PENDENT',
  dataCreacio: '2026-12-01T20:00:00Z',
};

async function renderVm(params: ProposePointParams = { lat: '42.01123456', lon: '1.30891234' }) {
  return renderHook(() => useProposePointViewModel(params), { wrapper: createQueryWrapper() });
}

type Hook = Awaited<ReturnType<typeof renderVm>>['result'];

function form(hook: Hook) {
  const value = hook.current.form;
  if (!value) throw new Error('sense formulari');
  return value;
}

async function fill(
  hook: Hook,
  values = {
    nom: ' Mirador del Puig ',
    municipi: 'Tavertet',
    descripcio: 'Cingle sobre el pantà. ',
  },
) {
  await act(async () => form(hook).name.onChange(values.nom));
  await act(async () => form(hook).municipality.onChange(values.municipi));
  await act(async () => form(hook).description.onChange(values.descripcio));
}

describe('useProposePointViewModel (HU28, TG-215)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    post.mockReset();
    back.mockClear();
    allowRemove.mockClear();
    preventRemove.mockReset();
    preventRemove.mockReturnValue(allowRemove);
  });

  afterEach(() => {
    proposalConfirmation.reset();
    proposalDraft.clear();
  });

  it('envia la proposta amb el lloc de la ruta i el text sense espais als extrems', async () => {
    post.mockResolvedValue(created);
    const { result } = await renderVm();
    expect(form(result).location.coords).toBe('Lat 42,0112 · Lon 1,3089');
    expect(form(result).submit.disabled).toBe(true);

    await fill(result);
    expect(form(result).submit.disabled).toBe(false);
    await act(async () => form(result).submit.onPress());

    expect(post).toHaveBeenCalledWith('/punts', {
      nom: 'Mirador del Puig',
      municipi: 'Tavertet',
      descripcio: 'Cingle sobre el pantà.',
      lat: 42.01123456,
      lon: 1.30891234,
    });
  });

  it('si funciona, torna al mapa i hi deixa la confirmació', async () => {
    post.mockResolvedValue(created);
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(proposalConfirmation.consume()).toBe(true);
    expect(proposalConfirmation.consume()).toBe(false);
  });

  it('mentre s’envia, no se’n pot enviar una altra', async () => {
    let resolve: (value: PuntProposat) => void = () => undefined;
    post.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = await renderVm();
    await fill(result);

    await act(async () => {
      form(result).submit.onPress();
      form(result).submit.onPress();
    });
    expect(form(result).submit).toMatchObject({ disabled: true, label: "S'està enviant…" });
    expect(form(result).busy).toBe(true);
    await act(async () => form(result).submit.onPress());
    expect(post).toHaveBeenCalledTimes(1);

    await act(async () => resolve(created));
    await waitFor(() => expect(back).toHaveBeenCalled());
  });

  it('mentre s’envia no es pot sortir, ni amb l’enrere ni amb el gest; després, sí', async () => {
    let resolve: (value: PuntProposat) => void = () => undefined;
    post.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = await renderVm();
    expect(leavingBlocked()).toBe(false);
    expect(result.current.back.disabled).toBe(false);

    await fill(result);
    await act(async () => form(result).submit.onPress());
    expect(leavingBlocked()).toBe(true);
    expect(result.current.back.disabled).toBe(true);
    await act(async () => result.current.back.onPress());
    await act(async () => form(result).location.change.onPress());
    expect(back).not.toHaveBeenCalled();

    await act(async () => resolve(created));
    // La protecció es treu abans de tornar al mapa: si no, aturaria el `back()` propi.
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(allowRemove.mock.invocationCallOrder[0]).toBeLessThan(
      back.mock.invocationCallOrder[0] as number,
    );
    await waitFor(() => expect(leavingBlocked()).toBe(false));
    expect(result.current.back.disabled).toBe(false);
  });

  it('si falla, es torna a poder sortir', async () => {
    post.mockRejectedValue(new TypeError('Network request failed'));
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(form(result).error).not.toBeNull());
    expect(leavingBlocked()).toBe(false);
    await act(async () => result.current.back.onPress());
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('si la pantalla ja no hi és quan acaba l’enviament, ni torna enrere ni deixa la confirmació', async () => {
    let resolve: (value: PuntProposat) => void = () => undefined;
    post.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result, unmount } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await unmount();

    await act(async () => resolve(created));
    await act(async () => undefined);
    expect(back).not.toHaveBeenCalled();
    expect(proposalConfirmation.consume()).toBe(false);
  });

  it('els errors dels camps surten en perdre el focus o en enviar, no mentre s’escriu', async () => {
    const { result } = await renderVm();
    await act(async () => form(result).name.onChange('   '));
    expect(form(result).name.error).toBeNull();
    await act(async () => form(result).name.onBlur());
    expect(form(result).name.error).toBe('Omple aquest camp.');
    expect(form(result).municipality.error).toBeNull();

    await act(async () => form(result).submit.onPress());
    expect(form(result).municipality.error).toBe('Omple aquest camp.');
    expect(form(result).description.error).toBe('Omple aquest camp.');
    expect(post).not.toHaveBeenCalled();
  });

  it('compta els caràcters de la descripció', async () => {
    const { result } = await renderVm();
    expect(form(result).description).toMatchObject({ counter: '0/1000', maxLength: 1000 });
    await act(async () => form(result).description.onChange('Cingle'));
    expect(form(result).description.counter).toBe('6/1000');
    expect(form(result).name.maxLength).toBe(100);
    expect(form(result).municipality.maxLength).toBe(100);
  });

  it.each([
    [
      'fora de Catalunya',
      new ApiError(422, 'fora_de_catalunya', ''),
      "Aquest lloc és fora de Catalunya. Només s'hi poden proposar punts de Catalunya.",
      'Torna al mapa',
    ],
    [
      'una proposta repetida',
      new ApiError(409, 'proposal_already_exists', ''),
      'Ja tens una proposta pendent en aquest lloc o amb aquest nom.',
      null,
    ],
    [
      'el límit de propostes',
      new ApiError(409, 'proposal_limit_reached', ''),
      "Ja tens 10 propostes pendents. Espera que se'n revisi alguna.",
      null,
    ],
    [
      'sense xarxa',
      new TypeError('Network request failed'),
      "No s'ha pogut enviar. Torna-ho a provar.",
      'Torna-ho a provar',
    ],
    [
      'un 5xx',
      new ApiError(500, 'internal_error', ''),
      "No s'ha pogut enviar. Torna-ho a provar.",
      'Torna-ho a provar',
    ],
  ])('%s: ho diu i conserva el que s’ha escrit', async (_case, error, message, action) => {
    post.mockRejectedValue(error);
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());

    await waitFor(() => expect(form(result).error?.message).toBe(message));
    expect(form(result).error?.action?.label ?? null).toBe(action);
    expect(form(result).name.value).toBe(' Mirador del Puig ');
    expect(form(result).municipality.value).toBe('Tavertet');
    expect(form(result).description.value).toBe('Cingle sobre el pantà. ');
    expect(form(result).submit.disabled).toBe(false);
    expect(back).not.toHaveBeenCalled();
    expect(proposalConfirmation.consume()).toBe(false);
  });

  it('el reintent torna a enviar el mateix i, si va bé, torna al mapa', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'));
    post.mockResolvedValueOnce(created);
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(form(result).error).not.toBeNull());

    await act(async () => form(result).error?.action?.onPress());
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  });

  it('«Torna al mapa» d’un lloc de fora de Catalunya hi torna sense confirmació', async () => {
    post.mockRejectedValue(new ApiError(422, 'fora_de_catalunya', ''));
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(form(result).error).not.toBeNull());
    await act(async () => form(result).error?.action?.onPress());
    expect(back).toHaveBeenCalledTimes(1);
    expect(proposalConfirmation.consume()).toBe(false);
  });

  it('un 400 de l’API amb els camps bé ofereix tornar al mapa, no revisar els camps', async () => {
    post.mockRejectedValue(new ApiError(400, 'validation_error', ''));
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() =>
      expect(form(result).error).toMatchObject({
        message: "Aquest lloc és fora de Catalunya. Només s'hi poden proposar punts de Catalunya.",
        action: { label: 'Torna al mapa' },
      }),
    );
  });

  it.each([
    ['Saragossa', '41.6488', '-0.8891'],
    ['el mar', '41.2', '3.6'],
    ['lat i lon intercanviades', '1.3089', '42.0112'],
  ])('un lloc de fora de la caixa (%s) no té formulari: diu que és fora', async (_c, lat, lon) => {
    const { result } = await renderVm({ lat, lon });
    expect(result.current.form).toBeNull();
    expect(result.current.invalid).toMatchObject({
      title: 'Aquest lloc és fora de Catalunya',
      action: { label: 'Torna al mapa' },
    });
    result.current.invalid?.action.onPress();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('després d’un timeout, si el reintent diu que ja existeix, és que es va desar: torna al mapa', async () => {
    post.mockRejectedValueOnce(new ApiError(408, 'timeout', ''));
    post.mockRejectedValueOnce(new ApiError(409, 'proposal_already_exists', ''));
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(form(result).error?.action?.label).toBe('Torna-ho a provar'));

    await act(async () => form(result).error?.action?.onPress());
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(proposalConfirmation.consume()).toBe(true);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('sense timeout abans, «ja existeix» és un error de veritat', async () => {
    post.mockRejectedValueOnce(new TypeError('Network request failed'));
    post.mockRejectedValueOnce(new ApiError(409, 'proposal_already_exists', ''));
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(form(result).error).not.toBeNull());
    await act(async () => form(result).error?.action?.onPress());
    await waitFor(() =>
      expect(form(result).error?.message).toBe(
        'Ja tens una proposta pendent en aquest lloc o amb aquest nom.',
      ),
    );
    expect(back).not.toHaveBeenCalled();
  });

  it('«Canvia el lloc» conserva el que s’ha escrit per al lloc nou', async () => {
    const first = await renderVm();
    await fill(first.result);
    await act(async () => form(first.result).location.change.onPress());
    expect(back).toHaveBeenCalledTimes(1);
    await first.unmount();

    // L'usuari toca un altre lloc i torna a prémer «Proposa'l com a punt».
    const { result } = await renderVm({ lat: '41.9', lon: '2.5' });
    expect(form(result).name.value).toBe(' Mirador del Puig ');
    expect(form(result).municipality.value).toBe('Tavertet');
    expect(form(result).description.value).toBe('Cingle sobre el pantà. ');
    expect(form(result).location.coords).toBe('Lat 41,9000 · Lon 2,5000');
  });

  it('un cop enviada, el formulari següent surt buit', async () => {
    post.mockResolvedValue(created);
    const first = await renderVm();
    await fill(first.result);
    await act(async () => form(first.result).submit.onPress());
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    await first.unmount();

    const { result } = await renderVm();
    expect(form(result).name.value).toBe('');
    expect(form(result).municipality.value).toBe('');
    expect(form(result).description.value).toBe('');
  });

  it('el comptador no compta els espais dels extrems, com l’API', async () => {
    const { result } = await renderVm();
    await act(async () => form(result).description.onChange('  Cingle  '));
    expect(form(result).description.counter).toBe('6/1000');
  });

  it('en tornar a escriure, l’error de l’API se’n va', async () => {
    post.mockRejectedValue(new ApiError(409, 'proposal_already_exists', ''));
    const { result } = await renderVm();
    await fill(result);
    await act(async () => form(result).submit.onPress());
    await waitFor(() => expect(form(result).error).not.toBeNull());
    await act(async () => form(result).name.onChange('Mirador del Puig 2'));
    expect(form(result).error).toBeNull();
  });

  it('«Canvia el lloc» torna al mapa', async () => {
    const { result } = await renderVm();
    await act(async () => form(result).location.change.onPress());
    expect(back).toHaveBeenCalledTimes(1);
  });

  it.each([
    [{}],
    [{ lat: 'abc', lon: '1.3' }],
    [{ lat: '42', lon: '' }],
    [{ lat: '91', lon: '1.3' }],
  ])('sense un lloc vàlid (%p) no hi ha formulari i deixa tornar al mapa', async (params) => {
    const { result } = await renderVm(params);
    expect(result.current.form).toBeNull();
    expect(result.current.invalid).toMatchObject({
      title: 'No sabem quin lloc vols proposar',
      action: { label: 'Torna al mapa' },
    });
    result.current.invalid?.action.onPress();
    expect(back).toHaveBeenCalledTimes(1);
  });
});
