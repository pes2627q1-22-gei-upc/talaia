-- Registres d'observació en miradors personals (HU51, TG-321). Fins ara un registre
-- (`registres_observacio`, TG-200) només podia ser d'un punt publicat del catàleg. Ara també pot ser
-- d'un mirador personal (`miradors_personals`, TG-309) del mateix usuari: exactament un dels dos.

-- Esborrar un mirador amb observacions no les pot fer perdre (és l'historial de l'usuari, amb fotos
-- i trofeus). Com retirar un punt (`estat`), és una baixa lògica: l'API hi posa `data_esborrat` i el
-- mirador desapareix de «Els meus miradors», del mapa i dels límits, però les observacions el
-- continuen mostrant amb el nom. Un mirador sense observacions s'esborra de debò.
alter table public.miradors_personals add column data_esborrat timestamptz;

-- Un nom d'un mirador esborrat es pot tornar a fer servir.
drop index public.miradors_personals_perfil_nom_key;
create unique index miradors_personals_perfil_nom_key
  on public.miradors_personals (perfil_id, lower(nom))
  where data_esborrat is null;

-- Per a la clau forana composta de sota: el mirador d'un registre ha de ser del mateix perfil.
alter table public.miradors_personals
  add constraint miradors_personals_id_perfil_key unique (id, perfil_id);

alter table public.registres_observacio
  alter column punt_id drop not null,
  -- `no action` (per defecte), no `cascade`: un mirador amb observacions no es pot esborrar de debò
  -- (l'API el marca com a esborrat). Quan s'esborra el compte, perfils → registres i perfils →
  -- miradors cauen en la mateixa sentència, i `no action` es comprova al final, quan ja no en
  -- queda cap.
  add column mirador_id uuid,
  add constraint registres_observacio_mirador_fkey
    foreign key (mirador_id, perfil_id) references public.miradors_personals (id, perfil_id),
  add constraint registres_observacio_un_lloc_check check (num_nonnulls(punt_id, mirador_id) = 1),
  -- Com `registres_observacio_perfil_punt_hora_key`: un doble toc a «Desa» no en crea dues. Els
  -- `null` són diferents, i per això cap de les dues claus no topa amb els registres de l'altre tipus.
  add constraint registres_observacio_perfil_mirador_hora_key unique (perfil_id, mirador_id, data_hora);

-- Per saber si un mirador té observacions en esborrar-lo.
create index registres_observacio_mirador_idx
  on public.registres_observacio (mirador_id)
  where mirador_id is not null;
