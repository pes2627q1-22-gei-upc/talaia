-- TG-321 (HU51): registres d'observació en miradors personals. Exactament un lloc (punt o
-- mirador), el mirador del mateix perfil, el doble toc al mateix mirador, un mirador amb
-- observacions no s'esborra de debò, el nom d'un mirador esborrat es pot reutilitzar i esborrar el
-- compte ho esborra tot. Amb Supabase local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(10);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('11111111-0000-4000-8000-000000000321', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'maria-tg321@example.com'),
  ('11111111-0000-4000-8000-000000000322', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'pere-tg321@example.com');
insert into public.perfils (id, auth_user_id, email)
values
  ('22222222-0000-4000-8000-000000000321', '11111111-0000-4000-8000-000000000321',
   'maria-tg321@example.com'),
  ('22222222-0000-4000-8000-000000000322', '11111111-0000-4000-8000-000000000322',
   'pere-tg321@example.com');
insert into public.punts_observacio (id, slug, nom, municipi, descripcio, origen, ubicacio)
values (
  'c0000000-0000-4000-8000-000000000321', 'prova-tg321', 'Punt de prova', 'Vic', 'x', 'OFICIAL',
  'SRID=4326;POINT(2.25 41.93)'
);
insert into public.miradors_personals (id, perfil_id, nom, ubicacio)
values (
  '33333333-0000-4000-8000-000000000321', '22222222-0000-4000-8000-000000000321',
  'Turó de casa', 'SRID=4326;POINT(2.0187 41.6422)'
);

select lives_ok(
  $$ insert into public.registres_observacio (perfil_id, mirador_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000321', '33333333-0000-4000-8000-000000000321',
             '2026-12-08T21:00:00Z', '2026-12-08', 4) $$,
  'una observació en un mirador propi entra'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, mirador_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000321', '33333333-0000-4000-8000-000000000321',
             '2026-12-08T21:00:00Z', '2026-12-08', 5) $$,
  '23505', null,
  'dues al mateix mirador i a la mateixa hora fallen (doble toc)'
);
select lives_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000321', 'c0000000-0000-4000-8000-000000000321',
             '2026-12-08T21:00:00Z', '2026-12-08', 3) $$,
  'a la mateixa hora en un punt sí que entra'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, mirador_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000321', 'c0000000-0000-4000-8000-000000000321',
             '33333333-0000-4000-8000-000000000321', '2026-12-08T22:00:00Z', '2026-12-08', 3) $$,
  '23514', null,
  'un punt i un mirador alhora fallen'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000321', '2026-12-08T23:00:00Z', '2026-12-08', 3) $$,
  '23514', null,
  'sense cap lloc falla'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, mirador_id, data_hora, nit, valoracio)
     values ('22222222-0000-4000-8000-000000000322', '33333333-0000-4000-8000-000000000321',
             '2026-12-08T21:00:00Z', '2026-12-08', 4) $$,
  '23503', null,
  'el mirador d''un altre perfil falla (clau forana composta)'
);
select throws_ok(
  $$ delete from public.miradors_personals where id = '33333333-0000-4000-8000-000000000321' $$,
  '23503', null,
  'un mirador amb observacions no es pot esborrar de debò (l''API el marca)'
);

update public.miradors_personals set data_esborrat = now()
  where id = '33333333-0000-4000-8000-000000000321';
select lives_ok(
  $$ insert into public.miradors_personals (perfil_id, nom, ubicacio)
     values ('22222222-0000-4000-8000-000000000321', 'turó de casa',
             'SRID=4326;POINT(2.0187 41.6422)') $$,
  'el nom d''un mirador esborrat es pot tornar a fer servir'
);

delete from auth.users where id = '11111111-0000-4000-8000-000000000321';
select is(
  (select count(*)::int from public.registres_observacio
    where perfil_id = '22222222-0000-4000-8000-000000000321'),
  0,
  'esborrar el compte esborra les observacions'
);
select is(
  (select count(*)::int from public.miradors_personals
    where perfil_id = '22222222-0000-4000-8000-000000000321'),
  0,
  'i els miradors, també els esborrats'
);

select * from finish();
rollback;
