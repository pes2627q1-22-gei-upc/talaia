import type {
  DecisioModeracioFoto,
  DecisioModeracioPunt,
  FotoModerada,
  FotoPendent,
  PuntAdmin,
  PuntPendent,
} from '@talaia/shared';

import { ApiError } from '../middleware/errors';
import type { StorageGateway } from '../observacions/storageGateway';
import type { PuntsService } from '../punts/puntsService';
import type { ModeracioRepository } from './moderacioRepository';

/** Moderació del contingut aportat pels usuaris des de la web d'administració (HU40, TG-220). */
export type ModeracioService = {
  /** La cua: els punts proposats pendents, del més antic al més nou. */
  listPuntsPendents(): Promise<PuntPendent[]>;
  /**
   * Aprova (`PUBLICAT`) o rebutja (`REBUTJAT`) un punt proposat. 404 `punt_not_found`; 409
   * `already_moderated` si el punt no és una proposta pendent (ja moderada, o `OFICIAL`).
   */
  moderaPunt(id: string, decisio: DecisioModeracioPunt): Promise<PuntAdmin>;
  /**
   * La cua de fotos: les pendents que ja s'han pujat, de la més antiga a la més nova, amb una URL
   * signada d'1 h. Si Storage no les pot signar, `url: null` i la foto continua a la cua.
   */
  listFotosPendents(): Promise<FotoPendent[]>;
  /**
   * Aprova (torna la foto) o rebutja (esborra la fila i el fitxer; torna `undefined`) una foto
   * pendent que ja s'ha pujat. 404 `photo_not_found` (també després d'un rebuig: la foto ja no
   * existeix); 409 `photo_not_uploaded` si encara no té el fitxer, o `already_moderated` si ja no és
   * `PENDENT`; 503 `storage_unavailable` si Storage falla abans d'esborrar el fitxer.
   */
  moderaFoto(id: string, decisio: DecisioModeracioFoto): Promise<FotoModerada | undefined>;
};

export type ModeracioServiceDeps = {
  /**
   * El document del mapa en memòria (ADR-0012): es descarta quan s'aprova un punt, perquè surti a
   * `/punts` a la petició següent.
   */
  mapa: Pick<PuntsService, 'invalidateMapDocument'>;
  /** El bucket privat `fotos-punts` (ADR-0039): signa les URL de la cua i esborra les rebutjades. */
  fotos: StorageGateway;
};

/**
 * Un error de la base de dades arriba al client com a 503, i el detall queda al log. Un `ApiError`
 * (el 503 `storage_unavailable` d'esborrar el fitxer dins de la transacció) arriba tal qual.
 */
async function fromDatabase<T>(context: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error(`[admin/moderacio] ${context}`, err);
    throw new ApiError(503, 'database_unavailable', 'Ara mateix no es pot accedir a la moderació');
  }
}

export function createModeracioService(
  repository: ModeracioRepository,
  { mapa, fotos }: ModeracioServiceDeps,
): ModeracioService {
  return {
    listPuntsPendents() {
      return fromDatabase("no s'ha pogut llegir la cua de punts", () =>
        repository.listPuntsPendents(),
      );
    },

    async moderaPunt(id, { estat }) {
      const punt = await fromDatabase(`no s'ha pogut moderar el punt ${id}`, () =>
        repository.moderaPunt(id, estat),
      );
      if (punt) {
        // Un punt rebutjat no ha sortit mai a l'app: no cal descartar res.
        if (estat === 'PUBLICAT') mapa.invalidateMapDocument();
        return punt;
      }
      // L'`update` no ha canviat res: o no existeix, o ja no és una proposta pendent.
      const actual = await fromDatabase(`no s'ha pogut llegir el punt ${id}`, () =>
        repository.estatPunt(id),
      );
      if (!actual) throw new ApiError(404, 'punt_not_found', `No hi ha cap punt amb id ${id}`);
      throw new ApiError(
        409,
        'already_moderated',
        actual.origen === 'OFICIAL'
          ? 'El punt és oficial: no és una proposta per moderar'
          : `El punt ja està moderat (${actual.estat})`,
      );
    },

    async listFotosPendents() {
      const files = await fromDatabase("no s'ha pogut llegir la cua de fotos", () =>
        repository.listFotosPendents(),
      );
      let urls = new Map<string, string | null>();
      try {
        urls = await fotos.signedUrls(files.map((f) => f.path));
      } catch {
        // El gateway ja ho deixa al log. Sense URL, el moderador veu la cua i pot tornar-ho a provar.
      }
      return files.map((f) => ({
        id: f.id,
        puntId: f.puntId,
        puntNom: f.puntNom,
        url: urls.get(f.path) ?? null,
        creador: { id: f.creadorId, nom: f.creadorNom },
        dataCreacio: new Date(f.dataCreacio).toISOString(),
      }));
    },

    async moderaFoto(id, { estat }) {
      if (estat === 'APROVADA') {
        // La galeria (TG-218) la llegeix de la base de dades a cada petició: no hi ha res a descartar.
        const foto = await fromDatabase(`no s'ha pogut aprovar la foto ${id}`, () =>
          repository.aprovaFoto(id),
        );
        if (foto) return foto;
      } else {
        // S'esborra en lloc de marcar-la `REBUTJADA`: no ocupa cap de les 5 posicions de l'usuari al
        // punt i no es guarda un fitxer que no es farà servir mai.
        const esborrada = await fromDatabase(`no s'ha pogut rebutjar la foto ${id}`, () =>
          repository.rebutjaFoto(id, (path) => fotos.remove([path])),
        );
        if (esborrada) return undefined;
      }
      // No s'ha moderat res: no existeix, encara no s'ha pujat o ja no és pendent.
      const actual = await fromDatabase(`no s'ha pogut llegir la foto ${id}`, () =>
        repository.estatFoto(id),
      );
      if (!actual) throw new ApiError(404, 'photo_not_found', `No hi ha cap foto amb id ${id}`);
      if (actual === 'PENDENT') {
        // L'`update` o el `delete` només no toquen una foto `PENDENT` si no té el fitxer al bucket.
        throw new ApiError(
          409,
          'photo_not_uploaded',
          "La foto encara no s'ha pujat: no es pot moderar",
        );
      }
      throw new ApiError(409, 'already_moderated', `La foto ja està moderada (${actual})`);
    },
  };
}
