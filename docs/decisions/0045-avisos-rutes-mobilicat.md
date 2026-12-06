# ADR-0045: Efectes dels avisos de rutes de Mobilicat

**Estat:** Proposada · **Data:** 2026-12-06 · TG-280 · Substitueix en part l'[ADR-0042](0042-traduccio-contingut-mobilicat.md)

## Context

L'ADR-0042 mantenia els avisos de Mobilicat fora de la resposta mentre se'n desconeixia el
format. Mobilicat ha confirmat que envia avisos dels operadors sense traduir-los i que cada
avís pot portar un efecte estructurat. En els exemples facilitats, un efecte pot ser
`UNKNOWN_EFFECT` i l'idioma indicat pot no coincidir amb el text. Els avisos poden contenir
detalls addicionals que no es poden deduir de l'efecte.

Segons Mobilicat, el planificador no filtra directament per les alertes: depèn que els
operadors actualitzin també les dades de puntualitat. El proveïdor ha comunicat que `/routes`
és accessible; algunes rutes s'han observat a l'app, però les causes de tots els retorns a
Maps i la resposta amb avisos en viu no s'han verificat.

## Decisió

- L'API exposa els efectes únics dels avisos a `efectesAvisos` de cada tram, preservant l'ordre.
  Un efecte absent, invàlid o desconegut d'un objecte d'avís passa a `UNKNOWN_EFFECT`.
  Una llista buida no garanteix absència d'incidències; el camp s'omet si la informació no
  és interpretable. Les alertes defectuoses no han d'invalidar una ruta vàlida.
- L'app disposa d'etiquetes en català, castellà i anglès per als codis. La presentació a la
  pantalla de rutes es fa en una tasca coordinada amb la responsable de la interfície.
- No s'exposen els textos, les causes, la severitat ni les URL dels avisos; no s'incorpora
  traducció automàtica ni memòria cau. No es descarten rutes pel fet de tenir avisos.

## Conseqüències

- Una etiqueta és una indicació general: no explica necessàriament quina parada o tram està
  afectat ni els detalls de la incidència. `UNKNOWN_EFFECT` no equival a absència d'efecte.
- No s'ha de donar per segur un trajecte només perquè no hi hagi avisos o perquè el
  planificador l'hagi proposat. La disponibilitat depèn també de la informació dels operadors.
- La resposta afegeix un camp opcional compatible amb els clients anteriors; els clients nous
  han de tolerar-ne l'absència mentre convisquin versions. Les comprovacions específiques
  contra el servei real i el possible feedback queden per després de la implementació.
