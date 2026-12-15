# ADR-0042: Contingut extern de Mobilicat sense traducció automàtica

**Estat:** Substituïda en part per l'ADR-0045 · **Data:** 2026-11-30 · TG-279

## Context

Talaia ofereix l'app en català, castellà i anglès i consulta les alternatives de ruta de
Mobilicat per mostrar com arribar a un punt. El client actual conserva els totals i un resum
dels trams: modes, noms de línia i operador. L'app tradueix les etiquetes dels modes coneguts;
els noms i identificadors de línies i operadors es conserven tal com arriben. El contracte de
Mobilicat també preveu avisos de transport públic en l'idioma de l'operador, però Talaia no els
conserva ni els mostra ([contracte](../serveis-externs.md#consumim-de-mobilicat-rutes-sostenibles)).

TG-280 planteja un traductor de contingut extern amb memòria cau. Ara com ara no hi ha text
lliure de Mobilicat que Talaia mostri i que justifiqui incorporar-lo. Traduir automàticament
avisos podria alterar noms de línies o parades, i requereix gestionar un servei extern, la
memòria cau i les fallades. Tampoc no està confirmat quin format tenen els avisos ni si
Mobilicat exposa codis d'efecte interpretables.

## Decisió

- Es manté la integració actual: no es mostren els avisos de Mobilicat i no es descarten rutes
  només perquè en puguin tenir. No s'incorpora un traductor automàtic ni una memòria cau de
  traduccions per a aquest contingut.
- Es conserven els noms i identificadors de línies i operadors; els modes coneguts es
  presenten amb les etiquetes pròpies traduïdes de l'app.
- S'ha consultat Mobilicat sobre el format dels avisos, els possibles codis o valors
  identificables i el tractament dels trams sense servei. La resposta queda pendent.
- A TG-280 es revisarà la resposta: si els avisos disposen de codis o valors fiables i
  documentats que es puguin obtenir amb poc esforç, es podran mostrar etiquetes breus pròpies
  en els tres idiomes. Si només hi ha text lliure, no hi ha resposta a temps o la integració
  és desproporcionada, es mantindrà el comportament actual. No es pressuposa cap canvi del
  contracte de Mobilicat ni que una etiqueta expliqui tots els detalls de l'avís.

## Conseqüències

- Una incidència rellevant d'una ruta pot no ser comunicada per Talaia. No es pot assumir que
  una ruta mostrada estigui lliure d'incidències ni que el planificador descarti tots els
  trams afectats; això últim s'ha preguntat a Mobilicat. La navegació s'obre al mapa del mòbil.
- Es descarten tant el filtratge indiscriminat de qualsevol ruta amb avís, que podria eliminar
  alternatives útils, com un indicador genèric sense més informació sobre l'avís.
- TG-280 dependrà del format i la resposta de Mobilicat; no cal implementar un traductor amb
  memòria cau només per complir la descripció inicial de la tasca. La conclusió es documentarà
  quan es conegui la resposta.
