-- Miradors personals (HU51, TG-309): una ubicació qualsevol de Catalunya que l'usuari desa amb un
-- nom des del full de «Calcula l'índex aquí». És privat: només el llegeix i l'escriu l'API, sempre
-- amb el perfil de l'usuari del JWT, i no passa per moderació ni surt a ningú més (proposar un punt
-- a la comunitat és la HU28, `punts_observacio`).

create table public.miradors_personals (
  id uuid primary key default gen_random_uuid(),
  -- Esborrar el compte (TG-167, `DELETE /perfil`) esborra els seus miradors.
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  -- Sense espais als extrems (l'API els treu) i d'1 a 60 caràcters: el mateix límit que
  -- `MAX_NOM_MIRADOR` de @talaia/shared. `nom` és `not null`, i per això el `check` mai no és null.
  nom text not null
    constraint miradors_personals_nom_check
    check (nom = btrim(nom) and char_length(nom) between 1 and 60),
  -- Com `punts_observacio.ubicacio`. Dins de Catalunya ho comprova l'API (contorn de l'ICGC, 422).
  ubicacio extensions.geography(Point, 4326) not null,
  data_creacio timestamptz not null default now(),
  data_actualitzacio timestamptz not null default now()
);

-- Un usuari no pot tenir dos miradors amb el mateix nom (sense mirar majúscules): a la llista de
-- «Els meus miradors» no es distingirien. És la protecció a la base de dades contra un doble toc a
-- «Desa» o un nom repetit en reanomenar: si l'índex salta, l'API respon 409
-- `viewpoint_name_taken`. (Un altre mirador a 10 m o menys és 409 `viewpoint_already_exists`, i
-- ho comprova l'API dins de la transacció.) També cobreix les consultes per perfil.
create unique index miradors_personals_perfil_nom_key
  on public.miradors_personals (perfil_id, lower(nom));

create trigger miradors_personals_set_data_actualitzacio
  before update on public.miradors_personals
  for each row execute function public.set_data_actualitzacio();

-- RLS activat i sense polítiques: PostgREST no hi pot llegir ni escriure (ADR-0013). Els permisos
-- d'anon i authenticated ja els treu 20261022150000_revoca_data_api.
alter table public.miradors_personals enable row level security;
