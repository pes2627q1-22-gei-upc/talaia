import { opcionsCron } from '../cron';

import type { ResumAjustHumitat } from './ajust';
import {
  actualitzaEstacionsXema,
  diesPendentsXema,
  ingestaLecturesXema,
  type XemaRepository,
} from './ingesta';
import type { XemaClient } from './xema';

/**
 * Lectures d'ahir cada dia a les 06:15 UTC: la XEMA ja té el dia anterior sencer i, en UTC, el
 * canvi d'hora no fa saltar cap dia (ADR-0025).
 */
export const PLANIFICACIO_LECTURES = '15 6 * * *';
/** Estacions el dia 1 de cada mes, abans de les lectures perquè ja facin servir les noves. */
export const PLANIFICACIO_ESTACIONS = '0 6 1 * *';

/** La part de node-cron que es fa servir: injectable als tests. */
export type Programa = (
  expressio: string,
  tasca: () => void,
  opcions: ReturnType<typeof opcionsCron>,
) => { stop(): unknown };

export type PlanificacioXemaDeps = {
  /** `undefined` si no hi ha `METEOCAT_API_KEY`: llavors no es planifica res. */
  xema?: {
    client: XemaClient;
    repository: XemaRepository;
    /** Si `estacions_xema` té alguna fila. Si és buida, s'actualitzen les estacions en arrencar. */
    hiHaEstacions(): Promise<boolean>;
    /**
     * Calcula el biaix de la humitat de cada estació (TG-184, ADR-0038), després de les lectures.
     * Un cop al dia: si ja s'ha calculat avui o encara no hi ha les lectures d'ahir, no fa res.
     */
    ajustaHumitat?(ara: Date): Promise<ResumAjustHumitat>;
  };
  programa: Programa;
  /** Rellotge injectable als tests. */
  ara?: () => Date;
};

export type PlanificacioXema = {
  /** Atura els crons i espera la tasca en curs; no en comença cap més. */
  atura(): Promise<void>;
};

/**
 * Planifica la ingesta de la XEMA (TG-115) al procés del worker. Les dues tasques comparteixen un
 * executor: mai no van a la vegada, i un error queda al log sense aturar el procés.
 */
export function planificaXema({
  xema,
  programa,
  ara = () => new Date(),
}: PlanificacioXemaDeps): PlanificacioXema {
  if (!xema) {
    console.warn("[worker] sense METEOCAT_API_KEY: no s'ingesten les observacions de la XEMA");
    return { atura: () => Promise.resolve() };
  }
  const { client, repository, hiHaEstacions, ajustaHumitat } = xema;
  const aturada = new AbortController();
  let enCurs: Promise<void> | undefined;

  const executa = (motiu: string, feina: () => Promise<void>) => {
    if (aturada.signal.aborted) return Promise.resolve();
    if (enCurs) {
      console.warn(`[worker] xema ${motiu}: la tasca anterior encara no ha acabat, se salta`);
      return enCurs;
    }
    enCurs = feina()
      .catch((error: unknown) => {
        console.error(`[worker] xema ${motiu}: ha fallat`, error);
      })
      .finally(() => {
        enCurs = undefined;
      });
    return enCurs;
  };

  const estacions = async () => {
    const { estacions, puntsAmbEstacio } = await actualitzaEstacionsXema({ client, repository });
    console.log(`[worker] xema: ${estacions} estacions, ${puntsAmbEstacio} punts amb estació`);
  };
  /** Els dies que falten fins ahir (com a molt 4), del més antic al més recent, i després el biaix. */
  const lectures = async () => {
    const dies = diesPendentsXema(await repository.ultimaLectura(), ara());
    for (const dia of dies) {
      if (aturada.signal.aborted) return;
      const resum = await ingestaLecturesXema(
        { client, repository, senyal: aturada.signal, ara },
        dia,
      );
      console.log(
        `[worker] xema: ${resum.lectures} lectures del ${resum.dia} (${resum.estacions} estacions, ${resum.descartades} descartades)`,
      );
      for (const error of resum.errors) console.error(`[worker] xema ${resum.dia}: ${error}`);
    }
    if (ajustaHumitat && !aturada.signal.aborted) {
      const resum = await ajustaHumitat(ara());
      if (resum.calculat) {
        console.log(
          `[worker] xema: biaix de la humitat de ${resum.amb} de ${resum.estacions} estacions`,
        );
      }
    }
  };

  const tasques = [
    programa(
      PLANIFICACIO_ESTACIONS,
      () => void executa('estacions', estacions),
      opcionsCron('xema-estacions'),
    ),
    programa(
      PLANIFICACIO_LECTURES,
      () => void executa('lectures', lectures),
      opcionsCron('xema-lectures'),
    ),
  ];
  // En arrencar: les estacions si no n'hi ha cap, i els dies que s'hagin perdut mentre el worker
  // estava aturat (un deploy a l'hora de la tasca, per exemple).
  void executa('arrencada', async () => {
    if (!(await hiHaEstacions())) await estacions();
    await lectures();
  });
  console.log(
    `[worker] xema: lectures a «${PLANIFICACIO_LECTURES}» i estacions a «${PLANIFICACIO_ESTACIONS}» (UTC)`,
  );

  return {
    async atura() {
      for (const tasca of tasques) await tasca.stop();
      aturada.abort();
      await enCurs;
    },
  };
}
