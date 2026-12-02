# ADR-0044: Xat d'un pla amb codi d'invitació i consultes periòdiques

**Estat:** Proposada · **Data:** 2026-12-02 · TG-302

## Context

La HU50 (Sprint 3) permet compartir un pla. El creador en comparteix un codi d'invitació, qui el té
s'hi uneix, i els participants s'escriuen missatges. Els criteris demanen dues coses més: que es
guardi l'historial i que la pantalla del xat es refresqui sola cada pocs segons, sense temps real ni
notificacions. Només els participants veuen el pla i el xat, i un compte bloquejat no hi pot
escriure.

Avui els plans només els llegeix i els escriu l'API, amb el perfil del JWT. Les taules tenen RLS
activat i cap política, i PostgREST no hi pot entrar (ADR-0013). L'app tampoc no fa servir Supabase
directament per a dades d'usuari: tot passa per `services/api`.

## Decisió

**Consultes periòdiques a l'API, no temps real.**

- L'app demana els missatges nous cada 5 segons mentre la pantalla del xat es veu, i deixa de
  fer-ho quan es tanca o l'app passa a segon pla.
- La consulta porta el cursor de l'últim missatge que ja té (`data_creacio` i `id`), i l'API
  només retorna el que és posterior.
- Cada consulta es torna a programar quan acaba l'anterior, amb un `setTimeout` i no amb
  `setInterval`. Així, una resposta lenta no apila peticions.

**Opcions descartades:**

- **Supabase Realtime.** L'app hauria d'entrar a Supabase amb el seu JWT i caldrien polítiques de
  RLS per a cada taula. És un segon camí d'accés a les dades, a part de l'API, només per a una
  pantalla.
- **WebSockets o SSE a la nostra API.** Caldria mantenir connexions obertes darrere de Nginx a la
  VM, amb un sol procés d'API, i resoldre les reconnexions al mòbil. Per a un xat de poques
  persones que planifiquen una sortida, un retard de 5 segons no es nota.

**Dades** (migració `20261202150000_crea_xat_plans.sql`):

- **`plans.codi_invitacio`:**
  - 8 caràcters, sense els que es confonen en dictar-los (0/O, 1/I/L);
  - únic entre tots els plans;
  - l'API el genera la primera vegada que el creador comparteix el pla, i un pla que no es
    comparteix no en té.
- **`plans_participants (pla_id, perfil_id, data_unio)`:**
  - qui s'hi ha unit amb el codi;
  - el creador no hi és, perquè ja és `plans.perfil_id`.
- **`plans_missatges (id, pla_id, perfil_id, text, data_creacio)`:**
  - text d'1 a 1.000 caràcters, sense que pugui ser només espais;
  - índex per `(pla_id, data_creacio, id)`, que és l'ordre de l'historial i el cursor de les
    consultes.

**Esborrats:**

- Esborrar el pla esborra els participants i els missatges.
- Esborrar un compte (RGPD, TG-167) el treu de tots els plans i n'esborra els missatges. Els
  missatges dels altres participants es conserven.

**Regles d'accés.** Les aplica l'API amb el perfil del JWT. Les taules tenen RLS activat i cap
política, com la resta (ADR-0013).

- Pot llegir el pla, els participants i els missatges qui n'és el creador o hi participa. Per a
  qualsevol altre, el pla no existeix: 404, no 403, perquè no es pugui saber quins identificadors
  són plans.
- Pot escriure-hi missatges el mateix grup. Un compte bloquejat no hi arriba, perquè el
  middleware d'autenticació ja el rebutja a totes les rutes d'usuari (`account_blocked`).
- Pot unir-se a un pla qui en té el codi. Unir-se dues vegades no fa res, i el creador no s'hi
  pot unir com a participant.
- Només el creador pot veure el codi i editar o esborrar el pla. Els participants només el
  poden llegir.
- **Límits:**
  - 20 participants per pla, com el màxim de plans futurs;
  - una quota d'escriptura de missatges per perfil;
  - una quota d'intents d'unir-se amb un codi, perquè no es puguin endevinar.

## Conseqüències

- Els missatges arriben amb fins a 5 segons de retard, i no n'hi ha cap avís fora de la pantalla.
  És el que demana la HU50.
- Cada pantalla de xat oberta fa una petició cada 5 segons. Amb l'ús de l'assignatura, és molt
  per sota del que aguanta l'API, i quan no hi ha res nou la resposta és buida.
- No cal res nou a la infraestructura: ni Realtime, ni connexions obertes, ni canvis a Nginx.
- El codi fa d'invitació. Qui el té s'hi pot unir, de manera que el creador l'ha de compartir
  només amb qui vulgui. Si calgués, es podria regenerar perquè l'antic deixés de valer: és una
  columna, no una taula.
- Si més endavant cal temps real, el cursor de missatges és el mateix que faria servir un canal
  de Realtime o SSE: l'app només canviaria com s'assabenta que hi ha missatges nous.
