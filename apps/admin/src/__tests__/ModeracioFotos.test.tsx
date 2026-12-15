import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FotoPendent } from '@talaia/shared';

import { ModeracioFotos } from '../ModeracioFotos';

const foto: FotoPendent = {
  id: 'foto-1',
  puntId: 'punt-1',
  puntNom: 'Mirador',
  url: 'https://storage.example/foto.jpg',
  creador: { id: 'usuari', nom: 'Anna' },
  dataCreacio: '2026-12-01T10:00:00Z',
};
afterEach(() => vi.unstubAllGlobals());

describe('Moderació de fotografies', () => {
  it('permet recuperar-se d’un error de càrrega de la cua', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValueOnce(new Error('xarxa')).mockResolvedValueOnce(Response.json([])),
    );
    render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’han pogut carregar');
    await user.click(screen.getByRole('button', { name: 'Torna-ho a provar' }));
    expect(
      await screen.findByText('No hi ha fotografies pendents de moderació.'),
    ).toBeInTheDocument();
  });

  it.each(['load', 'decision'])('notifica la pèrdua de permisos durant %s', async (step) => {
    const user = userEvent.setup();
    const denied = vi.fn();
    const fetchMock = vi.fn();
    if (step === 'decision') fetchMock.mockResolvedValueOnce(Response.json([foto]));
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { code: 'forbidden' } }, { status: 403 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<ModeracioFotos accessToken="token" active onAccessDenied={denied} />);
    if (step === 'decision') {
      await user.click(
        await screen.findByRole('button', { name: 'Rebutja la fotografia de Mirador' }),
      );
      await user.click(screen.getByRole('button', { name: 'Confirma' }));
    }
    await waitFor(() => expect(denied).toHaveBeenCalledOnce());
  });

  it('manté el focus al diàleg i el retorna en cancel·lar amb Escape', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([foto])),
    );
    render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
    const trigger = await screen.findByRole('button', { name: 'Rebutja la fotografia de Mirador' });
    await user.click(trigger);
    const cancel = screen.getByRole('button', { name: 'Cancel·la' });
    const confirm = screen.getByRole('button', { name: 'Confirma' });
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
  it('impedeix aprovar fins que la foto es carrega i confirma l’aprovació', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, options?: RequestInit) =>
      options?.method === 'PATCH'
        ? Response.json({ id: foto.id, estat: 'APROVADA' })
        : Response.json([foto]),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
    const image = await screen.findByRole('img', { name: 'Fotografia pendent de Mirador' });
    const approve = screen.getByRole('button', { name: 'Aprova la fotografia de Mirador' });
    expect(approve).toBeDisabled();
    expect(screen.getByText('Enviada per: Anna')).toBeInTheDocument();
    fireEvent.load(image);
    expect(approve).toBeEnabled();
    await user.click(approve);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('publicarà a la galeria');
    await user.click(screen.getByRole('button', { name: 'Confirma' }));
    expect(await screen.findByText('Fotografia aprovada.')).toBeInTheDocument();
    expect(screen.getByText('No hi ha fotografies pendents de moderació.')).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ estat: 'APROVADA' });
  });

  it.each(['missing', 'error'])(
    'permet recarregar si la imatge falla (%s) i no aprovar-la',
    async (failure) => {
      const user = userEvent.setup();
      const first = failure === 'missing' ? { ...foto, url: null } : foto;
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(Response.json([first]))
          .mockResolvedValueOnce(Response.json([foto])),
      );
      render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
      if (failure === 'error') fireEvent.error(await screen.findByRole('img'));
      expect(await screen.findByRole('alert')).toHaveTextContent('Cal veure-la abans d’aprovar-la');
      expect(
        screen.getByRole('button', { name: 'Aprova la fotografia de Mirador' }),
      ).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Actualitza la cua' }));
      fireEvent.load(await screen.findByRole('img'));
      expect(screen.getByRole('button', { name: 'Aprova la fotografia de Mirador' })).toBeEnabled();
    },
  );

  it('demana confirmació per rebutjar i informa que la foto s’eliminarà', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, options?: RequestInit) =>
      options?.method === 'PATCH' ? new Response(null, { status: 204 }) : Response.json([foto]),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
    await user.click(
      await screen.findByRole('button', { name: 'Rebutja la fotografia de Mirador' }),
    );
    expect(screen.getByRole('alertdialog')).toHaveTextContent('La fotografia s’eliminarà');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel·la' }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Rebutja la fotografia de Mirador' }));
    await user.click(screen.getByRole('button', { name: 'Confirma' }));
    expect(await screen.findByText('Fotografia rebutjada i eliminada.')).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({ estat: 'REBUTJADA' });
  });

  it.each([404, 409])(
    'actualitza la cua després d’una resposta %i sense atribuir la decisió',
    async (status) => {
      const user = userEvent.setup();
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(Response.json([foto]))
          .mockResolvedValueOnce(Response.json({ error: {} }, { status }))
          .mockResolvedValueOnce(Response.json([])),
      );
      render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
      await user.click(
        await screen.findByRole('button', { name: 'Rebutja la fotografia de Mirador' }),
      );
      await user.click(screen.getByRole('button', { name: 'Confirma' }));
      expect(await screen.findByText(/ja no està disponible per moderar/)).toBeInTheDocument();
      expect(
        await screen.findByText('No hi ha fotografies pendents de moderació.'),
      ).toBeInTheDocument();
    },
  );

  it('mostra errors incerts i ofereix actualitzar abans de repetir', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json([foto]))
        .mockResolvedValueOnce(
          Response.json({ error: { code: 'storage_unavailable' } }, { status: 503 }),
        )
        .mockResolvedValueOnce(Response.json([])),
    );
    render(<ModeracioFotos accessToken="token" active onAccessDenied={vi.fn()} />);
    await user.click(
      await screen.findByRole('button', { name: 'Rebutja la fotografia de Mirador' }),
    );
    await user.click(screen.getByRole('button', { name: 'Confirma' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No s’ha pogut confirmar');
    await user.click(screen.getByRole('button', { name: 'Actualitza la cua' }));
    expect(
      await screen.findByText('No hi ha fotografies pendents de moderació.'),
    ).toBeInTheDocument();
  });
});
