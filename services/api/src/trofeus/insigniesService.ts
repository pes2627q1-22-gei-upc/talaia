import type { InsigniaNova } from '@talaia/shared';
import { avaluaInsignies, type ObservacioInsignia } from './insigniesRegles';

type InsigniesRepository = {
  observacions(perfilId: string): Promise<ObservacioInsignia[]>;
  atorga(perfilId: string, insignies: InsigniaNova[]): Promise<InsigniaNova[]>;
};

export function createInsigniesService(repository: InsigniesRepository) {
  return {
    async avalua(perfilId: string): Promise<InsigniaNova[]> {
      return repository.atorga(perfilId, avaluaInsignies(await repository.observacions(perfilId)));
    },
  };
}
