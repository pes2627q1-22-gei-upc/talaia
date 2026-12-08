# ADR-0046: Ubicació recomanada per als esdeveniments d'Aprop

**Estat:** Proposada · **Data:** 2026-12-07 · TG-281 · Proposa substituir parcialment l'[ADR-0026](0026-contracte-esdeveniments-aprop.md)

## Context

El llistat del calendari assignava Àger a tots els esdeveniments. Aprop ha demanat una
ubicació recomanada per als esdeveniments propers en el camp existent. El worker calcula
índexs horaris per punt i objectiu; la cobertura depèn de la previsió disponible.

## Decisió

El llistat retorna el punt publicat amb l'índex horari positiu més alt de la finestra
d'observació, amb nom i coordenades. Els empats es resolen pel slug del punt. La
pluja utilitza `pluja_estels`, els eclipsis solars i lunars `eclipsi`, i les fases lunars,
superllunes i conjuncions `cel_estrellat` com a aproximació. Les pluges llargues en curs
utilitzen la pròxima nit; els esdeveniments amb horari conegut, les hores de l'esdeveniment.
Aprop ha indicat que actualitzarà els esdeveniments diàriament. En una pluja llarga en curs,
la pròxima nit permet actualitzar la ubicació per a l'observació més immediata; l'app pot
utilitzar la nit del màxim perquè respon a una necessitat diferent.

Si no hi ha índex positiu o la consulta d'índexs falla, es conserva la ubicació general
d'Àger. El detall de l'esdeveniment i el selector d'observacions mantenen la ubicació
general. El punt de referència continua protegit i no es modifica el format del contracte.
No s'estableix cap llindar mínim positiu: l'índex de pluja incorpora la seva intensitat i
una pluja feble pot tenir un valor baix fins i tot amb condicions ideals. Un valor positiu
permet comparar els punts disponibles, però no garanteix bones condicions d'observació.

## Conseqüències

La recomanació correspon a una hora de la finestra que no s'exposa; no assegura bones
condicions tota la nit. El cel estrellat no mesura específicament la visibilitat de la Lluna
ni de les conjuncions; amb pluges simultànies, l'índex pot representar la més favorable.
Dos esdeveniments poden compartir ubicació. El càlcul depèn de la migració i del worker per
objectiu (ADR-0041); la consulta i la reserva no creen vincles persistents amb els punts.
