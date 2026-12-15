import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalendariForm } from '../CalendariForm';

const options = {
  fenomens: [
    { codi: 'perseids', nom: 'Perseids', tipus: 'pluja_estels' },
    { codi: 'lluna-nova', nom: 'Lluna nova', tipus: 'fase_llunar' },
  ],
  fonts: [
    {
      codi: 'imo',
      organitzacio: 'IMO',
      titol: 'Calendari',
      url: 'https://example.com',
      anyPublicacio: 2027,
    },
  ],
  metodesCalcul: ['Astronomy Engine'],
};
const event = {
  codi: 'lluna-2027',
  fenomenCodi: 'lluna-nova',
  fontCodi: null,
  metodeCalcul: 'Astronomy Engine',
  referenciaFont: null,
  inici: '2027-10-28T22:00:00.000Z',
  fi: '2027-10-29T21:59:59.000Z',
  maxim: '2027-10-29T13:37:05.000Z',
  precisio: { inici: 'dia', fi: 'dia', maxim: 'segon' },
  rellevancia: 'principal',
  dificultatObservacio: 'baixa',
  zhr: null,
  radiantMaxim: null,
  textos: { ca: { notaVisibilitat: 'Nota', consellObservacio: 'Consell' } },
  publicat: true,
  detallCalcul: {},
  dataActualitzacio: '2026-12-01T00:00:00.000Z',
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

describe('formulari administratiu del calendari', () => {
  it.each([
    ['phenomenon_not_found', 'El fenomen seleccionat ja no està disponible'],
    ['source_not_found', 'La font seleccionada ja no està disponible'],
    ['method_not_found', 'El mètode seleccionat ja no està disponible'],
    ['validation_error', 'Les dades no són vàlides segons l’API'],
  ])('explica l’error %s en desar', async (code, message) => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'PATCH'
          ? response({ error: { code } }, 422)
          : response(String(url).endsWith('/opcions') ? options : event),
      ),
    );
    render(
      <CalendariForm
        codi="lluna-2027"
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    await user.type(await screen.findByLabelText('Referència de la font'), 'Actualitzada');
    await user.click(screen.getByRole('button', { name: 'Desa els canvis' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
  it('demana confirmació abans d’ajustar els dies en canviar la procedència', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? response(event)
        : response(String(url).endsWith('/opcions') ? options : event),
    );
    vi.stubGlobal('confirm', confirm);
    vi.stubGlobal('fetch', fetchMock);
    render(
      <CalendariForm
        codi="lluna-2027"
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    await screen.findByLabelText('Data inici');
    await user.selectOptions(screen.getByLabelText('Procedència'), 'font');
    await user.selectOptions(screen.getByLabelText('Font'), 'imo');
    await user.click(screen.getByRole('button', { name: 'Desa els canvis' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Desa els canvis' }));
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1),
    );
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({
      fontCodi: 'imo',
      metodeCalcul: null,
      inici: '2027-10-29T00:00:00.000Z',
      fi: '2027-10-29T23:59:59.000Z',
    });
  });
  it('crea una ocurrència amb font existent, precisió i tres idiomes', async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'POST' ? response({}, 201) : response(options),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <CalendariForm
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={saved}
        onAccessDenied={vi.fn()}
      />,
    );
    await screen.findByLabelText('Fenomen');
    await user.type(screen.getByLabelText('Codi'), 'perseids-2027');
    await user.selectOptions(screen.getByLabelText('Fenomen'), 'perseids');
    expect(screen.getByLabelText('ZHR')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Font'), 'imo');
    await user.type(screen.getByLabelText('Data inici'), '2027-08-01');
    await user.type(screen.getByLabelText('Data final'), '2027-08-15');
    for (const lang of ['Català', 'Castellà', 'Anglès']) {
      await user.type(screen.getByLabelText(`Nota de visibilitat (${lang})`), 'Nota');
      await user.type(screen.getByLabelText(`Consell d’observació (${lang})`), 'Consell');
    }
    await user.click(screen.getByRole('button', { name: 'Crea l’esdeveniment' }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith('created'));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      codi: 'perseids-2027',
      fontCodi: 'imo',
      inici: '2027-08-01T00:00:00.000Z',
      fi: '2027-08-15T23:59:59.000Z',
      maxim: null,
    });
  });
  it('edita una referència sense canviar les dates ni afegir traduccions', async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? response(event)
        : response(String(url).endsWith('/opcions') ? options : event),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <CalendariForm
        codi="lluna-2027"
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={saved}
        onAccessDenied={vi.fn()}
      />,
    );
    expect(await screen.findByLabelText('Data inici')).toHaveValue('2027-10-29');
    await user.type(screen.getByLabelText('Referència de la font'), 'Font revisada');
    await user.click(screen.getByRole('button', { name: 'Desa els canvis' }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith('updated'));
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ referenciaFont: 'Font revisada' });
  });
  it('mostra errors de dades i permet cancel·lar', async () => {
    const user = userEvent.setup();
    const cancel = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response(options)),
    );
    render(
      <CalendariForm
        accessToken="token"
        onCancel={cancel}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    await screen.findByLabelText('Fenomen');
    await user.click(screen.getByRole('button', { name: 'Cancel·la' }));
    expect(cancel).toHaveBeenCalledOnce();
  });
  it('permet recuperar el formulari després d’un error de càrrega', async () => {
    const user = userEvent.setup();
    let failed = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => (failed ? response({}, 500) : response(options))),
    );
    render(
      <CalendariForm
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’han pogut carregar');
    failed = false;
    await user.click(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(await screen.findByLabelText('Fenomen')).toBeInTheDocument();
  });
  it('neteja les dades de pluja quan es canvia a una fase lunar', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response(options)),
    );
    render(
      <CalendariForm
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    await user.selectOptions(await screen.findByLabelText('Fenomen'), 'perseids');
    await user.type(screen.getByLabelText('ZHR'), '100');
    await user.type(screen.getByLabelText('Ascensió recta del radiant (graus)'), '48');
    await user.selectOptions(screen.getByLabelText('Fenomen'), 'lluna-nova');
    expect(screen.queryByLabelText('ZHR')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('S’han netejat la ZHR i el radiant');
    await user.selectOptions(screen.getByLabelText('Fenomen'), 'perseids');
    expect(screen.getByLabelText('ZHR')).toHaveValue(null);
    expect(screen.getByLabelText('Ascensió recta del radiant (graus)')).toHaveValue(null);
  });
  it('informa que no hi ha canvis sense enviar cap PATCH', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: RequestInfo | URL) =>
      response(String(url).endsWith('/opcions') ? options : event),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <CalendariForm
        codi="lluna-2027"
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    await screen.findByLabelText('Data inici');
    await user.click(screen.getByRole('button', { name: 'Desa els canvis' }));
    expect(screen.getByRole('status')).toHaveTextContent('No hi ha canvis per desar');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('rebutja un interval incorrecte abans de fer la petició', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: RequestInfo | URL) =>
      response(String(url).endsWith('/opcions') ? options : event),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <CalendariForm
        codi="lluna-2027"
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
        onAccessDenied={vi.fn()}
      />,
    );
    const end = await screen.findByLabelText('Data final');
    await user.clear(end);
    await user.type(end, '2027-10-27');
    await user.click(screen.getByRole('button', { name: 'Desa els canvis' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Revisa les dates');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('mostra el conflicte si ja existeix el codi en crear', async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'POST'
          ? response({ error: { code: 'event_already_exists', message: 'Duplicat' } }, 409)
          : response(options),
      ),
    );
    render(
      <CalendariForm
        accessToken="token"
        onCancel={vi.fn()}
        onSaved={saved}
        onAccessDenied={vi.fn()}
      />,
    );
    await user.type(await screen.findByLabelText('Codi'), 'perseids-2027');
    await user.selectOptions(screen.getByLabelText('Fenomen'), 'perseids');
    await user.selectOptions(screen.getByLabelText('Font'), 'imo');
    await user.type(screen.getByLabelText('Data inici'), '2027-08-01');
    await user.type(screen.getByLabelText('Data final'), '2027-08-15');
    for (const lang of ['Català', 'Castellà', 'Anglès']) {
      await user.type(screen.getByLabelText(`Nota de visibilitat (${lang})`), 'Nota');
      await user.type(screen.getByLabelText(`Consell d’observació (${lang})`), 'Consell');
    }
    await user.click(screen.getByRole('button', { name: 'Crea l’esdeveniment' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ja existeix un esdeveniment amb aquest codi',
    );
    expect(saved).not.toHaveBeenCalled();
  });
});
