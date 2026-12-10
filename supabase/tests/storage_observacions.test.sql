-- TG-202 (HU21): permisos del bucket `observacions` a la base de dades (ADR-0039). Sense polítiques
-- a `storage.objects`, ni un usuari amb el seu JWT ni la clau anònima hi poden escriure ni llegir
-- res: les pujades només entren amb la URL signada que genera l'API. El servei de Storage (mida,
-- tipus i token lligat al camí) es prova a part amb `npm run test:storage`.
-- Amb Supabase local: `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(8);

-- Dos usuaris: A (qui prova d'escriure) i B (l'altre perfil).
insert into auth.users (id, instance_id, aud, role, email)
values
  ('a2020202-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'prova-tg202-a@example.com'),
  ('a2020202-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'prova-tg202-b@example.com');
insert into public.perfils (id, auth_user_id, email)
values
  ('b2020202-0000-4000-8000-00000000000a', 'a2020202-0000-4000-8000-00000000000a',
   'prova-tg202-a@example.com'),
  ('b2020202-0000-4000-8000-00000000000b', 'a2020202-0000-4000-8000-00000000000b',
   'prova-tg202-b@example.com');

-- Una foto de B, com si l'hagués pujada amb la URL signada.
insert into storage.objects (bucket_id, name, owner_id)
values (
  'observacions',
  'b2020202-0000-4000-8000-00000000000b/d2020202-0000-4000-8000-000000000001/f.jpg',
  'a2020202-0000-4000-8000-00000000000b'
);

-- Configuració del bucket (la TG-200 ja en comprova el privat i els tipus).
select is(
  (select file_size_limit from storage.buckets where id = 'observacions'),
  5242880::bigint,
  'el bucket observacions accepta fitxers de 5 MB com a molt'
);
select is(
  (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass),
  true,
  'storage.objects té RLS'
);

-- Usuari A amb el seu JWT, com si pugés directament amb supabase-js.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub": "a2020202-0000-4000-8000-00000000000a", "role": "authenticated"}',
  true
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('observacions',
             'b2020202-0000-4000-8000-00000000000b/d2020202-0000-4000-8000-000000000002/x.jpg',
             'a2020202-0000-4000-8000-00000000000a') $$,
  '42501', null, 'un usuari no pot pujar a la carpeta d''un altre perfil'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('observacions',
             'b2020202-0000-4000-8000-00000000000a/d2020202-0000-4000-8000-000000000003/x.jpg',
             'a2020202-0000-4000-8000-00000000000a') $$,
  '42501', null, 'tampoc no pot pujar a la seva carpeta sense la URL signada de l''API'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'observacions'),
  0,
  'un usuari no veu les fotos d''un altre perfil'
);
select is_empty(
  $$ update storage.objects set name = 'b2020202-0000-4000-8000-00000000000a/robada.jpg'
     where bucket_id = 'observacions' returning 1 $$,
  'un usuari no pot moure la foto d''un altre a la seva carpeta'
);

-- La clau anònima, sense sessió.
reset role;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
set local role anon;

select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('observacions', 'b2020202-0000-4000-8000-00000000000b/anon.jpg') $$,
  '42501', null, 'amb la clau anònima no es pot pujar res'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'observacions'),
  0,
  'amb la clau anònima no es veu cap foto'
);

reset role;
select * from finish();
rollback;
