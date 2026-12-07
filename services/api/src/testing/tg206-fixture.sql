-- NOMÉS per a la base efímera de CI, després de tg198-fixture.sql.
-- Auth i Storage són mínims: no substitueixen una prova amb Supabase complet.
create schema auth;
create table auth.users (id uuid primary key);
alter table public.perfils add column auth_user_id uuid references auth.users(id) on delete cascade;

create schema storage;
create table storage.buckets (
  id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (bucket_id text, name text);

insert into public.punts_observacio (id, nom, municipi, textos, estat) values
  ('00000000-0000-4000-8000-000000000101', 'Punt de prova 1', 'Àger', '{"ca":{"nom":"Punt de prova 1"}}', 'PUBLICAT'),
  ('00000000-0000-4000-8000-000000000102', 'Punt de prova 2', 'Àger', '{"ca":{"nom":"Punt de prova 2"}}', 'PUBLICAT');
