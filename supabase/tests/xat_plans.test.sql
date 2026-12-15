-- TG-302 (HU50, ADR-0044): el codi d'invitació, els participants i els missatges d'un pla.
-- Amb Supabase local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'creadora-tg302@example.com'),
  ('11111111-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'convidat-tg302@example.com');
insert into public.perfils (id, auth_user_id, email)
values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001',
   'creadora-tg302@example.com'),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000002',
   'convidat-tg302@example.com');
insert into public.punts_observacio (id, slug, nom, municipi, descripcio, origen, ubicacio)
values (
  '33333333-0000-4000-8000-000000000001', 'prova-tg302', 'Punt de prova', 'Vic',
  'Punt de prova del xat', 'OFICIAL', 'SRID=4326;POINT(2.25 41.93)'
);
insert into public.plans (id, perfil_id, punt_id, data_hora_inici)
values (
  '44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001',
  '33333333-0000-4000-8000-000000000001', '2026-12-13 21:00+01'
);

-- El codi d'invitació
select lives_ok(
  $$ update public.plans set codi_invitacio = 'K7QM4XPA'
     where id = '44444444-0000-4000-8000-000000000001' $$,
  'un codi de 8 caràcters de l''alfabet sense confusions es desa'
);
select throws_ok(
  $$ update public.plans set codi_invitacio = 'K7QM4XP0'
     where id = '44444444-0000-4000-8000-000000000001' $$,
  '23514', null,
  'un codi amb un 0 (es confon amb la O) no es desa'
);
select throws_ok(
  $$ update public.plans set codi_invitacio = 'k7qm4xpa'
     where id = '44444444-0000-4000-8000-000000000001' $$,
  '23514', null,
  'un codi en minúscules no es desa: l''API el normalitza abans'
);
select throws_ok(
  $$ insert into public.plans (perfil_id, punt_id, data_hora_inici, codi_invitacio)
     values ('22222222-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000001',
             '2026-12-14 21:00+01', 'K7QM4XPA') $$,
  '23505', null,
  'dos plans no poden tenir el mateix codi'
);

-- Participants
select lives_ok(
  $$ insert into public.plans_participants (pla_id, perfil_id)
     values ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002') $$,
  'qui té el codi s''hi uneix'
);
select throws_ok(
  $$ insert into public.plans_participants (pla_id, perfil_id)
     values ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002') $$,
  '23505', null,
  'no s''hi pot unir dues vegades'
);

-- Missatges
insert into public.plans_missatges (pla_id, perfil_id, text)
values
  ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001',
   'Hi anem amb el meu cotxe?'),
  ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002',
   'Perfecte, porto el trípode');

select throws_ok(
  $$ insert into public.plans_missatges (pla_id, perfil_id, text)
     values ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002',
             E'  \n\t ') $$,
  '23514', null,
  'un missatge només amb espais no es desa'
);
select throws_ok(
  format(
    $$ insert into public.plans_missatges (pla_id, perfil_id, text)
       values ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002', %L) $$,
    repeat('a', 1001)
  ),
  '23514', null,
  'un missatge de més de 1.000 caràcters no es desa'
);

-- RLS activat i sense polítiques, com els plans (ADR-0013)
select ok(
  (select bool_and(relrowsecurity) from pg_class
   where oid in ('public.plans_participants'::regclass, 'public.plans_missatges'::regclass)),
  'les dues taules noves tenen RLS activat'
);
select is(
  (select count(*)::int from pg_policies
   where schemaname = 'public' and tablename in ('plans_participants', 'plans_missatges')),
  0,
  'i cap política: PostgREST no hi pot entrar'
);

-- Esborrats
delete from auth.users where id = '11111111-0000-4000-8000-000000000002';
select results_eq(
  $$ select text from public.plans_missatges
     where pla_id = '44444444-0000-4000-8000-000000000001' $$,
  $$ values ('Hi anem amb el meu cotxe?'::text) $$,
  'esborrar el compte d''un participant el treu del pla i n''esborra els missatges, no els dels altres'
);

select is(
  (select count(*)::int from public.plans_participants
   where pla_id = '44444444-0000-4000-8000-000000000001'),
  0,
  'i ja no surt entre els participants'
);

delete from public.plans where id = '44444444-0000-4000-8000-000000000001';
select is(
  (select count(*)::int from public.plans_missatges
   where pla_id = '44444444-0000-4000-8000-000000000001'),
  0,
  'esborrar el pla n''esborra els missatges'
);

select * from finish();
rollback;
