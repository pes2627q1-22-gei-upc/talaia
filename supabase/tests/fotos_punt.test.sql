-- TG-216 (HU30): les regles de `fotos_punt` i el bucket `fotos-punts` (ADR-0039). Amb Supabase
-- local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(11);

insert into auth.users (id, instance_id, aud, role, email)
values (
  'a2222222-2222-4333-8444-555555555555',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'prova-tg216@example.com'
);
insert into public.perfils (id, auth_user_id, email)
values (
  'b7777777-7777-4888-9999-aaaaaaaaaaaa',
  'a2222222-2222-4333-8444-555555555555',
  'prova-tg216@example.com'
);
insert into public.punts_observacio (id, slug, nom, municipi, descripcio, origen, ubicacio)
values (
  'c0000000-0000-4000-8000-000000000216', 'prova-tg216', 'Punt de prova', 'Vic', 'x', 'OFICIAL',
  'SRID=4326;POINT(2.25 41.93)'
);

-- Cinc fotos per perfil i punt, pendents per defecte
select lives_ok(
  $$ insert into public.fotos_punt (punt_id, perfil_id, path, ordre)
     select 'c0000000-0000-4000-8000-000000000216', 'b7777777-7777-4888-9999-aaaaaaaaaaaa',
            'b7777777-7777-4888-9999-aaaaaaaaaaaa/c0000000-0000-4000-8000-000000000216/' || n || '.jpg', n
     from generate_series(0, 4) n $$,
  'cinc fotos (ordre 0–4) entren'
);
select is(
  (select array_agg(distinct estat) from public.fotos_punt
     where perfil_id = 'b7777777-7777-4888-9999-aaaaaaaaaaaa'),
  array['PENDENT'],
  'una foto nova queda pendent de moderació'
);
select throws_ok(
  $$ insert into public.fotos_punt (punt_id, perfil_id, path, ordre)
     values ('c0000000-0000-4000-8000-000000000216', 'b7777777-7777-4888-9999-aaaaaaaaaaaa', 'x/5.jpg', 5) $$,
  '23514', null, 'una sisena foto (ordre 5) falla'
);
select throws_ok(
  $$ insert into public.fotos_punt (punt_id, perfil_id, path, ordre)
     values ('c0000000-0000-4000-8000-000000000216', 'b7777777-7777-4888-9999-aaaaaaaaaaaa', 'x/bis.jpg', 2) $$,
  '23505', null, 'dues fotos amb el mateix ordre al mateix punt fallen'
);
select throws_ok(
  $$ update public.fotos_punt set estat = 'PUBLICADA'
     where perfil_id = 'b7777777-7777-4888-9999-aaaaaaaaaaaa' and ordre = 0 $$,
  '23514', null, 'un estat desconegut falla'
);
select lives_ok(
  $$ update public.fotos_punt set estat = 'APROVADA'
     where perfil_id = 'b7777777-7777-4888-9999-aaaaaaaaaaaa' and ordre = 0 $$,
  'una foto es pot aprovar'
);

-- Bucket privat
select is(
  (select public from storage.buckets where id = 'fotos-punts'),
  false,
  'el bucket fotos-punts és privat'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'fotos-punts'),
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic'],
  'el bucket només accepta els tipus que valida l''API'
);
select is(
  (select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and (qual like '%fotos-punts%' or with_check like '%fotos-punts%')),
  0,
  'cap política de storage.objects no obre el bucket'
);
select is(
  (select relrowsecurity from pg_class where oid = 'public.fotos_punt'::regclass),
  true,
  'la taula té RLS'
);

-- Esborrar el compte esborra les fotos, també les aprovades
delete from auth.users where id = 'a2222222-2222-4333-8444-555555555555';
select is(
  (select count(*)::int from public.fotos_punt
     where punt_id = 'c0000000-0000-4000-8000-000000000216'),
  0,
  'les fotos cauen en cascada amb el compte'
);

select * from finish();
rollback;
