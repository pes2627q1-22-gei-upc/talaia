-- NOMÉS en una base de prova buida i aïllada. No substitueix les migracions completes de Talaia.
create or replace function public.set_data_actualitzacio() returns trigger language plpgsql as $$
begin
  new.data_actualitzacio = now();
  return new;
end
$$;

-- Esquema mínim per a les consultes de plans de TG-198; sense Auth ni PostGIS.
create table public.perfils (id uuid primary key);
create table public.punts_observacio (
  id uuid primary key, nom text not null, municipi text not null, textos jsonb, estat text not null
);
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfils(id),
  punt_id uuid not null references public.punts_observacio(id),
  esdeveniment_id text references public.esdeveniments_astronomics(codi) on delete set null,
  data_hora_inici timestamptz not null, data_hora_fi timestamptz,
  calendari_event_id text, notes text,
  data_creacio timestamptz not null default now(), data_actualitzacio timestamptz not null default now()
);
create unique index plans_perfil_punt_inici_key on public.plans(perfil_id, punt_id, data_hora_inici);
-- `GET /plans/{id}` també el poden llegir els participants del xat (TG-302): com la migració.
create table public.plans_participants (
  pla_id uuid not null references public.plans(id) on delete cascade,
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  data_unio timestamptz not null default now(),
  primary key (pla_id, perfil_id)
);
