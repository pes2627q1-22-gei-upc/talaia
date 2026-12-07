-- TG-272 (HU47, ADR-0041): la columna `objectiu` d'`index_visibilitat`, la clau
-- `(punt_id, objectiu, hora)`, el `check` i el valor per defecte. Amb Supabase local:
-- `npx supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(7);

insert into public.punts_observacio (id, slug, nom, municipi, descripcio, origen, ubicacio)
values (
  'c0000000-0000-4000-8000-000000000272', 'prova-tg272', 'Punt de prova', 'Vic', 'x', 'OFICIAL',
  'SRID=4326;POINT(2.25 41.93)'
);

select col_is_pk(
  'public', 'index_visibilitat', array['punt_id', 'objectiu', 'hora']::name[],
  'la clau primària és (punt_id, objectiu, hora)'
);
select has_index(
  'public', 'index_visibilitat', 'index_visibilitat_objectiu_hora_idx', array['objectiu', 'hora']::name[],
  'l''índex (objectiu, hora) hi és'
);

-- Sense objectiu, la fila és del cel estrellat: és el que escriu el worker d'abans.
select lives_ok(
  $$ insert into public.index_visibilitat (punt_id, hora, valor, franja, factors, foscor_estimada)
     values ('c0000000-0000-4000-8000-000000000272', '2026-12-05T21:00:00Z', 80, 'ras', '{}', false) $$,
  'una fila sense objectiu entra'
);
select is(
  (select objectiu from public.index_visibilitat
    where punt_id = 'c0000000-0000-4000-8000-000000000272' and hora = '2026-12-05T21:00:00Z'),
  'cel_estrellat',
  'sense objectiu, és cel_estrellat'
);

select lives_ok(
  $$ insert into public.index_visibilitat (punt_id, objectiu, hora, valor, franja, factors, foscor_estimada)
     values ('c0000000-0000-4000-8000-000000000272', 'posta_sol', '2026-12-05T21:00:00Z', 0, 'tap', '{}', false) $$,
  'el mateix punt i hora amb un altre objectiu entra'
);
select throws_ok(
  $$ insert into public.index_visibilitat (punt_id, objectiu, hora, valor, franja, factors, foscor_estimada)
     values ('c0000000-0000-4000-8000-000000000272', 'posta_sol', '2026-12-05T21:00:00Z', 10, 'tap', '{}', false) $$,
  '23505', null, 'el mateix punt, objectiu i hora dues vegades falla'
);
select throws_ok(
  $$ insert into public.index_visibilitat (punt_id, objectiu, hora, valor, franja, factors, foscor_estimada)
     values ('c0000000-0000-4000-8000-000000000272', 'lluna', '2026-12-05T22:00:00Z', 10, 'tap', '{}', false) $$,
  '23514', null, 'un objectiu que no és a la llista falla'
);

select * from finish();
rollback;
