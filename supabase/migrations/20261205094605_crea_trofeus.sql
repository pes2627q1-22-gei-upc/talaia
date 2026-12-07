-- TG-206: catàleg de famílies i nivells, i màxims assolits per cada perfil.
-- El progrés actual es calcula a partir dels registres d'observació; esborrar-ne un
-- no esborra els nivells assolits. La lògica d'avaluació arribarà amb l'API.
-- Noms, descripcions i identificadors d'icona proposats per TG-206; pendents de
-- revisió de producte i de correspondència amb els recursos visuals de TG-207.

create table public.families_trofeus (
  codi text primary key check (codi ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  textos jsonb not null check (jsonb_typeof(textos) = 'object' and textos ?& array['ca', 'es', 'en']),
  icona text not null check (icona ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  -- Les famílies per categoria compten esdeveniments diferents d'aquest tipus.
  tipus_fenomen_codi text references public.tipus_fenomen(codi) on delete restrict
);

create table public.nivells_trofeus (
  familia_codi text not null references public.families_trofeus(codi) on delete cascade,
  nivell smallint not null check (nivell > 0),
  objectiu integer not null check (objectiu > 0),
  primary key (familia_codi, nivell),
  unique (familia_codi, objectiu)
);

-- Un hito assolit només s'atorga un cop, encara que el progrés actual baixi.
-- La clau permet recuperar tots els nivells d'un perfil sense índex addicional.
create table public.trofeus_assolits (
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  familia_codi text not null,
  nivell smallint not null,
  assolit_el timestamptz not null default now(),
  primary key (perfil_id, familia_codi, nivell),
  foreign key (familia_codi, nivell)
    references public.nivells_trofeus(familia_codi, nivell) on delete restrict
);

create index trofeus_assolits_nivell_idx on public.trofeus_assolits (familia_codi, nivell);

-- Col·lecció fixa: codis del catàleg acordats, no una consulta dinàmica que
-- canviaria el repte en afegir fenòmens. No hi ha FK perquè els fenòmens es
-- carreguen als seeds després de les migracions en una base local nova.
create table public.colleccio_trofeus_fenomens (
  fenomen_codi text primary key check (fenomen_codi ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

insert into public.families_trofeus (codi, tipus_fenomen_codi, icona, textos)
select codi, tipus, icona, jsonb_build_object(
  'ca', jsonb_build_object('nom', nom_ca, 'descripcio', desc_ca),
  'es', jsonb_build_object('nom', nom_es, 'descripcio', desc_es),
  'en', jsonb_build_object('nom', nom_en, 'descripcio', desc_en)
)
from (values
  ('observador', null, 'telescopi', 'Observador', 'Registra observacions.', 'Observador', 'Registra observaciones.', 'Observer', 'Record observations.'),
  ('explorador', null, 'bruixola', 'Explorador', 'Observa des de punts diferents.', 'Explorador', 'Observa desde puntos diferentes.', 'Explorer', 'Observe from different locations.'),
  ('habitual', null, 'punt', 'Habitual', 'Registra observacions en un mateix punt.', 'Habitual', 'Registra observaciones en un mismo punto.', 'Regular', 'Record observations at the same location.'),
  ('diversitat_fenomens', null, 'cel', 'Diversitat astronòmica', 'Observa els fenòmens de la col·lecció.', 'Diversidad astronómica', 'Observa los fenómenos de la colección.', 'Astronomical diversity', 'Observe phenomena from the collection.'),
  ('colleccionador', null, 'colleccio', 'Col·leccionador', 'Observa un esdeveniment de cada categoria.', 'Coleccionista', 'Observa un evento de cada categoría.', 'Collector', 'Observe an event from each category.'),
  ('fases_llunars', 'fase_llunar', 'lluna', 'Fases lunars', 'Observa esdeveniments diferents de fases lunars.', 'Fases lunares', 'Observa eventos diferentes de fases lunares.', 'Moon phases', 'Observe different moon phase events.'),
  ('pluges_estels', 'pluja_estels', 'estel_fugac', 'Pluges d’estels', 'Observa esdeveniments diferents de pluges d’estels.', 'Lluvias de estrellas', 'Observa eventos diferentes de lluvias de estrellas.', 'Meteor showers', 'Observe different meteor shower events.'),
  ('conjuncions', 'conjuncio', 'conjuncio', 'Conjuncions', 'Observa esdeveniments diferents de conjuncions.', 'Conjunciones', 'Observa eventos diferentes de conjunciones.', 'Conjunctions', 'Observe different conjunction events.'),
  ('superllunes', 'superlluna', 'superlluna', 'Superllunes', 'Observa esdeveniments diferents de superllunes.', 'Superlunas', 'Observa eventos diferentes de superlunas.', 'Supermoons', 'Observe different supermoon events.'),
  ('eclipsis_llunars', 'eclipsi_llunar', 'eclipsi_llunar', 'Eclipsis lunars', 'Observa esdeveniments diferents d’eclipsis lunars.', 'Eclipses lunares', 'Observa eventos diferentes de eclipses lunares.', 'Lunar eclipses', 'Observe different lunar eclipse events.'),
  ('eclipsis_solars', 'eclipsi_solar', 'eclipsi_solar', 'Eclipsis solars', 'Observa esdeveniments diferents d’eclipsis solars.', 'Eclipses solares', 'Observa eventos diferentes de eclipses solares.', 'Solar eclipses', 'Observe different solar eclipse events.')
) as dades(codi, tipus, icona, nom_ca, desc_ca, nom_es, desc_es, nom_en, desc_en);

insert into public.nivells_trofeus (familia_codi, nivell, objectiu)
select f.codi, u.ordinalitat::smallint, u.objectiu
from (values
  ('observador', array[1, 5, 10, 20, 50, 100]),
  ('explorador', array[1, 3, 5, 10, 20]),
  ('habitual', array[1, 3, 5, 10, 20]),
  ('diversitat_fenomens', array[1, 3, 5, 10, 22]),
  ('colleccionador', array[6]),
  ('fases_llunars', array[1, 3, 5, 10, 20]),
  ('pluges_estels', array[1, 3, 5, 10, 20]),
  ('conjuncions', array[1, 3, 5, 10]),
  ('superllunes', array[1, 3, 5]),
  ('eclipsis_llunars', array[1, 3, 5]),
  ('eclipsis_solars', array[1, 3, 5])
) as f(codi, objectius)
cross join lateral unnest(f.objectius) with ordinality as u(objectiu, ordinalitat);

insert into public.colleccio_trofeus_fenomens (fenomen_codi) values
  ('alpha-capricornids'), ('draconids'), ('eta-aquariids'), ('geminids'),
  ('leonids'), ('lirids'), ('northern-taurids'), ('orionids'), ('perseids'),
  ('quadrantids'), ('southern-delta-aquariids'), ('southern-taurids'), ('ursids'),
  ('conjuncio-lluna-jupiter'), ('conjuncio-lluna-mart'), ('conjuncio-lluna-venus'),
  ('conjuncio-mart-jupiter'), ('eclipsi-lunar-penumbral'), ('eclipsi-solar-total'),
  ('lluna-nova'), ('lluna-plena'), ('superlluna-plena');

-- ADR-0013: accés per l'API; cap política d'accés directe a PostgREST.
alter table public.families_trofeus enable row level security;
alter table public.nivells_trofeus enable row level security;
alter table public.trofeus_assolits enable row level security;
alter table public.colleccio_trofeus_fenomens enable row level security;
