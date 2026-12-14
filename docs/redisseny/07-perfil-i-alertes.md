# 07 · Perfil, alertes, miradors i trofeus

**Pantalles:**
- 18 Perfil: [captura](pantalles/18-perfil.jpg), node `119:1962`
- 20 Alertes: [captura](pantalles/20-alertes.jpg), node `119:2245`
- 21A Nova alerta: [captura](pantalles/21A-nova-alerta.jpg), node `119:2335`
- 22 Observacions i trofeus: [captura](pantalles/22-observacions-i-trofeus.jpg), node `119:2490`

El Perfil en dos grups és de la TG-314 ([01-marc-de-navegacio.md](01-marc-de-navegacio.md#5-perfil-en-dos-grups-18)).

## Què hi ha avui

- **Les alertes** són a la pila arrel des de la TG-278: `app/alertes/index.tsx`, `app/nova-alerta.tsx` i `app/alerta/[id].tsx`. El codi és a `features/alerts/`.
- **`AlertsScreen`** ensenya cada alerta amb el seu `Toggle`.
- **`NewAlertScreen`** és un formulari: «Què vols veure», «On», «Índex mínim» i l'hora de l'avís. Després de la TG-318 continua sent-ho, amb ajudes i una frase de resum.
- **Què és una alerta** (`packages/shared/src/alertes.ts`): un `objectiu` (un tipus de cel, no un fenomen concret), l'`origen`, la `distanciaMaxKm`, l'`indexMinim`, `avisaEnArribar`, `horaAvis` i `activa`.

---

## TG-318

**Qui:** Martina · **Quan:** 09/12, després de la TG-276 (mateixa pantalla) · **Hores:** les del Taiga · **Tasca nova** (US120 [TEC])

> **Canvi respecte al Figma (08/12, acord de l'equip).** Es va implementar la frase amb buits del 21A i es va provar al mòbil, però costava de llegir: els buits semblaven text seleccionat. La nova alerta es queda com a formulari, amb una ajuda sota cada camp (com el 21B) i, a dalt, l'alerta en una frase de text. Aquest apartat descriu el que s'ha fet.

1. **Una alerta en text, sense React** (`features/alerts/alertSentence.ts`):
   - `describeAlert(alerta, lloc, t)`: la frase sencera, per exemple «Avisa'm si l'índex de pluja d'estels és de 70 o més a menys de 2 h 30 min en cotxe de Barcelona.» Les alertes a una hora porten l'hora al davant: «Cada nit a les 18:00, avisa'm si…». Hi ha variants per a «la meva ubicació» i per a una zona.
   - `summarizeAlert(alerta, lloc, t)`: el resum curt de la llista, «Índex de 70 o més a menys de 2 h 30 min en cotxe de Barcelona».
   - La distància es diu en temps de cotxe (`kmToTravel` i `formatTravel`), com a Explora. En català hi va apòstrof davant de vocal: «d'Olot», «d'1 h».
   - Tests de cada variant i de les tres llengües.
2. **20, Alertes.**
   - L'enrere i la barra són de la TG-314.
   - A dalt, l'estat dels avisos del mòbil:
     - amb permís, «Els avisos del mòbil estan activats», amb el ✓ en `ras`;
     - sense permís, «Els avisos del mòbil estan desactivats» i «Activa'ls», que demana el permís amb `usePushPermission()` o, si el sistema ja l'ha denegat, obre els ajustos. La petició automàtica en obrir Alertes ja la fa la #212: no en facis una altra;
     - mentre es llegeix el permís, res.
   - Cada alerta és una targeta amb:
     - la icona del fenomen;
     - el nom, amb «Activa» o «Desactivada» al costat (no s'apaga);
     - quan avisa, amb la seva icona (TG-268);
     - el resum curt (`summarizeAlert`);
     - el `Toggle`.
   - El nom del lloc surt del geocodificador del mòbil, perquè l'API només desa les coordenades. Si no el troba, diu «la zona triada» i el torna a buscar en tornar a la pantalla, a l'app o a la xarxa.
   - «Nova alerta» (principal), a baix i just a sobre de la barra.
3. **21, nova alerta.** `NewAlertScreen` és una tasca modal (TG-314) amb el títol «Nova alerta». De dalt a baix:
   - **L'alerta en una frase** (`describeAlert`), en text normal, que canvia amb cada camp.
   - **Els camps**, cadascun amb una ajuda a sota:
     - «Què vols veure» (la graella de fenòmens): «Tria què vols mirar. T'avisem quan sigui una bona nit per a això.»;
     - «Des d'on» (la meva ubicació o una zona del mapa): «D'on surts: on ets ara o una zona que triïs al mapa.»;
     - «Distància màxima», en temps de cotxe de 30 min a 4 h (es desa en km, com fins ara): «Comptat des d'on surts.»;
     - «Índex mínim», amb la barra per franges: «70 o més és cel ras: les estrelles es veuen bé. De 40 a 69 és justet, i per sota de 40, tapat.»
   - **Quan t'avisem** (TG-268).
   - **«Així et sortirà»**, una mostra de l'avís feta amb els valors triats, en el format dels avisos de veritat (TG-154).
   - **«Crea l'alerta»** (principal).
   - **El nombre de punts que ja compleixen l'alerta** (TG-276) surt després de crear-la, al full «Alerta creada», i no a la pantalla. Està pendent de confirmar amb l'equip si es vol també abans de crear-la.
   - El paràmetre `objectiu` de la ruta tria el fenomen. Arriba des de la fitxa del fenomen (TG-317), només quan el fenomen té objectiu: avui, les pluges d'estels.
4. **L'edició** (`alerta/[id]`) és la mateixa pantalla, amb «Desa els canvis».
5. **17, fitxa del fenomen.** L'acció de l'alerta és d'aquesta tasca (vegeu `06-calendari.md`). És una campana a dalt a la dreta, com la d'Explora, i no un enllaç sota la descripció com al Figma: allà no es veia. El text del lector de pantalla és «Avisa'm si serà bona nit». Només surt a les pluges d'estels.

**Una alerta** és d'un **tipus de cel** (`objectiu`) i d'una **distància**, no d'un fenomen ni d'una nit concrets: la frase segueix el model, no el Figma («les Gemínides», el Montsec).

**Textos (ca):** Els avisos del mòbil estan activats · Els avisos del mòbil estan desactivats · Activa'ls · Activa · Desactivada · Nova alerta · Així et sortirà · Crea l'alerta · Desa els canvis · Avisa'm si serà bona nit

**Criteris:**
- [ ] Cada alerta es llegeix d'un cop d'ull (quan avisa i un resum), i es veu si és activa sense haver d'entrar-hi.
- [ ] Si el mòbil no deixa enviar avisos, la pantalla ho diu i ho deixa arreglar.
- [ ] Per crear una alerta no cal saber què vol dir cap paràmetre: cada camp té una ajuda, i a dalt es llegeix l'alerta sencera en una frase.

---

## TG-312, TG-203 i TG-207

- **TG-312 (Vinyet), Els meus miradors.** Pantalla pròpia, separada d'«Els meus favorits»: només llista els llocs personals desats amb nom des del mapa, no els punts del catàleg marcats amb el cor. Des del Perfil s'hi entra per una fila amb la icona d'ubicació amb un +. Té `ScreenHeader` (`back.to = "Perfil"`), barra inferior i, buida, el botó «Obre el mapa».
- Ordena els miradors alfabèticament, mostra’n el recompte i una ajuda breu per obrir-los al mapa. En prémer una fila s’obre el mapa centrat en la ubicació; la fila mostra una fletxa. En lliscar cap a l’esquerra apareixen les accions d’editar i eliminar en botons rodons, com a les alertes, i un text ho explica. Les accions també són accessibles amb el lector de pantalla. Des del mapa es pot tornar a la llista.
- La TG-312 inclou una fitxa per canviar el nom i consultar les coordenades i les dates de creació i modificació, amb els endpoints de la TG-309. La ubicació no es mou; l’eliminació es fa des de la llista. La llista també permet revelar l’acció d’eliminar lliscant la fila, com a les alertes, i demana confirmació; l’esborrat també és accessible sense gest.
- **Favorits:** conserven la seva llista i el cor de la fitxa del punt. La TG-311 desa llocs com a miradors des del mapa; no converteix els favorits en miradors.
- **TG-203 (Vinyet) i TG-207 (Victor), Observacions i trofeus (22).** La TG-203 fa la pantalla de la pila del Perfil i l'historial. La TG-207 hi afegeix el recompte d'assoliments i els accessos a dues pantalles de consulta, amb la barra de navegació:
  - **Trofeus:** el resum mostra fins a tres famílies i un accés a la llista completa. Les famílies s'agrupen en curs, completades i pendents, en targetes de files compactes. Les previsualitzacions, les files i el detall mostren el progrés amb un anell al voltant de la icona. En tocar-ne una, un full mostra la icona, la descripció, el recompte i una línia vertical amb els nivells, els objectius i els estats assolits o pendents.
  - **Insígnies:** el resum mostra una selecció de les descobertes i un accés a la col·lecció completa. En tocar-ne una, un full en mostra el nom, la descripció i quan s'ha aconseguit. Les no descobertes es representen amb interrogants genèrics, sense revelar-ne els detalls.

  L'estil segueix la proposta de Joan «Talaia · Proposta de trofeus i insígnies»: anells, files compactes, graella d'insígnies amb targetes discontínues per a les ocultes i fulls de detall. No es mostra «Nou» persistent ni la categoria exacta que falta, perquè el contracte actual no dona aquestes dades.

  Aquesta distribució adapta la graella prevista al Figma al model de famílies amb nivells i d'insígnies ocultes. El recompte d'«assoliments» suma els nivells de trofeu assolits i els tipus d'insígnia descoberts; les edicions anuals d'una mateixa insígnia compten com un sol tipus. És informatiu i no obre cap desglossament. Es mantenen les caselles de nits i llocs i «L'última», amb l'accés a l'historial. Si les observacions no es carreguen, els seus comptadors mostren «—» i els assoliments continuen accessibles.

  En registrar una observació (TG-201), si es guanyen assoliments, una única celebració destaca un assoliment amb la icona gran i el nom; els altres apareixen en files compactes. Tots indiquen si són un trofeu o una insígnia i, per als trofeus, el nivell assolit. Un botó permet continuar. Si no n'hi ha cap, es torna a la pantalla anterior. Els assoliments són privats i el text no compara amb ningú.
