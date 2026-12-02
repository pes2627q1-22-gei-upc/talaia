import type { EsdevenimentsAdminRepository } from './esdevenimentsAdminRepository';
import { ApiError } from '../middleware/errors';
import { ZodError } from 'zod';

export function createEsdevenimentsAdminService(repo: EsdevenimentsAdminRepository) {
  async function database<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ApiError || err instanceof ZodError) throw err;
      console.error('[admin/esdeveniments] error de base de dades', err);
      throw new ApiError(503, 'database_unavailable', 'No es pot accedir al calendari');
    }
  }
  const notFound = () => new ApiError(404, 'event_not_found', 'No existeix aquest esdeveniment');
  return {
    list: () => database(() => repo.list()),
    options: () => database(() => repo.options()),
    async get(codi: string) {
      return (await database(() => repo.find(codi))) ?? Promise.reject(notFound());
    },
    async create(nou: Parameters<EsdevenimentsAdminRepository['create']>[0]) {
      const result = await database(() => repo.create(nou));
      if (!result) throw new ApiError(409, 'event_already_exists', 'Ja existeix aquest codi');
      return result;
    },
    async update(codi: string, canvis: Parameters<EsdevenimentsAdminRepository['update']>[1]) {
      return (await database(() => repo.update(codi, canvis))) ?? Promise.reject(notFound());
    },
  };
}
export type EsdevenimentsAdminService = ReturnType<typeof createEsdevenimentsAdminService>;
