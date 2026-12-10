import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PuntPendent } from '@talaia/shared';

import { ModeracioPunts } from '../ModeracioPunts';

const punt: PuntPendent = {
  id: 'punt-1',
  slug: 'mirador',
  nom: 'Mirador',
  municipi: 'Sant Cugat',
  descripcio: 'Descripció de la proposta',
  lat: 41.47,
  lon: 2.08,
  altitud: null,
  horitzoObert: null,
  accessibilitat: null,
  sqm: null,
  estat: 'PENDENT',
  origen: 'COMUNITAT',
  dataCreacio: '2026-12-01T10:00:00Z',
  dataActualitzacio: '2026-12-01T10:00:00Z',
  creador: { id: 'usuari', nom: 'Anna' },
};

afterEach(() => vi.unstubAllGlobals());

describe('Moderació de punts proposats', () => {
  it('mostra el detall i demana confirmació per aprovar i rebutjar', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, options?: RequestInit) =>
      options?.method === 'PATCH' ? Response.json(punt) : Response.json([punt]),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<ModeracioPunts accessToken="token" active onAccessDenied={vi.fn()} />);
    await user.click(await screen.findByText('Mostra els detalls de Mirador'));
    expect(screen.getByText('Descripció de la proposta')).toBeVisible();
    expect(screen.getByText('Coordenades: 41.47, 2.08')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Obre al mapa' })).toHaveAttribute(
      'href',
      'https://www.openstreetmap.org/?mlat=41.47&mlon=2.08#map=16/41.47/2.08',
    );
    expect(screen.getByText('Proposat per: Anna')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Aprova Mirador' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('aprovar i publicar');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel·la' }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Rebutja Mirador' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('rebutjar');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirma' }),
    );
    expect(await screen.findByText('Mirador s’ha rebutjat.')).toBeInTheDocument();
    expect(screen.getByText('No hi ha punts pendents de moderació.')).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ estat: 'REBUTJAT' });
  });

  it('publica un punt després de confirmar', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, options?: RequestInit) =>
      options?.method === 'PATCH' ? Response.json(punt) : Response.json([punt]),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<ModeracioPunts accessToken="token" active onAccessDenied={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Aprova Mirador' }));
    await user.click(screen.getByRole('button', { name: 'Confirma' }));
    expect(await screen.findByText('Mirador s’ha aprovat i publicat.')).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ estat: 'PUBLICAT' });
  });

  it('actualitza la cua si el punt ja ha canviat', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json([punt]))
      .mockResolvedValueOnce(
        Response.json({ error: { code: 'already_moderated' } }, { status: 409 }),
      )
      .mockResolvedValueOnce(Response.json([]));
    vi.stubGlobal('fetch', fetchMock);
    render(<ModeracioPunts accessToken="token" active onAccessDenied={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Aprova Mirador' }));
    await user.click(screen.getByRole('button', { name: 'Confirma' }));
    expect(await screen.findByText(/ja no està disponible per moderar/)).toBeInTheDocument();
    expect(await screen.findByText('No hi ha punts pendents de moderació.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('permet actualitzar la cua si el resultat de la petició és incert', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json([punt]))
        .mockRejectedValueOnce(new Error('xarxa'))
        .mockResolvedValueOnce(Response.json([])),
    );
    render(<ModeracioPunts accessToken="token" active onAccessDenied={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Rebutja Mirador' }));
    await user.click(screen.getByRole('button', { name: 'Confirma' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’ha pogut confirmar');
    await user.click(screen.getByRole('button', { name: 'Actualitza la cua' }));
    expect(await screen.findByText('No hi ha punts pendents de moderació.')).toBeInTheDocument();
  });

  it('ofereix reintent quan falla la càrrega i gestiona la pèrdua d’accés', async () => {
    const user = userEvent.setup();
    const denied = vi.fn();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new Error('xarxa'))
        .mockResolvedValueOnce(Response.json({ error: {} }, { status: 403 })),
    );
    render(<ModeracioPunts accessToken="token" active onAccessDenied={denied} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’han pogut carregar');
    await user.click(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    await waitFor(() => expect(denied).toHaveBeenCalledOnce());
  });
});
