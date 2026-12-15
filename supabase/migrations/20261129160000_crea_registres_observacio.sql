-- Registres d'observació de cada usuari (HU21, TG-200): un punt, una data i hora, una valoració
-- (1–5), notes i fins a 5 fotos en un bucket privat de Storage (ADR-0039). Només els llegeix i els
-- escriu l'API, sempre amb el perfil de l'usuari del JWT: ningú no veu els registres d'un altre.

create table public.registres_observacio (
  id uuid primary key default gen_random_uuid(),
  -- Esborrar el compte (TG-167) esborra els seus registres. Les fotos del bucket les esborra l'API
  -- abans d'esborrar el compte: el cascade no arriba a Storage.
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  -- Com els plans: retirar un punt és una baixa lògica i el registre es conserva. Si un punt
  -- s'esborra de debò, els registres cauen però les fotos queden al bucket (pendents.md, P23).
  punt_id uuid not null references public.punts_observacio(id) on delete cascade,
  -- El codi de `GET /esdeveniments/{id}`; opcional. El fa servir el trofeu de «fenòmens diferents»
  -- (TG-206).
  esdeveniment_id text references public.esdeveniments_astronomics(codi) on delete set null,
  data_hora timestamptz not null,
  -- La nit de `data_hora` (`defaultNight` de packages/shared/src/nit.ts), calculada per l'API. La
  -- fa servir el trofeu de «nits diferents» (TG-206).
  nit date not null,
  valoracio smallint not null check (valoracio between 1 and 5),
  notes text check (notes is null or char_length(notes) between 1 and 2000),
  data_creacio timestamptz not null default now(),
  data_actualitzacio timestamptz not null default now(),
  -- Protegeix del doble toc a «Desa»: les dues peticions porten la mateixa `data_hora`, i la segona
  -- és un 409 `observation_already_exists`. No limita a una observació per nit: una posta i una
  -- sortida de sol al mateix punt són de la mateixa `nit` i totes dues s'han de poder desar.
  constraint registres_observacio_perfil_punt_hora_key unique (perfil_id, punt_id, data_hora)
);

-- L'historial (TG-203): sempre el d'un perfil, del més recent al més antic.
create index registres_observacio_perfil_idx on public.registres_observacio (perfil_id, data_hora desc);
-- Per a l'esborrat en cascada quan s'esborra un punt.
create index registres_observacio_punt_idx on public.registres_observacio (punt_id);

create trigger registres_observacio_set_data_actualitzacio
  before update on public.registres_observacio
  for each row execute function public.set_data_actualitzacio();

create table public.fotos_registre (
  id uuid primary key default gen_random_uuid(),
  registre_id uuid not null references public.registres_observacio(id) on delete cascade,
  -- `<perfil_id>/<registre_id>/<id>.<ext>` dins del bucket `observacions`.
  path text not null unique check (char_length(path) <= 255),
  -- 0–4 i única per registre: el màxim de 5 fotos queda garantit a la base de dades.
  ordre smallint not null check (ordre between 0 and 4),
  data_creacio timestamptz not null default now(),
  constraint fotos_registre_registre_ordre_key unique (registre_id, ordre)
);

-- RLS activat i sense polítiques: PostgREST no hi pot llegir ni escriure (ADR-0013). L'API hi entra
-- amb DATABASE_URL.
alter table public.registres_observacio enable row level security;
alter table public.fotos_registre enable row level security;

-- Bucket privat i sense polítiques a `storage.objects` (ADR-0039): només s'hi entra amb les URL
-- signades que genera l'API amb la `service_role`. Els tipus són els mateixos que valida l'API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'observacions', 'observacions', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;
