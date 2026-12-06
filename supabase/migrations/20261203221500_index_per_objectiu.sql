-- Índex per fenomen (HU47, TG-272, ADR-0041): una fila per punt, objectiu i hora. Les files que ja
-- hi ha són del cel estrellat, que és la v2 sense canvis (ADR-0038). El worker calcula els set
-- objectius de cada punt i hora; totes les lectures d'abans filtren `objectiu = 'cel_estrellat'`.
--
-- Desplegament (ADR-0041): l'esquema nou i el codi d'abans no són compatibles en tots dos sentits.
-- El codi nou filtra per `objectiu`, que sense la migració no existeix; i amb la migració, l'`on
-- conflict (punt_id, hora)` del worker d'abans ja no troba cap restricció i falla. Per això:
-- 1. La PR (i la de la TG-212) entra a `snapshot` just abans de la release. Mentrestant, ningú no fa
--    `supabase db push` des de `snapshot` ni hi executa el worker o l'API contra la base compartida.
-- 2. A la release, primer aquesta migració i, en pocs minuts, el merge a `stable`. L'API d'abans
--    funciona amb la taula migrada (totes les files són de `cel_estrellat`), i el worker d'abans perd
--    com a molt una execució.

alter table public.index_visibilitat
  add column objectiu text not null default 'cel_estrellat'
    constraint index_visibilitat_objectiu_check check (objectiu in (
      'cel_estrellat', 'constellacions', 'via_lactia', 'pluja_estels', 'eclipsi',
      'posta_sol', 'sortida_sol'
    ));

alter table public.index_visibilitat drop constraint index_visibilitat_pkey;
alter table public.index_visibilitat
  add constraint index_visibilitat_pkey primary key (punt_id, objectiu, hora);

-- El mapa, els favorits i les recomanacions llegeixen un objectiu a una hora per a molts punts.
drop index public.index_visibilitat_hora_idx;
create index index_visibilitat_objectiu_hora_idx on public.index_visibilitat (objectiu, hora);
