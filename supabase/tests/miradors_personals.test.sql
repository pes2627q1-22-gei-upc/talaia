-- TG-309 (HU51): miradors personals. El nom (check), el nom únic per perfil sense majúscules, la
-- data d'actualització i la cascada en esborrar el compte. Amb Supabase local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-0000-4000-8000-000000000309', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'maria-tg309@example.com'),
  ('11111111-0000-4000-8000-000000000310', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'pere-tg309@example.com');
insert into public.perfils (id, auth_user_id, email)
values
  ('22222222-0000-4000-8000-000000000309', '11111111-0000-4000-8000-000000000309',
   'maria-tg309@example.com'),
  ('22222222-0000-4000-8000-000000000310', '11111111-0000-4000-8000-000000000310',
   'pere-tg309@example.com');

select has_table('public', 'miradors_personals', 'existeix la taula miradors_personals');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.miradors_personals'::regclass),
  'té RLS activat (i cap política: només hi entra l''API)'
);

-- El nom
select lives_ok(
  $$ insert into public.miradors_personals (id, perfil_id, nom, ubicacio)
     values ('33333333-0000-4000-8000-000000000309', '22222222-0000-4000-8000-000000000309',
             'Turó de casa', 'SRID=4326;POINT(2.0187 41.6422)') $$,
  'un mirador amb nom i ubicació es desa'
);
select throws_ok(
  $$ insert into public.miradors_personals (perfil_id, nom, ubicacio)
     values ('22222222-0000-4000-8000-000000000309', '', 'SRID=4326;POINT(0.98 41.31)') $$,
  '23514', null,
  'un nom buit no es desa'
);
select throws_ok(
  $$ insert into public.miradors_personals (perfil_id, nom, ubicacio)
     values ('22222222-0000-4000-8000-000000000309', '  Prades ', 'SRID=4326;POINT(0.98 41.31)') $$,
  '23514', null,
  'un nom amb espais als extrems no es desa: l''API els treu abans'
);
select throws_ok(
  $$ insert into public.miradors_personals (perfil_id, nom, ubicacio)
     values ('22222222-0000-4000-8000-000000000309', repeat('a', 61), 'SRID=4326;POINT(0.98 41.31)') $$,
  '23514', null,
  'un nom de més de 60 caràcters no es desa'
);

-- El nom únic per perfil
select throws_ok(
  $$ insert into public.miradors_personals (perfil_id, nom, ubicacio)
     values ('22222222-0000-4000-8000-000000000309', 'TURÓ DE CASA', 'SRID=4326;POINT(0.98 41.31)') $$,
  '23505', null,
  'el mateix perfil no pot tenir dos miradors amb el mateix nom, encara que canviïn les majúscules'
);
select lives_ok(
  $$ insert into public.miradors_personals (perfil_id, nom, ubicacio)
     values ('22222222-0000-4000-8000-000000000310', 'Turó de casa', 'SRID=4326;POINT(2.0187 41.6422)') $$,
  'un altre perfil sí que pot fer servir el mateix nom'
);

-- Reanomenar. La data que s'hi envia la trepitja el trigger amb `now()`.
select lives_ok(
  $$ update public.miradors_personals
        set nom = 'Turó del darrere', data_actualitzacio = '2026-01-01T00:00:00Z'
      where id = '33333333-0000-4000-8000-000000000309' $$,
  'reanomenar un mirador funciona'
);
select is(
  (select data_actualitzacio from public.miradors_personals
    where id = '33333333-0000-4000-8000-000000000309'),
  now(),
  'reanomenar posa data_actualitzacio a ara (trigger set_data_actualitzacio)'
);

-- Esborrar el compte (TG-167)
select lives_ok(
  $$ delete from auth.users where id = '11111111-0000-4000-8000-000000000309' $$,
  'esborrar un usuari amb miradors no falla'
);
select is(
  (select count(*)::int from public.miradors_personals
    where perfil_id in ('22222222-0000-4000-8000-000000000309', '22222222-0000-4000-8000-000000000310')),
  1,
  'els miradors de l''usuari esborrat cauen en cascada i els dels altres es queden'
);

select * from finish();
rollback;
