-- Valoració del lloc (HU53, TG-328). `valoracio` és la de la nit i és privada; `valoracio_lloc` és
-- la del punt (accés, aparcament, foscor de l'entorn), opcional, i la fitxa del punt n'ensenya la
-- mitjana i el nombre, sense dir de qui són. Els registres que ja hi ha es queden a `null`.

alter table public.registres_observacio
  add column valoracio_lloc smallint
    constraint registres_observacio_valoracio_lloc_check check (valoracio_lloc between 1 and 5),
  -- Només d'un punt del catàleg: un mirador personal no té fitxa pública on ensenyar la mitjana.
  add constraint registres_observacio_valoracio_lloc_punt_check
    check (valoracio_lloc is null or punt_id is not null);
