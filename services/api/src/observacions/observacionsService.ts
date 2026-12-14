import { randomUUID } from 'node:crypto';

import type {
  FotoNova,
  PujadaFoto,
  RegistreObservacio,
  RegistreObservacioCanvis,
  RegistreObservacioCreat,
  RegistreObservacioNou,
  ResumRegistreObservacio,
  TipusFoto,
} from '@talaia/shared';

import { defaultNight } from '../index/night';
import { ApiError } from '../middleware/errors';
import { puntLocalitzat } from '../punts/localitzacio';
import {
  MAX_REGISTRES,
  type FotoDesada,
  type ObservacionsRepository,
  type RegistreDesat,
} from './observacionsRepository';
import { UPLOAD_URL_MS, type StorageGateway } from './storageGateway';

/**
 * El temps que l'esborrat d'una observació espera Storage, ja fet el commit (TG-205). Passat aquest
 * temps, respon igualment i els camins van al log.
 */
export const STORAGE_REMOVE_TIMEOUT_MS = 5_000;

/** `promise` o, si triga més de `ms`, un error. No l'atura: només se'n deixa d'esperar el resultat. */
async function ambTempsLimit<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Storage no ha respost en ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([promise, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** Una observació pot ser com a molt d'1 h en el futur (un rellotge desajustat, una zona horària). */
export const MARGE_FUTUR_MS = 60 * 60 * 1000;

/** L'extensió de cada tipus que accepta el bucket (`TIPUS_FOTO`). */
export const EXTENSIO: Record<TipusFoto, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

/** El camí d'una foto dins del bucket: `<perfil>/<registre>/<foto>.<ext>` (ADR-0039). */
export function fotoPath(perfilId: string, registreId: string, fotoId: string, tipus: TipusFoto) {
  return `${perfilId}/${registreId}/${fotoId}.${EXTENSIO[tipus]}`;
}

/**
 * Els registres d'observació del perfil `perfilId` (HU21, TG-200). El perfil surt sempre del JWT:
 * la ruta el pren de `requireUser`, mai de la petició. Els errors inesperats de la base de dades es
 * propaguen (500). Si Storage falla, `create` i `addFoto` responen 503 `storage_unavailable`; les
 * lectures (`list` i `get`) retornen igualment el text, amb les URL de les fotos a `null`.
 */
export type ObservacionsService = {
  /**
   * 400 `validation_error` si `dataHora` és a més d'1 h en el futur; 422 `punt_not_found`,
   * `viewpoint_not_found` o `event_not_found`; 409 `observation_limit_reached` o
   * `observation_already_exists`.
   */
  create(
    perfilId: string,
    registre: RegistreObservacioNou,
    acceptLanguage?: string,
  ): Promise<RegistreObservacioCreat>;
  /**
   * HU23: modifica un registre propi i el retorna com `get`. 400 `validation_error` si la
   * `dataHora` nova és a més d'1 h en el futur; 404 `observation_not_found`; 422 `event_not_found`
   * o `event_outside_observation_window`; 409 `observation_already_exists`. No toca els trofeus.
   */
  update(
    perfilId: string,
    id: string,
    canvis: RegistreObservacioCanvis,
    acceptLanguage?: string,
  ): Promise<RegistreObservacio>;
  /**
   * Treu una foto i n'allibera la posició: primer el fitxer i després el commit. 404
   * `observation_not_found` o `photo_not_found`; 503 `storage_unavailable` amb la foto sencera. Si
   * la base de dades falla després de Storage, la foto queda sense fitxer fins a un nou intent.
   */
  removeFoto(perfilId: string, registreId: string, fotoId: string): Promise<void>;
  /**
   * HU24: esborra un registre propi i les seves fotos. Primer la fila, amb el commit (si la base de
   * dades falla, no s'esborra res, ni a Storage); després, ja sense bloquejos, els fitxers, amb un
   * temps límit de `STORAGE_REMOVE_TIMEOUT_MS`. Si Storage falla o no respon a temps, els camins
   * que poden haver quedat orfes van al log i l'esborrat es dona per bo igualment. 404
   * `observation_not_found`. Els trofeus i les insígnies ja guanyats no canvien.
   */
  remove(perfilId: string, id: string): Promise<void>;
  /**
   * Confirma que el fitxer d'una pujada ja és a Storage (TG-205). Si l'observació o la foto ja no
   * hi són (s'han esborrat mentre es pujava), n'esborra el fitxer perquè no quedi orfe, sense que
   * un error de Storage ho aturi, i respon 404 `observation_not_found` o `photo_not_found`.
   */
  confirmFoto(perfilId: string, registreId: string, fotoId: string): Promise<void>;
  /** 404 `observation_not_found`; 409 `photo_limit_reached`. */
  addFoto(perfilId: string, registreId: string, foto: FotoNova): Promise<PujadaFoto>;
  list(perfilId: string, acceptLanguage?: string): Promise<ResumRegistreObservacio[]>;
  /** 404 `observation_not_found` si no existeix o és d'un altre usuari. */
  get(perfilId: string, id: string, acceptLanguage?: string): Promise<RegistreObservacio>;
};

export type ObservacionsServiceOptions = {
  now?: () => Date;
  /** Per fixar els identificadors als tests. */
  newId?: () => string;
};

const notFound = () =>
  new ApiError(404, 'observation_not_found', 'No tens cap observació amb aquest id');

const photoNotFound = () =>
  new ApiError(404, 'photo_not_found', 'Aquesta observació no té cap foto amb aquest id');

function createError(
  reason:
    | 'punt_not_found'
    | 'viewpoint_not_found'
    | 'event_not_found'
    | 'event_outside_observation_window'
    | 'limit'
    | 'duplicate',
  registre: Pick<RegistreObservacioNou, 'puntId' | 'miradorId' | 'esdevenimentId'>,
): ApiError {
  switch (reason) {
    case 'punt_not_found':
      return new ApiError(
        422,
        'punt_not_found',
        `No hi ha cap punt publicat amb id ${registre.puntId}`,
      );
    case 'viewpoint_not_found':
      return new ApiError(
        422,
        'viewpoint_not_found',
        `No tens cap mirador amb id ${registre.miradorId}`,
      );
    case 'event_not_found':
      return new ApiError(
        422,
        'event_not_found',
        `No hi ha cap esdeveniment amb id ${registre.esdevenimentId}`,
      );
    case 'event_outside_observation_window':
      return new ApiError(
        422,
        'event_outside_observation_window',
        'La data de l’observació no correspon al període de l’esdeveniment',
      );
    case 'limit':
      return new ApiError(
        409,
        'observation_limit_reached',
        `Com a molt pots tenir ${MAX_REGISTRES} observacions`,
      );
    case 'duplicate':
      return new ApiError(
        409,
        'observation_already_exists',
        'Ja tens una observació en aquest lloc a aquesta hora',
      );
  }
}

export function createObservacionsService(
  repository: ObservacionsRepository,
  storage: StorageGateway,
  { now = () => new Date(), newId = randomUUID }: ObservacionsServiceOptions = {},
): ObservacionsService {
  /** Abans d'aquest instant, una foto sense fitxer ja no es pot pujar: la URL ha caducat. */
  const pendentsAbansDe = () => new Date(+now() - UPLOAD_URL_MS);

  /** Les URL signades dels camins o, si Storage falla, cap: les lectures no en depenen. */
  const urlsOBuides = async (paths: string[]) => {
    try {
      return await storage.signedUrls(paths);
    } catch (error) {
      console.error("[observacions] no s'han pogut signar les fotos; es retornen sense URL", error);
      return new Map<string, string | null>();
    }
  };

  const fotosAmbUrl = async (fotos: FotoDesada[]) => {
    const urls = await urlsOBuides(fotos.filter((f) => f.pujada).map((f) => f.path));
    return fotos.map((f) => ({
      id: f.id,
      ordre: f.ordre,
      url: (f.pujada && urls.get(f.path)) || null,
      dataCreacio: f.dataCreacio,
    }));
  };

  const localitzat = (
    { punt, ...registre }: RegistreDesat,
    acceptLanguage: string | undefined,
  ) => ({ ...registre, punt: punt && puntLocalitzat(punt, acceptLanguage) });

  return {
    async create(perfilId, registre, acceptLanguage) {
      const dataHora = new Date(registre.dataHora);
      if (+dataHora > +now() + MARGE_FUTUR_MS) {
        throw new ApiError(400, 'validation_error', 'dataHora no pot ser més d’1 h en el futur');
      }
      const id = newId();
      const fotos = (registre.fotos ?? []).map((foto, ordre) => {
        const fotoId = newId();
        return { id: fotoId, ordre, path: fotoPath(perfilId, id, fotoId, foto.tipus) };
      });

      // Primer les pujades: si Storage falla (503), no queda cap registre desat que un reintent
      // trobaria duplicat. Signar un camí no crea cap objecte.
      const tokens = await storage.signedUploadUrls(fotos.map((f) => f.path));
      const result = await repository.create(perfilId, {
        id,
        puntId: registre.puntId ?? null,
        miradorId: registre.miradorId ?? null,
        esdevenimentId: registre.esdevenimentId ?? null,
        dataHora,
        // La nit de l'hora d'observació, la mateixa que fan servir el desglossament i les alertes.
        nit: defaultNight(dataHora),
        valoracio: registre.valoracio,
        valoracioLloc: registre.valoracioLloc ?? null,
        notes: registre.notes ?? null,
        fotos,
      });
      if (!result.ok) throw createError(result.reason, registre);

      return {
        ...localitzat(result.registre, acceptLanguage),
        trofeusNous: result.trofeusNous,
        insigniesNoves: result.insigniesNoves,
        // Acabades de crear: cap no té fitxer encara.
        fotos: result.registre.fotos.map((f) => ({
          id: f.id,
          ordre: f.ordre,
          url: null,
          dataCreacio: f.dataCreacio,
        })),
        pujades: fotos.map((f, i) => ({
          fotoId: f.id,
          ordre: f.ordre,
          path: f.path,
          token: tokens[i]!.token,
        })),
      };
    },

    async update(perfilId, id, canvis, acceptLanguage) {
      const dataHora = canvis.dataHora === undefined ? undefined : new Date(canvis.dataHora);
      if (dataHora && +dataHora > +now() + MARGE_FUTUR_MS) {
        throw new ApiError(400, 'validation_error', 'dataHora no pot ser més d’1 h en el futur');
      }
      const result = await repository.update(
        perfilId,
        id,
        {
          ...(dataHora ? { dataHora, nit: defaultNight(dataHora) } : {}),
          ...(canvis.valoracio !== undefined ? { valoracio: canvis.valoracio } : {}),
          ...(canvis.notes !== undefined ? { notes: canvis.notes } : {}),
          ...(canvis.esdevenimentId !== undefined ? { esdevenimentId: canvis.esdevenimentId } : {}),
        },
        pendentsAbansDe(),
      );
      if (!result.ok) {
        if (result.reason === 'not_found') throw notFound();
        // El fenomen comprovat, que pot ser el desat si el PATCH només mou la data.
        throw createError(result.reason, 'esdevenimentId' in result ? result : {});
      }
      const { registre } = result;
      return { ...localitzat(registre, acceptLanguage), fotos: await fotosAmbUrl(registre.fotos) };
    },

    async removeFoto(perfilId, registreId, fotoId) {
      const result = await repository.removeFoto(perfilId, registreId, fotoId, (path) =>
        storage.remove([path]),
      );
      if (!result.ok) {
        if (result.reason === 'not_found') throw notFound();
        throw photoNotFound();
      }
    },

    async confirmFoto(perfilId, registreId, fotoId) {
      const estat = await repository.findFoto(perfilId, registreId, fotoId);
      if (estat === 'ok') return;
      // Sense la fila no sabem l'extensió: tots els camins possibles, sempre dins del prefix del
      // perfil del JWT. Un camí que no hi és no és cap error a Storage.
      const paths = Object.values(EXTENSIO).map(
        (ext) => `${perfilId}/${registreId}/${fotoId}.${ext}`,
      );
      try {
        await storage.remove(paths);
      } catch (error) {
        console.error("[observacions] no s'ha pogut esborrar una pujada sense observació", error);
      }
      throw estat === 'not_found' ? notFound() : photoNotFound();
    },

    async remove(perfilId, id) {
      // La fila ja és fora i el commit, fet: Storage va després, fora de la transacció.
      const result = await repository.remove(perfilId, id);
      if (!result.ok) throw notFound();
      if (result.paths.length === 0) return;
      try {
        await ambTempsLimit(storage.remove(result.paths), STORAGE_REMOVE_TIMEOUT_MS);
      } catch (error) {
        // L'observació ja no hi és: un 503 faria creure que no s'ha esborrat, i un nou intent seria
        // un 404. Els fitxers que hi puguin quedar s'han d'esborrar a mà amb aquests camins.
        console.error(
          `[observacions] fitxers orfes de l'observació esborrada ${id}: ${result.paths.join(', ')}`,
          error,
        );
      }
    },

    async addFoto(perfilId, registreId, foto) {
      // Abans de signar: un registre que no existeix o no és seu és un 404 sense tocar Storage.
      if (!(await repository.exists(perfilId, registreId))) throw notFound();
      const fotoId = newId();
      const path = fotoPath(perfilId, registreId, fotoId, foto.tipus);
      // Primer la pujada, com a `create`: si Storage falla, cap posició no queda ocupada.
      const [pujada] = await storage.signedUploadUrls([path]);
      const result = await repository.addFoto(
        perfilId,
        registreId,
        { id: fotoId, path },
        pendentsAbansDe(),
      );
      if (!result.ok) {
        // Esborrat entre la comprovació i el desat (o d'un altre perfil): també 404.
        if (result.reason === 'not_found') throw notFound();
        throw new ApiError(409, 'photo_limit_reached', 'Aquesta observació ja té 5 fotos');
      }
      return { fotoId, ordre: result.foto.ordre, path, token: pujada!.token };
    },

    async list(perfilId, acceptLanguage) {
      const registres = await repository.list(perfilId);
      // La miniatura és la primera foto pujada (per `ordre`).
      const miniatures = registres.map((r) => r.fotos.find((f) => f.pujada)?.path);
      const urls = await urlsOBuides(miniatures.filter((p): p is string => !!p));
      return registres.map((registre, i) => {
        const { fotos, ...resta } = localitzat(registre, acceptLanguage);
        const miniatura = miniatures[i];
        return {
          ...resta,
          miniatura: (miniatura && urls.get(miniatura)) || null,
          nombreFotos: fotos.filter((f) => f.pujada).length,
        };
      });
    },

    async get(perfilId, id, acceptLanguage) {
      const registre = await repository.findById(perfilId, id, pendentsAbansDe());
      if (!registre) throw notFound();
      return { ...localitzat(registre, acceptLanguage), fotos: await fotosAmbUrl(registre.fotos) };
    },
  };
}
