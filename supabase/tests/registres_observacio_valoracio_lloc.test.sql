-- TG-328 (HU53): valoració del lloc a les observacions. Opcional, de 1 a 5 i només amb un punt del
-- catàleg. Amb Supabase local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(7);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-0000-4000-8000-000000000328', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'maria-tg328@example.com');
insert into public.perfils (id, auth_user_id, email)
values
  ('22222222-0000-4000-8000-000000000328', '11111111-0000-4000-8000-000000000328',
   'maria-tg328@example.com');
insert into public.punts_observacio (id, slug, nom, municipi, descripcio, origen, ubicacio)
values (
  'c0000000-0000-4000-8000-000000000328', 'prova-tg328', 'Punt de prova', 'Vic', 'x', 'OFICIAL',
  'SRID=4326;POINT(2.25 41.93)'
);
insert into public.miradors_personals (id, perfil_id, nom, ubicacio)
values (
  '33333333-0000-4000-8000-000000000328', '22222222-0000-4000-8000-000000000328',
  'Turó de casa', 'SRID=4326;POINT(2.0187 41.6422)'
);

select col_type_is('public', 'registres_observacio', 'valoracio_lloc', 'smallint', 'és un smallint');
select col_is_null('public', 'registres_observacio', 'valoracio_lloc', 'és opcional');

select lives_ok(
  $$ insert into public.registres_observacio
       (perfil_id, punt_id, data_hora, nit, valoracio, valoracio_lloc)
     values ('22222222-0000-4000-8000-000000000328', 'c0000000-0000-4000-8000-000000000328',
             '2026-12-11T21:00:00Z', '2026-12-11', 4, 5) $$,
  'una valoració del lloc de 1 a 5 en un punt entra'
);
select throws_ok(
  $$ insert into public.registres_observacio
       (perfil_id, punt_id, data_hora, nit, valoracio, valoracio_lloc)
     values ('22222222-0000-4000-8000-000000000328', 'c0000000-0000-4000-8000-000000000328',
             '2026-12-11T22:00:00Z', '2026-12-11', 4, 0) $$,
  '23514', null,
  'un 0 falla'
);
select throws_ok(
  $$ insert into public.registres_observacio
       (perfil_id, punt_id, data_hora, nit, valoracio, valoracio_lloc)
     values ('22222222-0000-4000-8000-000000000328', 'c0000000-0000-4000-8000-000000000328',
             '2026-12-11T22:00:00Z', '2026-12-11', 4, 6) $$,
  '23514', null,
  'un 6 falla'
);
select throws_ok(
  $$ insert into public.registres_observacio
       (perfil_id, mirador_id, data_hora, nit, valoracio, valoracio_lloc)
     values ('22222222-0000-4000-8000-000000000328', '33333333-0000-4000-8000-000000000328',
             '2026-12-11T21:00:00Z', '2026-12-11', 4, 5) $$,
  '23514', null,
  'un mirador personal amb valoració del lloc falla'
);
select lives_ok(
  $$ insert into public.registres_observacio (perfil_id, mirador_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000328', '33333333-0000-4000-8000-000000000328',
             '2026-12-11T21:00:00Z', '2026-12-11', 4) $$,
  'i sense valoració del lloc, entra'
);

select * from finish();
rollback;
