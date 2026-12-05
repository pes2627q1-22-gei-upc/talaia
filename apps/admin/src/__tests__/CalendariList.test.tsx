import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CalendariList } from '../CalendariList';

const event = {
  codi: 'perseids-2027',
  fenomenCodi: 'perseids',
  fontCodi: 'imo-2027',
  inici: '2027-08-01T00:00:00Z',
  maxim: '2027-08-12T12:00:00Z',
  precisio: { inici: 'dia', maxim: 'dia', fi: 'dia' },
  publicat: true,
};
const options = {
  fenomens: [{ codi: 'perseids', nom: 'Perseids', tipus: 'pluja_estels' }],
  fonts: [],
  metodesCalcul: [],
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

describe('llista administrativa del calendari', () => {
  it('filtra, confirma la retirada i permet republicar', async () => {
    const user = userEvent.setup();
    let current = event;
    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url).endsWith('/opcions')) return response(options);
      if (init?.method === 'PATCH') {
        current = { ...current, ...JSON.parse(String(init.body)) };
        return response(current);
      }
      return response([current]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <CalendariList
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        active
        accessToken="token"
        onAccessDenied={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Calendari d’esdeveniments astronòmics' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('row', { name: /Perseids/ })).toHaveTextContent('Publicat');
    await user.type(screen.getByLabelText('Cerca per fenomen o codi'), 'perseids-2027');
    await user.selectOptions(screen.getByLabelText('Filtra per tipus'), 'pluja_estels');
    await user.click(screen.getByRole('button', { name: /Retira Perseids/ }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('els plans vinculats es conservaran');
    await user.click(screen.getByRole('button', { name: 'Confirma la retirada' }));
    expect(await screen.findByRole('row', { name: /Perseids/ })).toHaveTextContent('Retirat');
    await user.selectOptions(screen.getByLabelText('Filtra per estat'), 'retired');
    await user.click(screen.getByRole('button', { name: /Torna a publicar Perseids/ }));
    expect(
      await screen.findByText('No s’han trobat esdeveniments amb aquests criteris.'),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(2);
  });
  it('mostra errors de càrrega i permet reintentar', async () => {
    const user = userEvent.setup();
    let fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL) =>
        fail ? response({}, 500) : response(String(url).endsWith('/opcions') ? options : []),
      ),
    );
    render(
      <CalendariList
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        active
        accessToken="token"
        onAccessDenied={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’ha pogut carregar');
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(
      await screen.findByText('Encara no hi ha esdeveniments al calendari.'),
    ).toBeInTheDocument();
  });
  it('notifica l’accés denegat', async () => {
    const denied = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({ error: { code: 'forbidden' } }, 403)),
    );
    render(
      <CalendariList
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        active
        accessToken="token"
        onAccessDenied={denied}
      />,
    );
    await waitFor(() => expect(denied).toHaveBeenCalled());
  });
  it('demana actualitzar la llista quan no es pot confirmar una retirada', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === 'PATCH') throw new Error('xarxa');
        return response(String(url).endsWith('/opcions') ? options : [event]);
      }),
    );
    render(
      <CalendariList
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        active
        accessToken="token"
        onAccessDenied={vi.fn()}
      />,
    );
    await user.click(await screen.findByRole('button', { name: /Retira Perseids/ }));
    await user.click(screen.getByRole('button', { name: 'Confirma la retirada' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’ha pogut confirmar');
    expect(screen.getByRole('button', { name: 'Confirma la retirada' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Actualitza la llista' }));
    expect(await screen.findByRole('row', { name: /Perseids/ })).toHaveTextContent('Publicat');
  });
});
