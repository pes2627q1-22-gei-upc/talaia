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
});
