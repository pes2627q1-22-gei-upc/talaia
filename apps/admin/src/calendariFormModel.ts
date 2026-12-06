import type {
  EsdevenimentAdmin,
  EsdevenimentAdminCanvis,
  EsdevenimentAdminNou,
  TextosOcurrencia,
} from '@talaia/shared';
import {
  formulariAInstant,
  horaCatalanaAUTC,
  instantAFormulari,
  type CampTemporal,
  type ConvencioDia,
  type DataFormulari,
} from './calendariDates';

export type FormValues = {
  codi: string;
  fenomenCodi: string;
  provenance: 'font' | 'metode';
  fontCodi: string;
  metodeCalcul: string;
  referenciaFont: string;
  inici: DataFormulari;
  fi: DataFormulari;
  maxim: DataFormulari | null;
  rellevancia: 'principal' | 'secundari';
  dificultatObservacio: 'baixa' | 'mitjana' | 'alta';
  zhrValor: string;
  zhrQualificador: 'estimat' | 'aproximat' | 'minim' | 'variable';
  radiantAR: string;
  radiantDec: string;
  textos: TextosOcurrencia;
  publicat: boolean;
};
const emptyTime = (): DataFormulari => ({ data: '', hora: '', precisio: 'dia' });
const emptyText = () => ({ notaVisibilitat: '', consellObservacio: '' });
export function emptyForm(): FormValues {
  return {
    codi: '',
    fenomenCodi: '',
    provenance: 'font',
    fontCodi: '',
    metodeCalcul: '',
    referenciaFont: '',
    inici: emptyTime(),
    fi: emptyTime(),
    maxim: null,
    rellevancia: 'secundari',
    dificultatObservacio: 'mitjana',
    zhrValor: '',
    zhrQualificador: 'estimat',
    radiantAR: '',
    radiantDec: '',
    textos: { ca: emptyText(), es: emptyText(), en: emptyText() },
    publicat: true,
  };
}
/** Les importacions usen dates UTC; les fases calculades, dia civil català. */
export function convencio(
  event: { fontCodi: string | null; metodeCalcul: string | null },
  tipus?: string,
): ConvencioDia {
  return !event.fontCodi &&
    event.metodeCalcul &&
    (tipus === 'fase_llunar' || tipus === 'superlluna')
    ? 'catala'
    : 'utc';
}
export function fromEvent(event: EsdevenimentAdmin, tipus?: string): FormValues {
  const zone = convencio(event, tipus);
  return {
    codi: event.codi,
    fenomenCodi: event.fenomenCodi,
    provenance: event.fontCodi ? 'font' : 'metode',
    fontCodi: event.fontCodi ?? '',
    metodeCalcul: event.metodeCalcul ?? '',
    referenciaFont: event.referenciaFont ?? '',
    inici: instantAFormulari(event.inici, event.precisio.inici, zone),
    fi: instantAFormulari(event.fi, event.precisio.fi, zone),
    maxim:
      event.maxim && event.precisio.maxim
        ? instantAFormulari(event.maxim, event.precisio.maxim, zone)
        : null,
    rellevancia: event.rellevancia,
    dificultatObservacio: event.dificultatObservacio,
    zhrValor: event.zhr ? String(event.zhr.valor) : '',
    zhrQualificador: event.zhr?.qualificador ?? 'estimat',
    radiantAR: event.radiantMaxim ? String(event.radiantMaxim.ascensioRectaGraus) : '',
    radiantDec: event.radiantMaxim ? String(event.radiantMaxim.declinacioGraus) : '',
    textos: structuredClone(event.textos),
    publicat: event.publicat,
  };
}

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, i) => same(value, b[i]))
    );
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && same(left[key], right[key]))
  );
}
export function payload(
  values: FormValues,
  initial: FormValues | null,
  original: EsdevenimentAdmin | null,
  tipus?: string,
  tipusOriginal = tipus,
): EsdevenimentAdminNou | EsdevenimentAdminCanvis {
  if (
    !values.fenomenCodi ||
    !(values.provenance === 'font' ? values.fontCodi : values.metodeCalcul)
  )
    throw new Error('Selecciona el fenomen i la font o el mètode.');
  if (
    !original &&
    (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values.codi) ||
      values.codi.length > 100 ||
      values.codi === 'opcions')
  )
    throw new Error('El codi ha de contenir lletres minúscules, números i guions.');
  const zone = convencio(
    {
      fontCodi: values.provenance === 'font' ? values.fontCodi : null,
      metodeCalcul: values.provenance === 'metode' ? values.metodeCalcul : null,
    },
    tipus,
  );
  const zoneOriginal = original ? convencio(original, tipusOriginal) : zone;
  const timestamp = (key: CampTemporal): string | null => {
    const value = values[key];
    if (!value) return null;
    if (
      original &&
      initial &&
      same(value, initial[key]) &&
      (value.precisio !== 'dia' || zone === zoneOriginal)
    )
      return original[key];
    const before = initial?.[key];
    const instant = original?.[key];
    if (
      instant &&
      before &&
      value.data !== before.data &&
      value.precisio === before.precisio &&
      value.hora === before.hora &&
      (value.precisio === 'hora' || value.precisio === 'minut')
    ) {
      const originalTime = instantAFormulari(instant, 'segon', zoneOriginal).hora;
      return horaCatalanaAUTC(value.data, originalTime);
    }
    return formulariAInstant(value, key, zone);
  };
  const inici = timestamp('inici')!;
  const fi = timestamp('fi')!;
  const maxim = timestamp('maxim');
  if (
    Date.parse(inici) >= Date.parse(fi) ||
    (maxim !== null &&
      (Date.parse(maxim) < Date.parse(inici) || Date.parse(maxim) > Date.parse(fi)))
  )
    throw new Error(
      'Revisa les dates: l’inici ha de ser anterior al final i el màxim ha de quedar dins l’interval.',
    );
  const textosChanged = !initial || !same(values.textos, initial.textos);
  if (textosChanged) {
    const required = original
      ? ([
          'ca',
          ...(original.textos.es ? ['es'] : []),
          ...(original.textos.en ? ['en'] : []),
        ] as const)
      : (['ca', 'es', 'en'] as const);
    for (const lang of required) {
      const item = values.textos[lang as keyof TextosOcurrencia];
      if (!item?.notaVisibilitat.trim() || !item.consellObservacio.trim())
        throw new Error('Completa els textos obligatoris en cada idioma.');
    }
    for (const item of Object.values(values.textos))
      if (
        !item.notaVisibilitat.trim() ||
        !item.consellObservacio.trim() ||
        item.notaVisibilitat.length > 4000 ||
        item.consellObservacio.length > 4000
      )
        throw new Error(
          'Completa els dos textos de cada idioma i respecta el límit de 4.000 caràcters.',
        );
  }
  const numeric = (s: string) => {
    const n = Number(s);
    if (!Number.isFinite(n)) throw new Error('Revisa els valors numèrics.');
    return n;
  };
  const zhr = values.zhrValor.trim()
    ? { valor: numeric(values.zhrValor), qualificador: values.zhrQualificador }
    : null;
  if (zhr && zhr.valor < 0) throw new Error('La ZHR no pot ser negativa.');
  if (Boolean(values.radiantAR.trim()) !== Boolean(values.radiantDec.trim()))
    throw new Error('Completa les dues coordenades del radiant.');
  const radiantMaxim = values.radiantAR.trim()
    ? { ascensioRectaGraus: numeric(values.radiantAR), declinacioGraus: numeric(values.radiantDec) }
    : null;
  if (
    radiantMaxim &&
    (radiantMaxim.ascensioRectaGraus < 0 ||
      radiantMaxim.ascensioRectaGraus >= 360 ||
      radiantMaxim.declinacioGraus < -90 ||
      radiantMaxim.declinacioGraus > 90)
  )
    throw new Error('Revisa els límits de les coordenades del radiant.');
  if (tipus !== 'pluja_estels' && (zhr || radiantMaxim))
    throw new Error('La ZHR i el radiant només corresponen a pluges d’estels.');
  const data = {
    fenomenCodi: values.fenomenCodi,
    fontCodi: values.provenance === 'font' ? values.fontCodi : null,
    metodeCalcul: values.provenance === 'metode' ? values.metodeCalcul : null,
    referenciaFont: values.referenciaFont.trim() || null,
    inici,
    fi,
    maxim,
    precisio: {
      inici: values.inici.precisio,
      fi: values.fi.precisio,
      maxim: values.maxim?.precisio ?? null,
    },
    rellevancia: values.rellevancia,
    dificultatObservacio: values.dificultatObservacio,
    zhr,
    radiantMaxim,
    textos: values.textos,
    publicat: values.publicat,
  };
  if (!original)
    return { codi: values.codi, ...data, textos: values.textos as Required<TextosOcurrencia> };
  const changes: EsdevenimentAdminCanvis = {};
  for (const key of Object.keys(data) as (keyof EsdevenimentAdminCanvis)[]) {
    if (!same(data[key], original[key])) Object.assign(changes, { [key]: data[key] });
  }
  return changes;
}
