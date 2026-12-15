import { createTrofeusService } from '../trofeusService';

it('avalua tots els llindars assolits, incloent-hi diverses famílies', async () => {
  const repository = {
    progres: jest.fn().mockResolvedValue([
      { familiaCodi: 'observador', progres: 5 },
      { familiaCodi: 'explorador', progres: 1 },
    ]),
    nivells: jest.fn().mockResolvedValue([
      { familiaCodi: 'observador', nivell: 1, objectiu: 1 },
      { familiaCodi: 'observador', nivell: 2, objectiu: 5 },
      { familiaCodi: 'observador', nivell: 3, objectiu: 10 },
      { familiaCodi: 'explorador', nivell: 1, objectiu: 1 },
      { familiaCodi: 'colleccionador', nivell: 1, objectiu: 6 },
    ]),
    atorga: jest.fn().mockResolvedValue([{ familiaCodi: 'observador', nivell: 2 }]),
  };
  const nous = await createTrofeusService(repository).avalua('perfil');
  expect(repository.atorga).toHaveBeenCalledWith('perfil', [
    { familiaCodi: 'observador', nivell: 1 },
    { familiaCodi: 'observador', nivell: 2 },
    { familiaCodi: 'explorador', nivell: 1 },
  ]);
  // El repositori només retorna les files noves, no les que ja s'havien assolit.
  expect(nous).toEqual([{ familiaCodi: 'observador', nivell: 2 }]);
});

it('propaga un error de persistència perquè la transacció pugui desfer-se', async () => {
  const error = new Error('base de dades');
  const repository = {
    progres: jest.fn().mockResolvedValue([{ familiaCodi: 'observador', progres: 1 }]),
    nivells: jest.fn().mockResolvedValue([{ familiaCodi: 'observador', nivell: 1, objectiu: 1 }]),
    atorga: jest.fn().mockRejectedValue(error),
  };
  await expect(createTrofeusService(repository).avalua('perfil')).rejects.toBe(error);
});
