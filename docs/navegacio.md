# Navegació de l'app: estudi i estructura

Estudi de la TG-313 (troballa 28 de les proves d'usabilitat del Sprint 2) i decisió a l'[ADR-0043](decisions/0043-navegacio-app.md). Fet sobre `snapshot` a `e6643f3` (30/11/2026) i el full «Troballes i decisions» de les proves d'usabilitat (Drive, carpeta «Tests guerrilla»).

**Com és cada pantalla:** el redisseny d'aquesta estructura, amb l'estudi d'UI/UX i les pantalles a Figma, és a [`redisseny/`](redisseny/README.md).

**Per a l'equip:** si afegiu una pantalla o un botó que porta a un altre lloc, mireu primer la [taula d'on va cada cosa](#on-va-cada-funcionalitat-del-sprint-3) i el [vocabulari](#vocabulari). Si la funcionalitat no hi cap, pregunteu abans de decidir-ho.

## Per què

Les troballes més repetides de les proves no són d'una pantalla concreta, sinó de com s'hi arriba:

| Troballa | Què va passar | Respostes |
|---|---|---|
| 2 | L'accés al mapa des d'Explora passava desapercebut; dues persones van necessitar ajuda | R5, R6, R7 |
| 21 | No va trobar el mapa, va tocar un lloc qualsevol i va creure que havia creat un punt. **Tasca no completada** | R3 (R5 ho confirma) |
| 22 | Tres persones van necessitar ajuda per trobar els plans, que només són a Perfil | R3, R4, R5 |
| 25 | Costa trobar on es crea una alerta i com es desactiva | R4, R5 |
| 26 | No troben on es guarden els favorits | R4, R5 |
| 24 i 28 | Demanen què han de fer a cada pantalla; costa entendre per a què serveix cada una i com passar d'una funcionalitat a una altra | R3, R4, R5 |

Algunes ja tenen tasca (TG-278, TG-297, TG-305, TG-296). Aquest estudi mira el conjunt perquè les correccions no s'encavalquin. També fixa on van les deu funcionalitats que entren al Sprint 3, perquè no tornin a amagar-se.

## Com és avui

```mermaid
flowchart TB
  subgraph barra["Barra inferior"]
    E["Explora · «Què vols veure?»"]
    C[Calendari]
    A[Alertes]
    P[Perfil]
  end
  E -->|Troba el millor lloc| R1[Mapa amb rànquing]
  E -->|Mostra tots els punts al mapa| M[Mapa]
  M -->|toca un punt| F
  M -->|toca qualsevol lloc| L["Targeta del lloc: només l'índex d'ara"]
  R1 --> F["Fitxa del punt (sense barra)"]
  C --> EV[Fenomen] -->|On veure-ho| R2[Mapa amb rànquing]
  R2 --> F
  F -->|Crea un pla| PN["Nou pla (no rep el fenomen)"]
  P --> PL["Els meus plans (sense barra)"] --> PE[Edita el pla]
  P --> FA["Punts favorits (sense barra)"] --> F
  P --> MP["El meu perfil (sense barra)"]
  A --> NA[Nova alerta]
```

Hi ha 19 pantalles i 4 pestanyes. Els camins de les accions principals, comptant els tocs des que s'obre l'app (a Explora), amb sessió i ubicació:

| Acció | Camí | Tocs |
|---|---|---|
| Veure el mapa | Explora → «Mostra tots els punts al mapa» | 1, però no es troba (troballes 2 i 21) |
| Crear un pla | Explora → «Troba el millor lloc» → punt → «Crea un pla» → «Desa el pla» | 4 |
| Crear un pla per a un fenomen | Calendari → fenomen → «On veure-ho» → punt → «Crea un pla» → tornar a triar el fenomen (2) → «Desa el pla» | 8 |
| Trobar els meus plans | Perfil → «Els meus plans» | 2, però no es troba (troballa 22) |
| Consultar un lloc qualsevol | Explora → «Mostra tots els punts al mapa» → tocar el mapa → «Calcula l'índex aquí» | 3, i només surt l'hora d'ara |
| Crear una alerta | Alertes → «Nova alerta» → «Crea l'alerta» | 3 |

## Què falla

**1. El mapa no és un lloc, és un mode d'Explora.** El mapa de tots els punts és la ruta `(explora)/recomanacions` sense paràmetres, i el mateix component (`MapScreen`) fa de rànquing a Explora i a Calendari. Qui busca «el mapa» no el troba a la barra (troballes 2 i 21). Ho resol la TG-278.

**2. Les coses de l'usuari són al calaix del compte.** Perfil barreja tres coses en una sola llista: el que has desat (plans, favorits), els ajustos (idioma, mode nit) i el compte (dades, tancar la sessió). Els plans, els favorits i «El meu perfil» només s'obren des d'aquí (`useProfileViewModel.ts:103,186,191`) i es mostren a la pila arrel, sense la barra inferior (troballes 22 i 26).

**3. No hi ha un marc que digui on ets.** Hi ha quatre botons d'enrere diferents: `BackButton`, el de `MapScreen`, el de `EventDetailScreen` i el de `NewAlertScreen`. Només el de l'esdeveniment torna a la pestanya si no hi ha historial (`useEventDetailViewModel.ts:26`). La barra inferior hi és o no segons la ruta, no segons el tipus de pantalla: Calendari → rànquing (amb barra) → punt (sense) → pla (sense). Els títols tampoc no segueixen cap patró: el formulari nou diu «Nou pla» a dalt i «Pla d'observació» a sota, i el d'editar, «Pla d'observació» a dalt i «Edita el pla» a sota.

**4. Atzucacs i context perdut.**
- La targeta d'un lloc del mapa només té «Calcula l'índex aquí» i tancar. No ofereix la previsió, ni desar-lo, ni fer-hi res més (ho resolen la TG-310 i la TG-311).
- La fitxa d'un punt rep només l'`id`: la nit o el fenomen des d'on s'hi arriba es perden, i la fitxa sempre ensenya aquesta nit (troballa 19, en part).
- «Crea un pla» no passa el fenomen al pla, tot i que `pla/nou` ja accepta `esdevenimentId` (`app/pla/nou.tsx:10`).
- En desar un pla es torna a la fitxa sense cap accés al pla.
- Hi ha estats buits sense cap acció: els favorits i els plans passats.

**5. Un mateix gest vol dir coses diferents.** Al mapa, tocar un lloc el consulta, però si «A prop meu» no té la ubicació, el mateix toc tria d'on surts (`useMapViewModel.ts:173-203`). A més, «Tria un punt al mapa» fa servir «punt» per a qualsevol lloc, i per això sembla que se'n crea un (troballes 16 i 21). La TG-305 en fa la part del mapa.

**6. Soroll i noms que no coincideixen.** Explora ensenya set objectius, quatre d'ells desactivats amb «Aviat». Hi ha tres noms per al lloc d'on surts i, segons la pantalla, «punt», «lloc» i «zona» per a coses diferents. També se'n diu «Perfil» de la pestanya i «El meu perfil» d'una fila de dins, i «calendari» tant de la pestanya de fenòmens com del calendari del mòbil. Al Sprint 3, a més, «On veure-ho», «On veure-la» i «On mirar» farien tres coses diferents.

**7. El Sprint 3 hi afegeix deu entrades.** Constel·lacions, fitxa d'una constel·lació, vista AR, registre i historial d'observacions, trofeus, xat i codi d'un pla, miradors, proposar un punt i comparar punts. Sense decidir on va cada una, el problema 2 es multiplica.

## Estructura proposada

Quatre pestanyes, i cadascuna té una sola feina, que es diu al subtítol de la pantalla (troballa 24):

| Pestanya | Feina | Hi ha |
|---|---|---|
| **Explora** | «On i quan mirar el cel» | «Què vols veure?» amb només els objectius disponibles, «Els teus plans» si en tens (TG-297) |
| **Mapa** | «Punts, miradors i qualsevol lloc» (encara sense subtítol a l'app, vegeu `redisseny/README.md`) | Fenomen (HU47), «A prop meu», tocar un punt → fitxa, tocar qualsevol lloc → full del lloc (TG-310) |
| **Calendari** | «Què passa al cel» | Fenòmens del mes; cada fenomen → «On veure-ho» i «Apunta al cel» (AR) |
| **Perfil** | «El que has desat i el teu compte» | Dos grups; cada fila obre una pantalla de la pila arrel que ensenya la barra inferior (`StackTabBar`): **El que has desat** (Els meus plans, Alertes, Els meus favorits, Els meus miradors, Observacions i trofeus) i **Compte i preferències** (Dades del compte, Idioma, Mode nit, Tutorial, Privacitat i condicions, Tanca la sessió) |

```mermaid
flowchart TB
  subgraph barra["Barra inferior"]
    E["Explora · on i quan anar"]
    M["Mapa · punts, miradors i qualsevol lloc"]
    C["Calendari · què passa al cel"]
    P["Perfil · el que has desat i el compte"]
  end
  E -->|Troba el millor lloc| R[Rànquing]
  E -->|Els teus plans| PL
  M -->|toca un punt| F
  M -->|toca qualsevol lloc| L["Full del lloc: previsió, desa com a mirador, proposa'l"]
  R --> F["Fitxa del punt (rep la nit i el fenomen)"]
  C --> EV[Fenomen] -->|On veure-ho| R
  EV -->|Apunta al cel| AR[Vista AR]
  F -->|Crea un pla, amb el fenomen| PN[Nou pla] -->|desat| PE
  P --> PL[Els meus plans] --> PE[El pla: xat i codi]
  P --> AL[Alertes] --> NA[Nova alerta]
  P --> FV[Els meus favorits] --> F
  P --> MI[Els meus miradors] --> M
  P --> OB[Observacions i trofeus]
```

### Regles de navegació

1. **Una feina per pestanya**, dita al subtítol. Si una pantalla nova no encaixa en cap feina, primer es parla.
2. **Una sola manera de tornar, que diu on torna.** El `BackButton` va a dalt a l'esquerra i porta el títol de la pantalla anterior («‹ Resultats», «‹ Perfil»). L'etiqueta d'accessibilitat és «Enrere, Resultats». Si no hi ha historial (s'hi ha arribat per una notificació o un enllaç), torna a l'inici de la pestanya i en diu el nom.
3. **La barra inferior hi és a totes les pantalles de consulta**, també a les llistes del Perfil i a les fitxes d'un punt i d'un pla, amb la pestanya d'on es ve marcada. Només desapareix a les tasques: els formularis de crear i editar, la vista AR, el primer cop i l'inici de sessió. La barra és pròpia (ADR-0037), i les fitxes de la pila arrel la pinten sense compartir rutes.
4. **Capçalera de segon nivell:** l'enrere i el títol del lloc on ets, que és el mateix text que el del botó o la fila que l'ha obert. Un sol títol per pantalla.
5. **Cap atzucac.** Cada resultat ofereix el pas següent: el lloc → la previsió o desar-lo, la fitxa → un pla, un pla desat → obrir-lo, una llista buida → on aconseguir-ne.
6. **El context passa a la pantalla següent.** La nit, l'hora i el fenomen triats arriben a la fitxa i al pla.
7. **Un gest, un significat.** Tocar el mapa consulta aquell lloc. Per a qualsevol altra cosa (triar d'on surts), un mode explícit amb el seu botó per acabar.
8. **No surt res que encara no funciona.** Les opcions «Aviat» s'amaguen fins que funcionen.
9. **Un nom per concepte**, el del [vocabulari](#vocabulari), igual a ca/es/en.
10. **Consultar i fer, dos gestos.** Consultar entra per la dreta i es torna amb l'enrere. Una tasca (un pla, una alerta, registrar, Apunta al cel) puja des de baix, es tanca amb ✕ i s'acaba amb un botó.
11. **Res només amb un gest.** Arrossegar un full o tocar el mapa tenen sempre un botó o una pista al costat («Llista», «Toca una hora…»).

### On va cada funcionalitat del Sprint 3

| Funcionalitat | S'hi entra des de | Tasca |
|---|---|---|
| Mapa a la barra, Alertes dins del Perfil | Barra inferior; Perfil → El que has desat | TG-278 |
| Fenomen del mapa (HU47) | A dalt de la pestanya Mapa | TG-274 |
| Full d'un lloc qualsevol (HU52) | Mapa → tocar qualsevol lloc | TG-310 |
| Desa com a mirador (HU51) | Full d’un lloc triat al mapa | TG-311 |
| Els meus miradors (HU51) | Perfil → El que has desat, al costat d'«Els meus favorits» | TG-312 |
| Proposar un punt (HU28) | Full del lloc → «Proposa'l com a punt» | TG-215 |
| Constel·lacions d'aquesta nit (HU32) | Explora → targeta «Constel·lacions» | TG-210 |
| Fitxa d'una constel·lació (HU33, HU34) | Llista de constel·lacions; «On veure-la» → rànquing | TG-211, TG-213 |
| Vista AR (HU46) | Fitxa del fenomen i de la constel·lació → «Apunta al cel» | TG-246, TG-247 |
| Registrar una observació (HU21) | Fitxa del punt, historial d'observacions («Afegeix una observació») i un pla acabat (des de l'edició en mode lectura) | TG-201, TG-203 |
| Historial d'observacions i trofeus (HU22, HU44) | Perfil → El que has desat → Observacions i trofeus | TG-203, TG-207 |
| Comparar punts (HU03) | Pestanya Mapa, sense rànquing ni cap punt triat al mapa → triar 2–4 punts (`/mapa/comparacio`) | TG-197 |
| Fotos d'un punt (HU30, HU31) | Fitxa del punt | TG-217, TG-219 |
| Xat i codi d'un pla (HU50) | El pla (Els meus plans → pla); «Uneix-te amb un codi» a Els meus plans | TG-303, TG-304 |
| Plans des d'Explora | Explora → «Els teus plans» | TG-297 |
| Tutorial (HU49) | La primera vegada; Perfil → Tutorial | TG-299 a TG-301 |

### Vocabulari

| Concepte | Es diu | No es diu |
|---|---|---|
| Un dels llocs del catàleg, publicat | **punt** (d'observació) | lloc, mirador |
| Un punt que has marcat amb el cor | **favorit** («Els meus favorits») | mirador, punt desat |
| Qualsevol lloc tocat al mapa | **lloc** («Consulta aquest lloc») | punt («Tria un punt al mapa», «Punt triat al mapa») |
| Un lloc que has desat tu, amb un nom (HU51) | **mirador** («Els meus miradors») | favorit, punt desat |
| D'on surts | **d'on surts** | «Des d'on ets», «On ets ara», «Punt de sortida» |
| Una sortida planificada | **pla**; «sortida» només és l'hora de sortir | — |
| El que passa al cel | **fenomen** | esdeveniment (a la interfície) |
| El que configures perquè t'avisin | **alerta**; el missatge que reps és un **avís** | — |
| El número de visibilitat | **índex**, sempre amb l'escala (73/100) | — |
| Millors punts per a un fenomen o una constel·lació | **On veure-ho** / **On veure-la** | — |
| La vista amb la càmera | **Apunta al cel** | On mirar |
| Les dades i la baixa del compte | **Dades del compte** | El meu perfil |
| El calendari del telèfon | **calendari del mòbil** | el meu calendari |
| Tornar | **Enrere** | «Torna al perfil», «Torna al calendari»… |

## Qui fa què

| Canvi | Tasca | Qui | Quan |
|---|---|---|---|
| Mapa a la barra, Alertes dins del Perfil | TG-278 | Martina | fins al 01/12 |
| Favorit visible a la fitxa | TG-296 | Vinyet | 02–03/12 |
| Tocar el mapa consulta un lloc; punts i llocs es distingeixen | TG-305 | Vinyet | 03–04/12 |
| Un sol enrere amb el nom del destí, capçaleres iguals, plans, miradors i dades del compte a la pila arrel amb la barra inferior, i la barra inferior a les fitxes del punt i del pla | TG-314 | Joan | 03–04/12 |
| El context passa a la fitxa i al pla, sortides després de desar, estats buits amb acció, sense «Aviat», vocabulari a ca/es/en | TG-315 | Joan | 05–07/12 |
| Full del lloc, sense atzucac al mapa | TG-310 | Joan | 07/12 |
| Plans des d'Explora | TG-297 | Vinyet | 09–10/12 |
| Tutorial sobre la navegació nova | TG-299 a TG-301 | Joan | 10–14/12 |
| Prova amb usuaris de les sis accions de dalt, comptant tocs i ajudes | TG-283 | Vinyet | 11–14/12 |

Les troballes 25 (alertes) i 26 (favorits) no tenien tasca. Amb aquesta estructura, la 26 la cobreix l’accés als favorits des del Perfil, i la 25, la TG-318 (Martina): les alertes es troben al Perfil, i la frase amb buits n'explica els paràmetres.

## Com es comprova

A la prova amb usuaris del Sprint 3 (TG-283), les mateixes accions de la taula de dalt, comptant els tocs i les ajudes que calen. Els objectius són els de [`redisseny/estudi.md`](redisseny/estudi.md#5-les-pantalles), que és on apunta el README del redisseny.

Les alertes deixen de ser una pestanya i el mapa, que es fa servir més, en guanya una. Crear una alerta no costa més: la campana de la capçalera d'Explora obre les alertes (TG-316, que va substituir el botó «Crea una alerta» de la TG-278), i des del Perfil són 4 tocs.

## Fora d'aquest sprint

- **Ajuntar Explora i Mapa en una sola pantalla**, amb el formulari com a full sobre el mapa. Seria la versió més simple, però canvia les pantalles de la HU47, la HU51 i la HU52 mentre s'estan fent, a dues setmanes de la release.
- **Crear una alerta a partir d'una cerca**, amb els camps omplerts. Des de la fitxa del fenomen sí que hi entra: «Avisa'm si serà bona nit» (TG-317) obre Nova alerta amb l'objectiu omplert (TG-318).
- **Cerca de punts per nom al mapa.** Ara només és al full de triar el punt d'un pla.

**Trobat de passada:** el permís de notificacions no es demanava enlloc, i sense haver-lo donat abans una alerta no avisava mai. L'arregla la Martina com a correcció de la TG-152 ([#212](https://github.com/pes2627q1-22-gei-upc/talaia/pull/212)).
