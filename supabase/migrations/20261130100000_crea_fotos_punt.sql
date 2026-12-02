-- Fotos que els usuaris pugen a un punt (HU30, TG-216). Queden pendents fins que un moderador les
-- aprova o les rebutja (TG-220), i la fitxa del punt només ensenyarà les aprovades (TG-218). El
-- bucket és privat, com el d'`observacions` (ADR-0039): la galeria donarà URL signades, i una foto
-- pendent no la pot veure ningú, ni qui l'ha pujada.

create table public.fotos_punt (
  id uuid primary key default gen_random_uuid(),
  -- Retirar un punt és una baixa lògica i les fotos es queden. Si un punt s'esborra de debò, les
  -- files cauen però els fitxers queden al bucket (pendents.md, P23).
  punt_id uuid not null references public.punts_observacio(id) on delete cascade,
  -- Esborrar el compte (TG-167) n'esborra totes les fotos, també les aprovades. Els fitxers els
  -- esborra l'API abans d'esborrar el compte (llegint els camins d'aquesta taula): el cascade no
  -- arriba a Storage.
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  -- `<punt_id>/<id>.<ext>` dins del bucket `fotos-punts`, sense el perfil: el camí surt a les URL
  -- de la galeria i no ha de permetre lligar les fotos d'una mateixa persona.
  path text not null unique check (char_length(path) <= 255),
  estat text not null default 'PENDENT' check (estat in ('PENDENT', 'APROVADA', 'REBUTJADA')),
  -- 0–4 i única per perfil i punt: cada usuari pot tenir com a molt 5 fotos a cada punt.
  ordre smallint not null check (ordre between 0 and 4),
  data_creacio timestamptz not null default now(),
  constraint fotos_punt_perfil_punt_ordre_key unique (perfil_id, punt_id, ordre)
);

-- La galeria (TG-218) i la cua de moderació (TG-220): les fotos d'un punt o les d'un estat.
create index fotos_punt_punt_estat_idx on public.fotos_punt (punt_id, estat);
create index fotos_punt_estat_idx on public.fotos_punt (estat, data_creacio);
-- El límit de fotos pendents per perfil i `DELETE /perfil`.
create index fotos_punt_perfil_idx on public.fotos_punt (perfil_id, estat);

-- RLS activat i sense polítiques (ADR-0013): només hi entra l'API amb DATABASE_URL.
alter table public.fotos_punt enable row level security;

-- Bucket privat i sense polítiques a `storage.objects` (ADR-0039): només s'hi entra amb les URL
-- signades que genera l'API amb la `service_role`. Els tipus són els mateixos que valida l'API, sense
-- HEIC: la cua de moderació és una web, i Chrome i Firefox no el mostren.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fotos-punts', 'fotos-punts', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;
