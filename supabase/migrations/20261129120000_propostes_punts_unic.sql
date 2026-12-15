-- TG-214 (HU28): un usuari no pot tenir dues propostes pendents amb el mateix nom (sense mirar
-- majúscules). És la protecció a la base de dades contra un doble toc a «Proposa»: l'API ja ho
-- comprova en una transacció, i si l'índex salta respon 409 `proposal_already_exists`.
--
-- Només compta mentre són `PENDENT`: un punt aprovat o rebutjat ja no bloqueja el nom, i els punts
-- oficials no tenen creador (els `null` no xoquen mai en un índex únic).

create unique index punts_propostes_pendents_nom_key
  on public.punts_observacio (creador_id, lower(nom))
  where estat = 'PENDENT';
