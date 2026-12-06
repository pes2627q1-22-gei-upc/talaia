import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  EsdevenimentAdmin,
  EsdevenimentAdminCanvis,
  EsdevenimentAdminNou,
  OpcionsCalendariAdmin,
  PrecisioTemporal,
  TextosOcurrencia,
} from '@talaia/shared';
import {
  CalendariApiError,
  createAdminEsdeveniment,
  getAdminCalendariOpcions,
  getAdminEsdeveniment,
  patchAdminEsdeveniment,
} from './calendariApi';
import { convencio, emptyForm, fromEvent, payload, type FormValues } from './calendariFormModel';
import type { CampTemporal, DataFormulari } from './calendariDates';

type Props = {
  accessToken: string;
  codi?: string;
  onCancel: () => void;
  onSaved: (action: 'created' | 'updated') => void;
  onAccessDenied: () => void;
};
const emptyTime = (): DataFormulari => ({ data: '', hora: '', precisio: 'dia' });
const titles: Record<CampTemporal, string> = { inici: 'Inici', fi: 'Final', maxim: 'Màxim' };
const precisionLabels: Record<PrecisioTemporal, string> = {
  dia: 'Dia',
  hora: 'Hora',
  minut: 'Minut',
  segon: 'Segon',
};
const types: Record<string, string> = {
  fase_llunar: 'Fase lunar',
  pluja_estels: 'Pluja d’estels',
  eclipsi_solar: 'Eclipsi solar',
  eclipsi_llunar: 'Eclipsi lunar',
  conjuncio: 'Conjunció',
  superlluna: 'Superlluna',
};
const langs = { ca: 'Català', es: 'Castellà', en: 'Anglès' } as const;
const saveErrors: Record<string, string> = {
  event_already_exists: 'Ja existeix un esdeveniment amb aquest codi.',
  phenomenon_not_found:
    'El fenomen seleccionat ja no està disponible. Torna a carregar el formulari.',
  source_not_found: 'La font seleccionada ja no està disponible. Torna a carregar el formulari.',
  method_not_found: 'El mètode seleccionat ja no està disponible. Torna a carregar el formulari.',
  validation_error:
    'Les dades no són vàlides segons l’API. Revisa els camps abans de tornar-ho a provar.',
};

export function CalendariForm({ accessToken, codi, onCancel, onSaved, onAccessDenied }: Props) {
  const token = useRef(accessToken);
  token.current = accessToken;
  const [values, setValues] = useState<FormValues>(emptyForm);
  const [initial, setInitial] = useState<FormValues | null>(null);
  const [original, setOriginal] = useState<EsdevenimentAdmin | null>(null);
  const [options, setOptions] = useState<OpcionsCalendariAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    Promise.all([
      getAdminCalendariOpcions(token.current, controller.signal),
      codi ? getAdminEsdeveniment(token.current, codi, controller.signal) : Promise.resolve(null),
    ])
      .then(([opts, event]) => {
        setOptions(opts);
        setOriginal(event);
        if (event) {
          const form = fromEvent(
            event,
            opts.fenomens.find((f) => f.codi === event.fenomenCodi)?.tipus,
          );
          setValues(form);
          setInitial(structuredClone(form));
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof CalendariApiError && (cause.status === 401 || cause.status === 403))
          onAccessDenied();
        else setLoadError('No s’han pogut carregar les dades. Torna-ho a provar.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [codi, attempt, onAccessDenied]);
  const update = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setError('');
    setStatus('');
  };
  const selected = options?.fenomens.find((f) => f.codi === values.fenomenCodi);
  const updateTime = (key: CampTemporal, changes: Partial<DataFormulari>) => {
    const time = values[key];
    if (time) update(key, { ...time, ...changes });
  };
  const updateText = (
    lang: keyof TextosOcurrencia,
    key: 'notaVisibilitat' | 'consellObservacio',
    text: string,
  ) =>
    update('textos', {
      ...values.textos,
      [lang]: {
        ...(values.textos[lang] ?? { notaVisibilitat: '', consellObservacio: '' }),
        [key]: text,
      },
    });
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    setError('');
    setStatus('');
    let data: EsdevenimentAdminNou | EsdevenimentAdminCanvis;
    const originalType = options?.fenomens.find((f) => f.codi === original?.fenomenCodi)?.tipus;
    try {
      data = payload(values, initial, original, selected?.tipus, originalType);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Revisa les dades.');
      return;
    }
    if (original && Object.keys(data).length === 0) {
      setStatus('No hi ha canvis per desar.');
      return;
    }
    if (original && initial) {
      const newZone = convencio(
        {
          fontCodi: values.provenance === 'font' ? values.fontCodi : null,
          metodeCalcul: values.provenance === 'metode' ? values.metodeCalcul : null,
        },
        selected?.tipus,
      );
      const adjusted =
        convencio(original, originalType) !== newZone &&
        (['inici', 'fi', 'maxim'] as const).some((key) => {
          const value = values[key];
          const before = initial[key];
          return (
            value?.precisio === 'dia' &&
            before?.precisio === 'dia' &&
            value.data === before.data &&
            key in data &&
            data[key] !== original[key]
          );
        });
      if (
        adjusted &&
        !window.confirm(
          'Per conservar els dies mostrats, aquest canvi ajustarà els límits horaris desats. Això pot afectar el calendari públic. Vols continuar?',
        )
      )
        return;
    }
    busy.current = true;
    setSaving(true);
    try {
      if (original)
        await patchAdminEsdeveniment(token.current, original.codi, data as EsdevenimentAdminCanvis);
      else await createAdminEsdeveniment(token.current, data as EsdevenimentAdminNou);
      onSaved(original ? 'updated' : 'created');
    } catch (cause) {
      if (cause instanceof CalendariApiError && (cause.status === 401 || cause.status === 403))
        onAccessDenied();
      else if (cause instanceof CalendariApiError && cause.code && saveErrors[cause.code])
        setError(saveErrors[cause.code]!);
      else
        setError(
          'No s’ha pogut desar. Revisa les dades i, si cal, actualitza la llista abans de reintentar.',
        );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <section className="punt-form-panel" aria-labelledby="calendari-form-title">
      <h2 id="calendari-form-title">{codi ? 'Edita l’esdeveniment' : 'Nou esdeveniment'}</h2>
      {loading && <p role="status">Carregant dades…</p>}
      {loadError && (
        <div>
          <p role="alert">{loadError}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Torna-ho a provar
          </button>
          <button type="button" onClick={onCancel}>
            Torna a la llista
          </button>
        </div>
      )}
      {!loading && !loadError && options && (
        <form className="punt-form" onSubmit={submit}>
          <label>
            Codi
            <input
              value={values.codi}
              required
              disabled={Boolean(codi)}
              maxLength={100}
              onChange={(e) => update('codi', e.target.value)}
            />
          </label>
          <label>
            Fenomen
            <select
              required
              value={values.fenomenCodi}
              onChange={(e) => {
                const next = e.target.value;
                const nextType = options.fenomens.find((f) => f.codi === next)?.tipus;
                if (
                  nextType !== 'pluja_estels' &&
                  (values.zhrValor || values.radiantAR || values.radiantDec)
                ) {
                  setValues((v) => ({
                    ...v,
                    fenomenCodi: next,
                    zhrValor: '',
                    radiantAR: '',
                    radiantDec: '',
                  }));
                  setStatus(
                    'S’han netejat la ZHR i el radiant perquè el nou fenomen no és una pluja d’estels.',
                  );
                  setError('');
                } else update('fenomenCodi', next);
              }}
            >
              <option value="">Selecciona un fenomen</option>
              {values.fenomenCodi && !selected && (
                <option value={values.fenomenCodi} disabled>
                  {values.fenomenCodi} (no disponible)
                </option>
              )}
              {Object.entries(types).map(([type, label]) => {
                const items = options.fenomens.filter((f) => f.tipus === type);
                return items.length ? (
                  <optgroup key={type} label={label}>
                    {items.map((f) => (
                      <option key={f.codi} value={f.codi}>
                        {f.nom}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </select>
          </label>
          <label>
            Procedència
            <select
              value={values.provenance}
              onChange={(e) => update('provenance', e.target.value as 'font' | 'metode')}
            >
              <option value="font">Publicació</option>
              <option value="metode">Mètode de càlcul</option>
            </select>
          </label>
          {values.provenance === 'font' ? (
            <label>
              Font
              <select
                required
                value={values.fontCodi}
                onChange={(e) => update('fontCodi', e.target.value)}
              >
                <option value="">Selecciona una font</option>
                {values.fontCodi && !options.fonts.some((f) => f.codi === values.fontCodi) && (
                  <option value={values.fontCodi} disabled>
                    {values.fontCodi} (no disponible)
                  </option>
                )}
                {options.fonts.map((f) => (
                  <option key={f.codi} value={f.codi}>
                    {f.organitzacio} · {f.titol}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Mètode de càlcul
              <select
                required
                value={values.metodeCalcul}
                onChange={(e) => update('metodeCalcul', e.target.value)}
              >
                <option value="">Selecciona un mètode</option>
                {values.metodeCalcul && !options.metodesCalcul.includes(values.metodeCalcul) && (
                  <option value={values.metodeCalcul} disabled>
                    {values.metodeCalcul} (no disponible)
                  </option>
                )}
                {options.metodesCalcul.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Referència de la font
            <input
              value={values.referenciaFont}
              maxLength={4000}
              onChange={(e) => update('referenciaFont', e.target.value)}
            />
          </label>
          <p>
            Les hores són en hora de Catalunya. Si la font les indica en UTC, converteix-les abans
            d’introduir-les.
          </p>
          {(['inici', 'fi', 'maxim'] as const).map((key) => {
            const time = values[key];
            return (
              <fieldset key={key}>
                <legend>{titles[key]}</legend>
                {key === 'maxim' && (
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(time)}
                      onChange={(e) => update('maxim', e.target.checked ? emptyTime() : null)}
                    />{' '}
                    Indica el màxim
                  </label>
                )}
                {time && (
                  <>
                    <label>
                      Data {titles[key].toLocaleLowerCase()}
                      <input
                        type="date"
                        required
                        value={time.data}
                        onChange={(e) => updateTime(key, { data: e.target.value })}
                      />
                    </label>
                    <label>
                      Precisió {titles[key].toLocaleLowerCase()}
                      <select
                        value={time.precisio}
                        onChange={(e) =>
                          updateTime(key, {
                            precisio: e.target.value as PrecisioTemporal,
                            hora: '',
                          })
                        }
                      >
                        {Object.entries(precisionLabels).map(([value, name]) => (
                          <option key={value} value={value}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    {time.precisio !== 'dia' && (
                      <label>
                        Hora {titles[key].toLocaleLowerCase()}
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder={
                            time.precisio === 'hora'
                              ? 'HH'
                              : time.precisio === 'minut'
                                ? 'HH:MM'
                                : 'HH:MM:SS'
                          }
                          required
                          value={time.hora}
                          onChange={(e) => updateTime(key, { hora: e.target.value })}
                        />
                      </label>
                    )}
                  </>
                )}
              </fieldset>
            );
          })}
          <label>
            Rellevància
            <select
              value={values.rellevancia}
              onChange={(e) => update('rellevancia', e.target.value as FormValues['rellevancia'])}
            >
              <option value="principal">Principal</option>
              <option value="secundari">Secundària</option>
            </select>
          </label>
          <label>
            Dificultat d’observació
            <select
              value={values.dificultatObservacio}
              onChange={(e) =>
                update('dificultatObservacio', e.target.value as FormValues['dificultatObservacio'])
              }
            >
              <option value="baixa">Baixa</option>
              <option value="mitjana">Mitjana</option>
              <option value="alta">Alta</option>
            </select>
          </label>
          {selected?.tipus === 'pluja_estels' && (
            <fieldset>
              <legend>Dades de la pluja d’estels (opcionals)</legend>
              <label>
                ZHR
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={values.zhrValor}
                  onChange={(e) => update('zhrValor', e.target.value)}
                />
              </label>
              <label>
                Qualificador ZHR
                <select
                  value={values.zhrQualificador}
                  onChange={(e) =>
                    update('zhrQualificador', e.target.value as FormValues['zhrQualificador'])
                  }
                >
                  {['estimat', 'aproximat', 'minim', 'variable'].map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Ascensió recta del radiant (graus)
                <input
                  type="number"
                  min="0"
                  max="359.999999"
                  step="any"
                  value={values.radiantAR}
                  onChange={(e) => update('radiantAR', e.target.value)}
                />
              </label>
              <label>
                Declinació del radiant (graus)
                <input
                  type="number"
                  min="-90"
                  max="90"
                  step="any"
                  value={values.radiantDec}
                  onChange={(e) => update('radiantDec', e.target.value)}
                />
              </label>
            </fieldset>
          )}
          {(Object.keys(langs) as (keyof TextosOcurrencia)[]).map((lang) => {
            const text = values.textos[lang];
            return (
              <fieldset key={lang}>
                <legend>{langs[lang]}</legend>
                {!text ? (
                  <button type="button" onClick={() => updateText(lang, 'notaVisibilitat', '')}>
                    Afegeix la traducció en {langs[lang]}
                  </button>
                ) : (
                  <>
                    <label>
                      Nota de visibilitat ({langs[lang]})
                      <textarea
                        value={text.notaVisibilitat}
                        maxLength={4000}
                        onChange={(e) => updateText(lang, 'notaVisibilitat', e.target.value)}
                      />
                    </label>
                    <label>
                      Consell d’observació ({langs[lang]})
                      <textarea
                        value={text.consellObservacio}
                        maxLength={4000}
                        onChange={(e) => updateText(lang, 'consellObservacio', e.target.value)}
                      />
                    </label>
                  </>
                )}
              </fieldset>
            );
          })}
          {!codi && (
            <label>
              <input
                type="checkbox"
                checked={values.publicat}
                onChange={(e) => update('publicat', e.target.checked)}
              />{' '}
              Publicat
            </label>
          )}
          {error && (
            <p role="alert" className="admin-message">
              {error}
            </p>
          )}
          {status && <p role="status">{status}</p>}
          <div className="punt-form-actions">
            <button type="button" disabled={saving} onClick={onCancel}>
              Cancel·la
            </button>
            <button type="submit" disabled={saving}>
              {saving ? 'Desant…' : codi ? 'Desa els canvis' : 'Crea l’esdeveniment'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
