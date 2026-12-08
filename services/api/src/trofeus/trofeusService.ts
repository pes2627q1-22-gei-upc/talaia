import type { NivellTrofeu, ProgresTrofeu, TrofeuNou } from './trofeusRepository';

type TrofeusRepository = {
  progres(perfilId: string): Promise<ProgresTrofeu[]>;
  nivells(): Promise<NivellTrofeu[]>;
  atorga(perfilId: string, nivells: TrofeuNou[]): Promise<TrofeuNou[]>;
};

/** S'executa dins la transacció de creació, després de desar l'observació. */
export function createTrofeusService(repository: TrofeusRepository) {
  return {
    async avalua(perfilId: string): Promise<TrofeuNou[]> {
      const progres = new Map(
        (await repository.progres(perfilId)).map((p) => [p.familiaCodi, p.progres]),
      );
      const nivells = await repository.nivells();
      const assolits = nivells
        .filter((n) => (progres.get(n.familiaCodi) ?? 0) >= n.objectiu)
        .map(({ familiaCodi, nivell }) => ({ familiaCodi, nivell }));
      return repository.atorga(perfilId, assolits);
    },
  };
}
