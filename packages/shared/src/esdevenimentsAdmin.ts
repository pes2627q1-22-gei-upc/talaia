import type { PrecisioTemporal, TipusFenomen } from './esdeveniments';

export type TextOcurrencia = { notaVisibilitat: string; consellObservacio: string };
export type TextosOcurrencia = { ca: TextOcurrencia; es?: TextOcurrencia; en?: TextOcurrencia };
export type PrecisioOcurrencia = {
  inici: PrecisioTemporal;
  fi: PrecisioTemporal;
  maxim: PrecisioTemporal | null;
};
export type EsdevenimentAdminDades = {
  fenomenCodi: string;
  fontCodi: string | null;
  metodeCalcul: string | null;
  referenciaFont: string | null;
  inici: string;
  fi: string;
  maxim: string | null;
  precisio: PrecisioOcurrencia;
  rellevancia: 'principal' | 'secundari';
  dificultatObservacio: 'baixa' | 'mitjana' | 'alta';
  zhr: { valor: number; qualificador: 'estimat' | 'aproximat' | 'minim' | 'variable' } | null;
  radiantMaxim: { ascensioRectaGraus: number; declinacioGraus: number } | null;
  textos: TextosOcurrencia;
  publicat: boolean;
};
export type EsdevenimentAdminNou = EsdevenimentAdminDades & {
  codi: string;
  textos: Required<TextosOcurrencia>;
};
export type EsdevenimentAdminCanvis = Partial<EsdevenimentAdminDades>;
export type EsdevenimentAdmin = EsdevenimentAdminDades & {
  codi: string;
  detallCalcul: unknown;
  dataActualitzacio: string;
};
export type FenomenOpcioAdmin = { codi: string; tipus: TipusFenomen; nom: string };
export type FontOpcioAdmin = {
  codi: string;
  organitzacio: 'IMO' | 'NASA';
  titol: string;
  url: string;
  anyPublicacio: number | null;
};
export type OpcionsCalendariAdmin = {
  fenomens: FenomenOpcioAdmin[];
  fonts: FontOpcioAdmin[];
  metodesCalcul: string[];
};
