-- TG-200 (HU21): les regles de `registres_observacio`, `fotos_registre` i el bucket
-- `observacions` (ADR-0039). Amb Supabase local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(16);

insert into auth.users (id, instance_id, aud, role, email)
values (
  'a1111111-2222-4333-8444-555555555555',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'prova-tg200@example.com'
);
insert into public.perfils (id, auth_user_id, email)
values (
  'b6666666-7777-4888-9999-aaaaaaaaaaaa',
  'a1111111-2222-4333-8444-555555555555',
  'prova-tg200@example.com'
);
insert into public.punts_observacio (id, slug, nom, municipi, descripcio, origen, ubicacio)
values (
  'c0000000-0000-4000-8000-000000000001', 'prova-tg200', 'Punt de prova', 'Vic', 'x', 'OFICIAL',
  'SRID=4326;POINT(2.25 41.93)'
);

-- Valoració
select lives_ok(
  $$ insert into public.registres_observacio (id, perfil_id, punt_id, data_hora, nit, valoracio, notes)
     values ('d0000000-0000-4000-8000-000000000001', 'b6666666-7777-4888-9999-aaaaaaaaaaaa',
             'c0000000-0000-4000-8000-000000000001', '2026-11-28T21:00:00Z', '2026-11-28', 4, 'Cel net') $$,
  'un registre amb valoració 4 entra'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio)
     values ('b6666666-7777-4888-9999-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001',
             '2026-11-29T21:00:00Z', '2026-11-29', 6) $$,
  '23514', null, 'una valoració de 6 falla'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio)
     values ('b6666666-7777-4888-9999-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001',
             '2026-11-29T21:00:00Z', '2026-11-29', 0) $$,
  '23514', null, 'una valoració de 0 falla'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio, notes)
     values ('b6666666-7777-4888-9999-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001',
             '2026-11-29T21:00:00Z', '2026-11-29', 3, repeat('x', 2001)) $$,
  '23514', null, 'unes notes de més de 2000 caràcters fallen'
);

-- Clau única per hora: diverses observacions la mateixa nit, però no dues a la mateixa hora
select lives_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio)
     values ('b6666666-7777-4888-9999-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001',
             '2026-11-30T16:30:00Z', '2026-11-30', 4) $$,
  'una posta (17:30) entra'
);
select lives_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio)
     values ('b6666666-7777-4888-9999-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001',
             '2026-12-01T06:30:00Z', '2026-11-30', 5) $$,
  'una sortida de sol (07:30) al mateix punt i la mateixa nit també entra'
);
select throws_ok(
  $$ insert into public.registres_observacio (perfil_id, punt_id, data_hora, nit, valoracio)
     values ('b6666666-7777-4888-9999-aaaaaaaaaaaa', 'c0000000-0000-4000-8000-000000000001',
             '2026-11-28T21:00:00Z', '2026-11-28', 5) $$,
  '23505', null, 'un segon registre al mateix punt i la mateixa data_hora falla'
);

-- Fotos: 5 com a molt
select lives_ok(
  $$ insert into public.fotos_registre (registre_id, path, ordre)
     select 'd0000000-0000-4000-8000-000000000001',
            'b6666666-7777-4888-9999-aaaaaaaaaaaa/d0000000-0000-4000-8000-000000000001/' || n || '.jpg', n
     from generate_series(0, 4) n $$,
  'cinc fotos (ordre 0–4) entren'
);
select throws_ok(
  $$ insert into public.fotos_registre (registre_id, path, ordre)
     values ('d0000000-0000-4000-8000-000000000001', 'b6666666-7777-4888-9999-aaaaaaaaaaaa/x/5.jpg', 5) $$,
  '23514', null, 'una sisena foto (ordre 5) falla'
);
select throws_ok(
  $$ insert into public.fotos_registre (registre_id, path, ordre)
     values ('d0000000-0000-4000-8000-000000000001', 'b6666666-7777-4888-9999-aaaaaaaaaaaa/x/bis.jpg', 2) $$,
  '23505', null, 'dues fotos amb el mateix ordre fallen'
);

-- Bucket privat
select is(
  (select public from storage.buckets where id = 'observacions'),
  false,
  'el bucket observacions és privat'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'observacions'),
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  'el bucket només accepta els tipus que valida l''API'
);
select is(
  (select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and (qual like '%observacions%' or with_check like '%observacions%')),
  0,
  'cap política de storage.objects no obre el bucket'
);
select is(
  (select relrowsecurity from pg_class where oid = 'public.fotos_registre'::regclass)
    and (select relrowsecurity from pg_class where oid = 'public.registres_observacio'::regclass),
  true,
  'les dues taules tenen RLS'
);

-- Esborrar el compte esborra els registres i les fotos en cascada
select lives_ok(
  $$ delete from auth.users where id = 'a1111111-2222-4333-8444-555555555555' $$,
  'esborrar l''usuari no falla'
);
select is(
  (select count(*)::int from public.fotos_registre
     where registre_id = 'd0000000-0000-4000-8000-000000000001'),
  0,
  'els registres i les fotos cauen en cascada'
);

select * from finish();
rollback;
