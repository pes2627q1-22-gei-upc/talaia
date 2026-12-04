# Redisseny de la UI i la UX

Estudi i proposta de la TG-313. **Com s'implementa, tasca per tasca: [README.md](README.md).** Continua [`navegacio.md`](../navegacio.md) i l'[ADR-0043](../decisions/0043-navegacio-app.md): allà es decideix l'estructura, i aquí com és cada pantalla. Data: 01/12/2026.

**El disseny és al Figma de mockups**, en dues pàgines noves. La pàgina «Mockups» (Inception 2) no s'ha tocat.

- [Redisseny · Estudi](https://www.figma.com/design/PlPp0IGFIgROtXQMvNrNyE?node-id=112-495): aquest document en taulers.
- [Redisseny · Pantalles](https://www.figma.com/design/PlPp0IGFIgROtXQMvNrNyE?node-id=112-496): 30 pantalles en set fluxos. Cada pantalla porta un «Per què» a sota. A l'esquerra hi ha els components nous. **És un prototip clicable** (apartat 8).

Es manté el design system (`../design-system.md`): els colors, els tipus, els components i el mode nit. Canvien l'estructura, els camins i els textos. Els colors són les variables del Figma, i el mode nit és un mode de les variables («Mode nit (vermell)»).

## 1. El problema

Les proves del Sprint 2 no van trobar una pantalla dolenta. Van trobar que la gent no sabia per on anar:

- **R3 no va acabar la tasca.** No va trobar el mapa i va creure que havia creat un punt (troballa 21).
- **Tres persones** van necessitar ajuda per trobar els plans (troballa 22).
- **Tres persones** no van veure l'accés al mapa dins d'Explora (troballa 2).
- **Tres persones** no entenien què volia dir el número gran de l'índex (troballes 20 i 21).
- **R5** va puntuar amb un 1 sobre 5 la facilitat de crear una alerta i de trobar el favorit (troballes 23 i 25).

A més, el Sprint 3 hi afegeix deu entrades noves.

## 2. El recorregut de l'stakeholder

Em poso al lloc del Víctor, l'stakeholder, com si fos algú que no sap astronomia i obre l'app per primer cop amb una idea concreta. Cada pas compara el que passa avui (`snapshot` del 30/11) amb el redisseny.

**«Diumenge vull portar la família a veure les Gemínides. On anem i a quina hora?»**

| Pas | Què pensa | Què passa avui | Què canvia |
|---|---|---|---|
| 1. Obre l'app | «Per on començo?» | Després de la sessió, un formulari de quatre camps abans de veure res. Quatre dels set objectius diuen «Aviat». | 05A: l'inici ja diu el millor lloc d'aquesta nit. Una pregunta, «Què vols veure?», i res que no funcioni. |
| 2. Busca les Gemínides | «És un objectiu o un fenomen?» | No són a Explora, són al Calendari (troballa 13). | 06: un sol cercador per a fenòmens, objectius i llocs. |
| 3. Tria la nit | «Això és el calendari?» | El selector de dies s'assembla al calendari i el de l'hora sembla dos controls (troballes 17 i 18). | 07B: ja ve omplert. «Quina nit» té quatre opcions i les hores són una fila. |
| 4. Mira els resultats | «87 és un percentatge?» | Un número gran sense escala ni hora (troballes 9, 20 i 21). | 07 i 11: «87/100 · Cel ras», el millor moment i l'índex d'ara. |
| 5. Obre el lloc | «Les barres es toquen?» | No ho sembla (troballa 8). La fitxa ensenya aquesta nit, no la de les Gemínides (troballa 19). | 11: «Per a les Gemínides · nit de dg. 13» i «Toca una hora per veure'n el detall». |
| 6. Fa el pla | «Ja li he dit que són les Gemínides» | El formulari torna a demanar el fenomen. En desar, torna a la fitxa sense accés al pla. | 12A: tot omplert i un botó. 13: «Veure el pla». |
| 7. El dia abans | «On era el pla?» | Només és a Perfil → Els meus plans (troballa 22). L'avís no arriba, perquè el permís de notificacions no es demana mai. | 04: el permís es demana el primer cop. 15: el pla surt a l'inici. |

Avui calen 8 tocs i hi ha almenys tres moments en què demanaria ajuda. Amb el redisseny, en calen 6 (5 si és el fenomen de la setmana), i a cap pantalla falta el pas següent.

**«Soc a prop de Prades. Val la pena parar aquí?»**

| Pas | Què passa avui | Què canvia |
|---|---|---|
| 1. Busca el mapa | No té pestanya: és un botó dins d'Explora (troballes 2 i 21). | 08: pestanya Mapa. |
| 2. Toca el lloc | Sembla que hi ha creat un punt (troballes 16 i 21), i només surt l'índex d'ara. | 10: «Lloc triat · no és un punt del catàleg», amb la previsió hora a hora. |
| 3. I ara què? | Atzucac: només «Calcula l'índex aquí» i tancar. | 10: planificar-hi una sortida, desar-lo com a mirador o proposar-lo. |

## 3. Què fan bé Uber i Duolingo

No es tracta de copiar-les. Totes dues fan una cosa complicada (moure't per una ciutat, aprendre una llengua) i semblen fàcils. N'agafem les regles que ho expliquen.

**Uber: una cosa complexa amb una sola pregunta**

| Patró | Com l'apliquem | Pantalles |
|---|---|---|
| Una sola pregunta a l'inici («Where to?») | «Què vols veure?» és un cercador únic, i l'inici ja té el millor lloc d'aquesta nit | 05A, 06 |
| Valors per defecte i una pantalla de confirmació | Els resultats surten sense omplir res, i el pla es confirma en una pantalla | 07B, 12A |
| Mapa de fons i full inferior | Resultats, punts i llocs, sempre amb el mapa i un full que es pot estirar | 07, 09, 10 |
| L'inici canvia amb l'estat (un viatge en curs) | Si surts aquesta nit, el pla és el primer que veus | 15 |
| El que has fet («Activity») va a part del compte | El que has desat, separat de les dades i els ajustos | 18 |

**Duolingo: que no et perdis i que hi tornis**

| Patró | Com l'apliquem | Pantalles |
|---|---|---|
| Una pregunta per pantalla, amb barra de progrés | El primer cop en tres passos, i el pla pas a pas com a alternativa | 02–04, 12B |
| Abans de demanar un permís, explica per a què és | La ubicació i els avisos es demanen amb un preavís | 03, 04 |
| Sempre hi ha un pas següent i un botó gran a baix | Un sol botó principal per pantalla, i cap atzucac | Totes |
| Celebra quan acabes alguna cosa | Pla desat i trofeu nou, amb el pas següent | 13, 23 |
| El progrés es veu | Observacions i trofeus, privats | 22 |
| Ajuda en context, no un manual | Pistes curtes la primera vegada, en lloc d'un tutorial llarg | 08 |

## 4. Principis

1. **Valor abans que preguntes.** L'inici ja diu on anar aquesta nit, sense omplir res.
2. **Una pregunta i la resta per defecte.** Es pot canviar tot, però no cal.
3. **Un botó principal, a baix.** Un per pantalla, sempre al mateix lloc.
4. **El número, amb escala i paraula:** «87/100 · Cel ras», i a quina hora correspon.
5. **El context viatja.** La nit i el fenomen arriben a la fitxa i al pla.
6. **Cap atzucac.** Cada final té un pas següent, i cada llista buida, una sortida.
7. **Un nom per concepte**, el del [vocabulari](../navegacio.md#vocabulari).
8. **Res que no funcioni:** ni «Aviat» ni botons morts.

## 5. Les pantalles

| Flux | Pantalles |
|---|---|
| Primer cop | 02 Què t'agrada mirar? · 03 D'on surts? (preavís de la ubicació) · 04 Avisos (preavís de les notificacions) · 04B Les quatre pestanyes |
| Explora | 05A Una sola pregunta · 05B El mapa és l'inici · 06 Cercador únic · 07 Resultats · 07B Ajusta la cerca · 15 Quan surts aquesta nit |
| Mapa | 08 Pestanya Mapa, amb llegenda i una pista · 09 Has tocat un punt · 10 Has tocat un lloc qualsevol |
| De la fitxa al pla | 11 Fitxa del punt · 12A Pla en una pantalla · 12B Pla pas a pas · 13 Pla desat · 14 El pla |
| Calendari | 16 El que ve, en llista · 17 Fitxa del fenomen |
| Perfil | 18 Perfil · 19 Els meus plans · 19B Els meus plans, buit · 20 Alertes · 21A Alerta com a frase · 21B Alerta amb formulari · 22 Observacions i trofeus |
| A la nit | 23 Registra l'observació · 24 Apunta al cel · 25 Mode nit |

Els tocs de les accions principals, des que s'obre l'app:

| Acció | Avui | Redisseny |
|---|---|---|
| Veure el mapa | 1, però no es troba | 1: la pestanya |
| Saber on anar aquesta nit | 2: omplir el formulari i cercar | 0: és a l'inici |
| Fer un pla per a un fenomen | 8 | 6 (5 si és el fenomen de la setmana) |
| Trobar els meus plans | 2, amb ajuda | 0 si és aviat (a l'inici), 2 des del Perfil |
| Consultar un lloc qualsevol | 3, i només l'hora d'ara | 2, amb la previsió hora a hora |
| Crear una alerta | 3 | 4 des del Perfil, o 2 des d'un fenomen |

## 6. Versions per decidir

| Pantalla | A | B | Recomanació |
|---|---|---|---|
| Inici (05) | Una pregunta i el millor lloc d'aquesta nit | El mapa és l'inici, i Explora i Mapa són una pestanya (3 en total) | A ara. La B, després de la release: canvia pantalles que s'estan fent (ADR-0043) |
| Nou pla (12) | Una pantalla de confirmació | Pas a pas, una pregunta per pantalla | A. La B, si a la TG-283 la A costa d'entendre |
| Nova alerta (21) | Una frase amb buits | El formulari, amb una ajuda sota cada camp | A: respon directament a la troballa 25 |
| Entrar sense compte (sense pantalla) | Com ara: primer el compte | Mirar el cel sense compte i demanar-lo en desar un pla o una alerta | Parlar-ne: la B treu una barrera, però toca l'autenticació |

## 7. Què toca a cada tasca

| Tasca | Què n'agafa | Pantalles |
|---|---|---|
| TG-278 | Mapa a la barra i Alertes dins del Perfil | 08, 18 |
| TG-314 | Un sol «Enrere», capçaleres iguals, i plans, miradors i dades dins de la pila del Perfil, amb la barra | 14, 19, 20, 22 |
| TG-315 | El context arriba a la fitxa i al pla, pas següent en desar, estats buits amb sortida i vocabulari únic | 11, 12A, 13 |
| TG-305 | Tocar el mapa consulta un lloc, i punts i llocs es distingeixen | 10 |
| TG-310, TG-311, TG-215 | Full del lloc, desar-lo com a mirador i proposar-lo | 10 |
| TG-296 | Mirador fix a la capçalera de la fitxa | 11 |
| TG-297 | Plans a l'inici d'Explora | 05A, 15 |
| TG-298 | L'índex sempre amb l'escala i l'hora | 07, 09, 11 |
| TG-299 a TG-301 | Tutorial: el primer cop en tres passos i pistes en context | 02–04, 08 |
| TG-152 (correcció, #212) | Demanar el permís de notificacions | 04, 20 |
| TG-316 | El cercador únic: Explora en una sola pregunta | 05A, 06, 07B |

A la daily del 02/12 cal decidir quines versions es fan i què entra al Sprint 3. La resta queda documentada per després de la release.

## 8. Moure's per l'app

Als tests de guerrilla, el que més costa és saber on ets i com passar d'un lloc a un altre. Per això el redisseny té un sistema de navegació explícit: les mateixes set regles a totes les pantalles, perquè s'aprenguin un cop i serveixin per a tot. Són a les [regles de navegació](../navegacio.md#regles-de-navegació) i a l'ADR-0043.

| Regla | Com es veu | Pantalles |
|---|---|---|
| 1. Sempre saps on ets | La barra de baix hi és a totes les pantalles de consulta, també a la fitxa del punt i al pla, amb la pestanya d'on vens marcada. Només desapareix a les tasques. | 11, 14 |
| 2. Sempre saps com tornar | «‹ Resultats», «‹ Perfil»: el botó d'enrere diu on et porta, no és només una fletxa. | 07, 11, 14, 17, 19–22 |
| 3. Dos tipus de pantalla, dos gestos | Consultar entra per la dreta i es torna amb «‹». Una tasca (fer un pla o una alerta, registrar, Apunta al cel) puja des de baix, es tanca amb ✕ i s'acaba amb un botó. | 12, 21, 23, 24 |
| 4. El títol és el del botó | El que toques i la pantalla que s'obre es diuen igual. | Totes |
| 5. Res només amb un gest | Arrossegar el full o tocar el mapa tenen sempre un botó o una pista al costat: «Llista», «Toca una hora…». | 07, 08, 10, 11 |
| 6. El primer cop, els quatre llocs | Una pantalla damunt la barra de veritat explica les quatre pestanyes. Es torna a veure a Perfil → Tutorial. | 04B |
| 7. Cap atzucac | Cada final i cada llista buida porten a algun lloc. | 13, 19B |

**Prova-ho abans de programar-ho.** La pàgina «Redisseny · Pantalles» és un prototip clicable. Les pestanyes, els botons, l'enrere i el tancar de cada tasca porten on toca, amb les transicions de l'app: empènyer per consultar, pujar per a les tasques i cap animació entre pestanyes. Té tres inicis: «Primer cop», «App: Explora» i «App: Mapa». Per obrir-lo, a Figma: pàgina «Redisseny · Pantalles» → Presenta (▶). Al mòbil, l'app de Figma el mostra a pantalla completa.

Proposta: una guerrilla de quinze minuts amb cinc persones sobre el prototip, abans de programar la TG-314 i la TG-315. Es fan les sis tasques de la TG-283 i es compten els tocs i les ajudes. Si algú es perd, es corregeix al Figma en minuts, no al codi.
