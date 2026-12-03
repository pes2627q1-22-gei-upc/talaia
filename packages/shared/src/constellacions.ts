export type ConstellacioResum = { codi: string; nom: string };

export type FontConstellacio = {
  titol: string;
  autoria: string;
  url: string;
  llicencia: string;
  urlLlicencia: string;
  canvis: string;
};

export type ConstellacioFitxa = ConstellacioResum & {
  descripcio: string | null;
  font: FontConstellacio | null;
};
