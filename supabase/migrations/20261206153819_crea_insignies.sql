-- TG-275: nova família de progrés i catàleg privat d'insígnies descobribles.
insert into public.families_trofeus (codi, textos, icona, tipus_fenomen_codi)
values (
  'mesos_any',
  jsonb_build_object(
    'ca', jsonb_build_object('nom', 'Un cel per a cada mes', 'descripcio', 'Registra observacions en mesos diferents de l’any.'),
    'es', jsonb_build_object('nom', 'Un cielo para cada mes', 'descripcio', 'Registra observaciones en meses diferentes del año.'),
    'en', jsonb_build_object('nom', 'A Sky for Every Month', 'descripcio', 'Record observations in different months of the year.')
  ),
  'calendari', null
);

insert into public.nivells_trofeus (familia_codi, nivell, objectiu)
values ('mesos_any', 1, 1), ('mesos_any', 2, 3), ('mesos_any', 3, 6),
       ('mesos_any', 4, 9), ('mesos_any', 5, 12);

create table public.insignies (
  codi text primary key check (codi ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  textos jsonb not null check (jsonb_typeof(textos) = 'object' and textos ?& array['ca', 'es', 'en']),
  icona text not null check (icona ~ '^[a-z0-9]+(_[a-z0-9]+)*$')
);

-- L'any només identifica les edicions de la insígnia anual. NULLS NOT DISTINCT
-- evita repetir una insígnia ordinària i permet una concessió per any de l'anual.
create table public.insignies_assolides (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfils(id) on delete cascade,
  insignia_codi text not null references public.insignies(codi) on delete restrict,
  any_edicio smallint,
  assolida_el timestamptz not null default now(),
  constraint insignies_assolides_edicio_check check (
    (insignia_codi = 'any_sota_estrelles' and any_edicio is not null and any_edicio between 1 and 9999)
    or (insignia_codi <> 'any_sota_estrelles' and any_edicio is null)
  ),
  constraint insignies_assolides_unica unique nulls not distinct (perfil_id, insignia_codi, any_edicio)
);

alter table public.insignies enable row level security;
alter table public.insignies_assolides enable row level security;

-- Textos aprovats; les icones són identificadors pendents de TG-207.
insert into public.insignies (codi, icona, textos)
select codi, icona, jsonb_build_object(
  'ca', jsonb_build_object('nom', nom_ca, 'descripcio', desc_ca),
  'es', jsonb_build_object('nom', nom_es, 'descripcio', desc_es),
  'en', jsonb_build_object('nom', nom_en, 'descripcio', desc_en)
)
from (values
  ('gran_nit', 'nit', 'Una gran nit', 'Has registrat observacions en tres punts diferents durant una mateixa nit.', 'Una gran noche', 'Has registrado observaciones en tres puntos diferentes durante una misma noche.', 'One Great Night', 'You recorded observations at three different locations in a single night.'),
  ('marato_astronomica', 'estels', 'Marató astronòmica', 'Has registrat observacions de tres esdeveniments diferents durant una mateixa nit.', 'Maratón astronómica', 'Has registrado observaciones de tres eventos diferentes durante una misma noche.', 'Astronomy Marathon', 'You recorded observations of three different events in a single night.'),
  ('quatre_estacions', 'estacions', 'Les quatre estacions', 'Has registrat observacions a la primavera, l’estiu, la tardor i l’hivern.', 'Las cuatro estaciones', 'Has registrado observaciones en primavera, verano, otoño e invierno.', 'The Four Seasons', 'You recorded observations in spring, summer, autumn and winter.'),
  ('volta_sol', 'sol', 'Una volta al Sol', 'Has registrat una observació almenys un any després de la primera.', 'Una vuelta al Sol', 'Has registrado una observación al menos un año después de la primera.', 'A Trip Around the Sun', 'You recorded an observation at least one year after your first.'),
  ('cel_no_descansa', 'calendari', 'El cel no descansa', 'Has registrat almenys una observació cada mes durant dotze mesos consecutius.', 'El cielo no descansa', 'Has registrado al menos una observación al mes durante doce meses consecutivos.', 'The Sky Never Sleeps', 'You recorded at least one observation every month for twelve consecutive months.'),
  ('any_sota_estrelles', 'calendari', 'Un any sota les estrelles', 'Has registrat almenys una observació en cadascun dels mesos d’un mateix any.', 'Un año bajo las estrellas', 'Has registrado al menos una observación en cada uno de los meses de un mismo año.', 'A Year Under the Stars', 'You recorded at least one observation in every month of the same year.'),
  ('tres_pluges', 'estel_fugac', 'Tres pluges, tres desitjos', 'Has registrat observacions de tres pluges d’estels diferents.', 'Tres lluvias, tres deseos', 'Has registrado observaciones de tres lluvias de estrellas diferentes.', 'Three Showers, Three Wishes', 'You recorded observations of three different meteor showers.'),
  ('perseids', 'estel_fugac', 'Nit de Perseids', 'Has registrat una observació de les Perseides.', 'Noche de Perseidas', 'Has registrado una observación de las Perseidas.', 'Perseid Night', 'You recorded an observation of the Perseids.'),
  ('dues_cares_lluna', 'lluna', 'Les dues cares de la Lluna', 'Has registrat una observació de lluna plena i una altra de lluna nova.', 'Las dos caras de la Luna', 'Has registrado una observación de luna llena y otra de luna nueva.', 'Two Sides of the Moon', 'You recorded an observation of a full moon and another of a new moon.'),
  ('doble_eclipsi', 'eclipsi', 'Doble eclipsi', 'Has registrat observacions d’un eclipsi solar i d’un eclipsi lunar.', 'Doble eclipse', 'Has registrado observaciones de un eclipse solar y de un eclipse lunar.', 'Double Eclipse', 'You recorded observations of a solar eclipse and a lunar eclipse.'),
  ('seguint_rastre', 'rastre', 'Seguint el rastre', 'Has registrat observacions del mateix fenomen en tres anys diferents.', 'Tras la pista', 'Has registrado observaciones del mismo fenómeno en tres años diferentes.', 'Following the Trail', 'You recorded observations of the same phenomenon in three different years.'),
  ('cap_any', 'estrelles', 'Cap d’Any sota les estrelles', 'Has registrat una observació durant la nit de Cap d’Any.', 'Fin de Año bajo las estrellas', 'Has registrado una observación durante la noche de Fin de Año.', 'New Year Under the Stars', 'You recorded an observation on New Year’s Eve.'),
  ('primera_pluja', 'estel_fugac', 'Demana un desig', 'Has registrat la teva primera observació d’una pluja d’estels.', 'Pide un deseo', 'Has registrado tu primera observación de una lluvia de estrellas.', 'Make a Wish', 'You recorded your first meteor shower observation.'),
  ('primera_fase_llunar', 'lluna', 'La Lluna canvia', 'Has registrat la teva primera observació d’una fase lunar.', 'La Luna cambia', 'Has registrado tu primera observación de una fase lunar.', 'The Changing Moon', 'You recorded your first observation of a lunar phase.'),
  ('primera_conjuncio', 'conjuncio', 'Trobada celeste', 'Has registrat la teva primera observació d’una conjunció.', 'Encuentro celeste', 'Has registrado tu primera observación de una conjunción.', 'Celestial Encounter', 'You recorded your first observation of a conjunction.'),
  ('primera_superlluna', 'superlluna', 'Una Lluna ben gran', 'Has registrat la teva primera observació d’una superlluna.', 'Una Luna bien grande', 'Has registrado tu primera observación de una superluna.', 'A Great Big Moon', 'You recorded your first supermoon observation.'),
  ('primer_eclipsi_llunar', 'eclipsi_llunar', 'L’ombra de la Terra', 'Has registrat la teva primera observació d’un eclipsi lunar.', 'La sombra de la Tierra', 'Has registrado tu primera observación de un eclipse lunar.', 'Earth’s Shadow', 'You recorded your first lunar eclipse observation.'),
  ('primer_eclipsi_solar', 'eclipsi_solar', 'El Sol i la Lluna', 'Has registrat la teva primera observació d’un eclipsi solar.', 'El Sol y la Luna', 'Has registrado tu primera observación de un eclipse solar.', 'The Sun and the Moon', 'You recorded your first solar eclipse observation.'),
  ('primer_vol', 'coet', 'Primer vol', 'Has registrat una observació la nit del 12 d’abril, Dia Internacional dels Vols Espacials Tripulats.', 'Primer vuelo', 'Has registrado una observación la noche del 12 de abril, Día Internacional de los Vuelos Espaciales Tripulados.', 'First Flight', 'You recorded an observation on the night of April 12, the International Day of Human Space Flight.'),
  ('visitants_espai', 'asteroide', 'Visitants de l’espai', 'Has registrat una observació la nit del 30 de juny, Dia Internacional dels Asteroides.', 'Visitantes del espacio', 'Has registrado una observación la noche del 30 de junio, Día Internacional de los Asteroides.', 'Visitors from Space', 'You recorded an observation on the night of June 30, International Asteroid Day.'),
  ('petit_pas', 'lluna', 'Un petit pas', 'Has registrat una observació la nit del 20 de juliol, aniversari del primer aterratge tripulat a la Lluna.', 'Un pequeño paso', 'Has registrado una observación la noche del 20 de julio, aniversario del primer alunizaje tripulado.', 'One Small Step', 'You recorded an observation on the night of July 20, the anniversary of the first crewed Moon landing.'),
  ('setmana_espai', 'estrelles', 'Setmana entre estrelles', 'Has registrat una observació durant la Setmana Mundial de l’Espai, del 4 al 10 d’octubre.', 'Semana entre estrellas', 'Has registrado una observación durante la Semana Mundial del Espacio, del 4 al 10 de octubre.', 'A Week Among the Stars', 'You recorded an observation during World Space Week, from October 4 to 10.')
) as dades(codi, icona, nom_ca, desc_ca, nom_es, desc_es, nom_en, desc_en);
