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
- **`NewAlertScreen`** és un formulari: «Què vols veure», «On», «Índex mínim» i l'hora de l'avís.
- **Què és una alerta** (`packages/shared/src/alertes.ts`): un `objectiu` (un tipus de cel, no un fenomen concret), l'`origen`, la `distanciaMaxKm`, l'`indexMinim`, `avisaEnArribar`, `horaAvis` i `activa`.

---

## TG-318

**Qui:** Martina · **Quan:** 09/12, després de la TG-276 (mateixa pantalla) · **Hores:** les del Taiga · **Tasca nova** (US120 [TEC])

1. **Una alerta, una frase.** A `features/alerts/alertSentence.ts`, sense React, fes `describeAlert(alerta, t)`. Retorna la frase amb els valors reals, per exemple: «Avisa'm si l'índex de {{objectiu}} és de {{índex}} o més a menys de {{km}} km de {{lloc}}.» Hi ha variants per a «la meva ubicació» i per a una zona. Amb tests de cada variant i de les tres llengües.
2. **20, Alertes.**
   - L'enrere i la barra són de la TG-314.
   - A dalt, l'estat dels avisos del mòbil:
     - amb permís, «Els avisos del mòbil estan activats», amb el ✓ en `ras`;
     - sense permís, «Els avisos del mòbil estan desactivats» i «Activa'ls», que demana el permís amb `usePushPermission()` (com `useAlertsViewModel` després de la #212, de la Martina) o, si el sistema ja l'ha denegat, obre els ajustos. La petició automàtica en obrir Alertes ja la fa la #212: no en facis una altra.
   - Cada alerta és una targeta amb el nom de l'objectiu, la frase de `describeAlert`, l'etiqueta «Activa» o «Desactivada» i el `Toggle`, que ja hi és.
   - «Nova alerta» (principal), a baix i just a sobre de la barra.
3. **21A, nova alerta com una frase.** `NewAlertScreen` és una tasca modal (TG-314) amb el títol «Nova alerta». Té:
   - **Una frase amb buits:** «Avisa'm de [objectiu ▾] quan l'índex sigui de [70 o més ▾], a menys de [{{km}} km ▾] de [lloc ▾].» Cada buit és un xip que es pot tocar (`crep`, i el triat, en `far`) i obre el full que ja hi ha per a aquell camp. Els xips són el text del valor, sense article.
   - **Una ajuda** a sota, que canvia segons el buit triat. Per a l'índex: «70 o més és cel ras: les estrelles es veuen bé. De 40 a 69 és justet, i per sota de 40, tapat.» Per a la distància: «Comptat des d'on surts.»
   - **El nombre de punts** que ja compleixen l'alerta, de la TG-276. És un component d'ella: només el poses a sota de la frase.
   - **«Així et sortirà»**, amb una mostra de l'avís feta amb els valors triats, en el format dels avisos de veritat (TG-154).
   - «Crea l'alerta» (principal).
   - El paràmetre `objectiu` de la ruta omple el primer buit. Arriba des de la fitxa del fenomen (TG-317), només quan el fenomen té objectiu: les pluges d'estels, i els eclipsis quan deixin de ser «Aviat».
4. L'edició (`alerta/[id]`) fa servir la mateixa frase, amb «Desa els canvis».

**Important:** el Figma posa «les Gemínides», «2 h» i un text sobre el Montsec. Una alerta és d'un **tipus de cel** (`objectiu`) i d'una **distància en km**. La frase segueix el model, no el Figma.

**Textos (ca):** Els avisos del mòbil estan activats · Els avisos del mòbil estan desactivats · Activa'ls · Activa · Desactivada · Nova alerta · Completa la frase. Toca cada part per canviar-la. · Avisa'm de · quan l'índex sigui de · o més · a menys de · de · Així et sortirà · Crea l'alerta · Desa els canvis

**Criteris:**
- [ ] Cada alerta es llegeix en una frase, i es veu si és activa sense haver d'entrar-hi.
- [ ] Si el mòbil no deixa enviar avisos, la pantalla ho diu i ho deixa arreglar.
- [ ] Per crear una alerta no cal saber què vol dir cap paràmetre: l'ajuda ho explica a mesura que es tria.

---

## TG-312, TG-203 i TG-207

- **TG-312 (Vinyet), Els meus miradors.** Substitueix «Punts favorits». És una pantalla de la pila del Perfil, amb `ScreenHeader` (`back.to = "Perfil"`), la barra inferior i, buida, el botó «Obre el mapa». La fila del Perfil (TG-314) hi porta quan estigui fusionada.
- **TG-203 (Vinyet) i TG-207 (Victor), Observacions i trofeus (22).** Una sola pantalla de la pila del Perfil, amb la barra. Té, de dalt a baix:
  - tres caselles: nits observades, llocs diferents i trofeus;
  - la graella de trofeus. Els aconseguits, en color; els que falten, apagats i amb què falta («4 de 5»); el nou, amb vora `far` i «Nou!»;
  - «L'última», l'última observació, que obre la seva fitxa. L'historial s'obre amb «Veure tot l’historial».

  La TG-203 fa la pantalla i l'historial, i la TG-207 hi posa els trofeus i l'avís quan se'n guanya un. L'avís és una celebració com la de «Pla desat» (13), dins del registre (TG-201). Els trofeus són privats, i el text no compara amb ningú.
