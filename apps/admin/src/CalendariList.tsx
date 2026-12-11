import { useEffect, useMemo, useRef, useState } from 'react';
import type { EsdevenimentAdmin, OpcionsCalendariAdmin } from '@talaia/shared';
import {
  CalendariApiError,
  getAdminCalendariOpcions,
  getAdminEsdeveniments,
  patchAdminEsdeveniment,
} from './calendariApi';
import { ScrollableTable } from './ScrollableTable';

type Props = {
  accessToken: string;
  active: boolean;
  onAccessDenied: () => void;
  onCreate: () => void;
  onEdit: (codi: string) => void;
};
const labels: Record<string, string> = {
  fase_llunar: 'Fase lunar',
  pluja_estels: 'Pluja d’estels',
  eclipsi_solar: 'Eclipsi solar',
  eclipsi_llunar: 'Eclipsi lunar',
  conjuncio: 'Conjunció',
  superlluna: 'Superlluna',
};
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('ca');

export function CalendariList({ accessToken, active, onAccessDenied, onCreate, onEdit }: Props) {
  const token = useRef(accessToken);
  token.current = accessToken;
  const [events, setEvents] = useState<EsdevenimentAdmin[] | null>(null);
  const [options, setOptions] = useState<OpcionsCalendariAdmin | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [attempt, setAttempt] = useState(0);
  const [target, setTarget] = useState<EsdevenimentAdmin | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setError('');
    setEvents(null);
    Promise.all([
      getAdminEsdeveniments(token.current, controller.signal),
      getAdminCalendariOpcions(token.current, controller.signal),
    ])
      .then(([list, opts]) => {
        if (controller.signal.aborted) return;
        setEvents(list);
        setOptions(opts);
        setActionError('');
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof CalendariApiError && (cause.status === 401 || cause.status === 403)) {
          onAccessDenied();
          return;
        }
        setError('No s’ha pogut carregar el calendari. Torna-ho a provar.');
      });
    return () => controller.abort();
  }, [active, attempt, onAccessDenied]);

  useEffect(() => {
    if (!active && !pendingRef.current) setTarget(null);
  }, [active]);

  useEffect(() => {
    if (!target || !active) return;
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !pendingRef.current) {
        setTarget(null);
        triggerRef.current?.focus();
      }
      if (event.key !== 'Tab') return;
      const buttons =
        dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      if (!buttons?.length) {
        event.preventDefault();
        return;
      }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [target, active]);

  const phenomenons = useMemo(
    () => new Map((options?.fenomens ?? []).map((f) => [f.codi, f])),
    [options],
  );
  const visible = (events ?? []).filter((event) => {
    const fenomen = phenomenons.get(event.fenomenCodi);
    return (
      (status === 'all' || (status === 'published') === event.publicat) &&
      (type === 'all' || fenomen?.tipus === type) &&
      normalize(`${fenomen?.nom ?? ''} ${event.codi}`).includes(normalize(query.trim()))
    );
  });
  const eventName = (event: EsdevenimentAdmin) =>
    phenomenons.get(event.fenomenCodi)?.nom ?? event.fenomenCodi;
  async function change(event: EsdevenimentAdmin, published: boolean) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setActionError('');
    setNotice('');
    try {
      const result = await patchAdminEsdeveniment(token.current, event.codi, {
        publicat: published,
      });
      if (result.codi !== event.codi || result.publicat !== published)
        throw new Error('Canvi no confirmat');
      setEvents((current) => current?.map((e) => (e.codi === result.codi ? result : e)) ?? null);
      setTarget(null);
      setNotice(published ? 'Esdeveniment tornat a publicar.' : 'Esdeveniment retirat.');
    } catch (cause) {
      if (cause instanceof CalendariApiError && (cause.status === 401 || cause.status === 403))
        onAccessDenied();
      else
        setActionError(
          'No s’ha pogut confirmar el canvi. Torna a carregar la llista abans de reintentar-ho.',
        );
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }
  const formatDate = (event: EsdevenimentAdmin) => {
    const instant = event.maxim ?? event.inici;
    const precision = event.maxim ? event.precisio.maxim : event.precisio.inici;
    // Els dies importats són dates UTC; els calculats segueixen el dia civil català.
    const zone = precision === 'dia' && event.fontCodi ? 'UTC' : 'Europe/Madrid';
    return new Intl.DateTimeFormat('ca-ES', { dateStyle: 'medium', timeZone: zone }).format(
      new Date(instant),
    );
  };

  return (
    <section className="punts-list" aria-labelledby="calendari-heading">
      <div className="punts-heading-row">
        <h2 id="calendari-heading">Calendari d’esdeveniments astronòmics</h2>
        <button type="button" onClick={onCreate}>
          Nou esdeveniment
        </button>
      </div>
      {!events && !error && (
        <p role="status" className="admin-state">
          Carregant esdeveniments…
        </p>
      )}
      {error && (
        <div>
          <p role="alert" className="admin-message">
            {error}
          </p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Torna-ho a provar
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="admin-message">
          {notice}
        </p>
      )}
      {actionError && !target && (
        <div>
          <p role="alert" className="admin-message">
            {actionError}
          </p>
          <button
            type="button"
            onClick={() => {
              setActionError('');
              setAttempt((n) => n + 1);
            }}
          >
            Actualitza la llista
          </button>
        </div>
      )}
      {events && options && (
        <>
          <div className="punts-controls punts-controls--three">
            <label>
              Cerca per fenomen o codi
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              Filtra per estat
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">Tots els estats</option>
                <option value="published">Publicats</option>
                <option value="retired">Retirats</option>
              </select>
            </label>
            <label>
              Filtra per tipus
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="all">Tots els tipus</option>
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!events.length ? (
            <p role="status" className="admin-state">
              Encara no hi ha esdeveniments al calendari.
            </p>
          ) : !visible.length ? (
            <p role="status" className="admin-state">
              No s’han trobat esdeveniments amb aquests criteris.
            </p>
          ) : (
            <ScrollableTable label="Llista d’esdeveniments">
              <table>
                <caption className="visually-hidden">Llista d’esdeveniments</caption>
                <thead>
                  <tr>
                    <th scope="col">Fenomen</th>
                    <th scope="col">Tipus</th>
                    <th scope="col">Data del màxim o inici</th>
                    <th scope="col">Estat</th>
                    <th scope="col">Accions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((event) => (
                    <tr key={event.codi}>
                      <th scope="row">
                        {eventName(event)}
                        <br />
                        <small>{event.codi}</small>
                      </th>
                      <td>
                        {labels[phenomenons.get(event.fenomenCodi)?.tipus ?? ''] ??
                          'Tipus desconegut'}
                      </td>
                      <td>{formatDate(event)}</td>
                      <td>
                        <span
                          className={`punt-status ${event.publicat ? 'punt-status--publicat' : 'punt-status--desactivat'}`}
                        >
                          {event.publicat ? 'Publicat' : 'Retirat'}
                        </span>
                      </td>
                      <td>
                        <div className="punt-row-actions">
                          <button
                            type="button"
                            className="button-secondary"
                            onClick={() => onEdit(event.codi)}
                            aria-label={`Edita ${eventName(event)} ${event.codi}`}
                          >
                            Edita
                          </button>
                          {event.publicat ? (
                            <button
                              type="button"
                              className="button-danger"
                              disabled={pending || Boolean(actionError)}
                              aria-label={`Retira ${eventName(event)} ${event.codi}`}
                              onClick={(e) => {
                                triggerRef.current = e.currentTarget;
                                setActionError('');
                                setTarget(event);
                              }}
                            >
                              Retira
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="button-secondary"
                              disabled={pending || Boolean(actionError)}
                              aria-label={`Torna a publicar ${eventName(event)} ${event.codi}`}
                              onClick={() => void change(event, true)}
                            >
                              Torna a publicar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollableTable>
          )}
        </>
      )}
      {target && active && (
        <div className="punts-dialog-backdrop">
          <div
            ref={dialogRef}
            className="punts-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="retira-event-title"
            aria-describedby="retira-event-desc"
          >
            <h3 id="retira-event-title">Retirar esdeveniment</h3>
            <p id="retira-event-desc">
              Vols retirar <strong>{eventName(target)}</strong> ({target.codi})? Deixarà d’aparèixer
              al calendari; els plans vinculats es conservaran.
            </p>
            {actionError && (
              <p role="alert" className="admin-message">
                {actionError}
              </p>
            )}
            <div className="punt-form-actions">
              <button
                ref={cancelRef}
                type="button"
                disabled={pending}
                onClick={() => {
                  setTarget(null);
                  triggerRef.current?.focus();
                }}
              >
                Cancel·la
              </button>
              {actionError && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setTarget(null);
                    setActionError('');
                    setAttempt((n) => n + 1);
                  }}
                >
                  Actualitza la llista
                </button>
              )}
              <button
                type="button"
                disabled={pending || Boolean(actionError)}
                onClick={() => void change(target, false)}
              >
                {pending ? 'Retirant…' : 'Confirma la retirada'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
