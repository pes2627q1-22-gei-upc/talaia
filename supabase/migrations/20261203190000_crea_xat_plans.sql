-- Xat d'un pla (HU50, TG-302, ADR-0044): el creador comparteix un codi, qui el té s'hi uneix, i els
-- participants s'escriuen. Com els plans, només hi entra l'API, sempre amb el perfil del JWT: RLS
-- activat i sense polítiques (ADR-0013). Les regles d'accés són a l'ADR.

-- El codi d'invitació. L'API el genera la primera vegada que el creador comparteix el pla (TG-303); un
-- pla que no es comparteix no en té. 8 caràcters sense els que es confonen en dictar-los (0/O, 1/I/L).
alter table public.plans
  add column codi_invitacio text
    constraint plans_codi_invitacio_key unique
    constraint plans_codi_invitacio_format check (codi_invitacio ~ '^[A-HJKMNP-Z2-9]{8}$');

-- Qui s'hi ha unit amb el codi. El creador no hi és: ja és `plans.perfil_id`.
create table public.plans_participants (
  pla_id uuid not null references public.plans(id) on delete cascade,
  -- Esborrar el compte (TG-167, RGPD) el treu de tots els plans.
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  data_unio timestamptz not null default now(),
  primary key (pla_id, perfil_id)
);

-- «Els meus plans» també ha de trobar els plans on participes.
create index plans_participants_perfil_idx on public.plans_participants (perfil_id);

alter table public.plans_participants enable row level security;

create table public.plans_missatges (
  id uuid primary key default gen_random_uuid(),
  pla_id uuid not null references public.plans(id) on delete cascade,
  -- Esborrar el compte esborra els seus missatges (RGPD); els dels altres participants es conserven.
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  text text not null
    constraint plans_missatges_text_valid check (
      char_length(text) <= 1000 and char_length(btrim(text, E' \t\n\r')) >= 1
    ),
  data_creacio timestamptz not null default now()
);

-- L'historial en ordre `(data_creacio, id)` i les consultes periòdiques: els missatges d'un pla
-- des del cursor de l'app, menys un marge de 10 s (ADR-0044).
create index plans_missatges_pla_cursor_idx on public.plans_missatges (pla_id, data_creacio, id);
-- Per a l'esborrat en cascada quan s'esborra un compte.
create index plans_missatges_perfil_idx on public.plans_missatges (perfil_id);

alter table public.plans_missatges enable row level security;
