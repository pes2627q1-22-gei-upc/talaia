# 01 · Marc de navegació (TG-314)

**Qui:** Joan · **Quan:** 03–04/12 · **Hores:** 4 · **Història:** US120 [TEC]
**Pantalles:** 07, 11, 14, 18, 19, 20 i 22 (capçalera, enrere i barra) i 12A i 21A (modals).

- 07: [captura](pantalles/07-resultats.jpg), node `115:833`
- 11: [captura](pantalles/11-fitxa-del-punt.jpg), node `117:1521`
- 14: [captura](pantalles/14-el-pla.jpg), node `118:1799`
- 18: [captura](pantalles/18-perfil.jpg), node `119:1962`
- 20: [captura](pantalles/20-alertes.jpg), node `119:2245`

Aquesta tasca va primer: la resta del redisseny fa servir el que crea. Fusiona-la el 04/12 com a molt tard.

## Què hi ha avui

- `shared/ui/BackButton.tsx` és un botó rodó, només amb la fletxa. El text només és a l'`accessibilityLabel`. L'enrere es fa de quatre maneres:
  - aquest `BackButton`;
  - el de `features/map/MapScreen.tsx` (`useMapViewModel.back`);
  - el de `features/event/EventDetailScreen.tsx`, que és l'únic que torna a la pestanya si no hi ha historial (`useEventDetailViewModel.ts:26`);
  - el de `features/alerts/NewAlertScreen.tsx`.
- `core/navigation/TabBar.tsx` és la barra pròpia (ADR-0037), lligada a l'estat del navegador de pestanyes (`BottomTabBarProps`). Les pantalles de la pila arrel (`punt/[id]`, `pla/[id]`, `plans`, `alertes`, `favorits`, `el-meu-perfil`) no en tenen.
- A `app/_layout.tsx`, totes les pantalles de la pila arrel entren amb el lliscament de `rootStackOptions`. No es distingeix entre consultar i fer una tasca.
- `features/profile/ProfileScreen.tsx` és una sola llista, amb el que has desat barrejat amb el compte i els ajustos (TG-278 hi ha afegit les alertes).

## Què has de fer

### 1. `BackButton` que diu on torna

`shared/ui/BackButton.tsx`:
- Prop nova `to?: string`, el títol de la pantalla d'on vens. Amb `to`, el botó és una càpsula amb la fletxa i el text (`AppText` `label`, color `lluna`). Té `sizes.touch` d'alçada, `radii.pill`, fons `sheet` i vora `vora`. Sense `to`, queda com ara.
- L'etiqueta d'accessibilitat és `t('nav.backTo', { to })`, «Enrere, {{to}}». Sense `to`, `t('nav.back')`.
- Prop nova `fallback?: Href`, la pantalla on va si no hi ha historial, per exemple perquè s'hi ha arribat per una notificació. Quan es toca: `router.canGoBack() ? router.back() : router.replace(fallback)`.
- Substitueix els tres enrere propis (`MapScreen`, `EventDetailScreen` i `NewAlertScreen`) per aquest.

Per saber el títol d'on vens:
- Si la pantalla d'origen és sempre la mateixa, el `to` és fix. Els meus plans, Alertes, Els meus miradors i Observacions i trofeus tornen a «Perfil». El fenomen torna a «Calendari». Els resultats d'Explora tornen a «Explora», els del Mapa a «Mapa» i els del Calendari al nom del fenomen.
- Si hi ha diversos orígens (la fitxa del punt i el pla), la ruta rep el paràmetre `des`, amb un valor d'un tipus tancat (`OriginKey`). Fes `core/navigation/origin.ts` amb:
  - `type OriginKey = 'resultats' | 'mapa' | 'miradors' | 'plans' | 'explora' | 'pla' | 'avis'`;
  - `backLabel(origin, t)`, que dona el títol;
  - `originTab(origin)`, que dona la pestanya que es marca a la barra.

  Qui fa `router.push` cap a `punt/[id]` o `pla/[id]` hi afegeix `des`. Si falta, el `to` és «Explora» per al punt i «Els meus plans» per al pla.

### 2. Barra inferior a les pantalles de consulta de la pila arrel

1. Treu de `TabBar.tsx` la part que només pinta i fes-ne `TabBarView({ active, onSelect, bottomInset })`, que no depèn del navegador. `TabBar` el fa servir com ara.
2. Fes `core/navigation/StackTabBar.tsx`: `StackTabBar({ active })` pinta `TabBarView`, i en tocar una pestanya torna a `(tabs)` amb aquella pestanya. Mira a la documentació d'Expo Router de l'SDK del projecte com es fa sense apilar un segon `(tabs)`; per exemple, `router.dismissTo`. No ho escriguis de memòria (`apps/mobile/AGENTS.md`).
3. Posa `StackTabBar` a baix de `punt/[id]`, `pla/[id]`, `plans`, `alertes`, `favorits` (i els miradors de la TG-312) i `el-meu-perfil`. La pestanya marcada és `originTab(des)` o, si no hi ha `des`, la de la pantalla: `perfil` a les llistes del Perfil i al pla, i `explora` a la fitxa del punt.
4. Si la pantalla té botons a baix (la fitxa del punt: «Com arribar» i «Planifica aquesta nit»), van just a sobre de la barra, no a sota.
5. No hi va a les tasques: `pla/nou`, l'edició del pla, `nova-alerta`, `alerta/[id]`, el registre, Apunta al cel, el primer cop i la benvinguda.

### 3. Les tasques pugen des de baix

A `app/_layout.tsx`, declara com a modals (pugen des de baix) `pla/nou`, l'edició del pla, `nova-alerta` i `alerta/[id]`, i a mesura que arribin, el registre (TG-201) i Apunta al cel (TG-246). Mira a la documentació de l'SDK com es fa a les dues plataformes amb el `Stack` del projecte (`presentation`, `animation`).

La capçalera de les tasques és `ScreenHeader` (punt 4) amb `close`: títol a l'esquerra i ✕ a la dreta. La ✕ té l'etiqueta «Tanca» (`t('nav.close')`). Si hi ha canvis sense desar, es fa servir la confirmació que ja hi ha.

### 4. Capçalera única

Fes `shared/ui/ScreenHeader.tsx`, amb `ScreenHeader({ back?: { to, fallback }, close?: { onPress }, title, right? })`:
- A les pantalles de consulta, `back` a l'esquerra i el `title` (`heading`) al costat.
- A les tasques, `title` a l'esquerra i `close` a la dreta.

El títol és el mateix text que el botó o la fila que hi porta. Fes-la servir a `plans`, `alertes`, `favorits`/miradors, `el-meu-perfil` i al pla. Treu-hi els títols duplicats, com el «Nou pla» a dalt i «Pla d'observació» a sota.

### 5. Perfil en dos grups ([18](pantalles/18-perfil.jpg))

Fes `shared/ui/ListRow.tsx`: una fila amb icona (color `pedra`), títol (`label`), detall a la dreta (`small`, `boira`) i fletxa. Les files es posen dins d'una targeta (`card`, vora `linia`, `radii.card`) separades per una línia de `linia`. La reutilitzen les pantalles 12A i 14.

`ProfileScreen` passa a tenir dos grups:
- **El que has desat:**
  - Els meus plans, amb el detall «{{n}} propers»;
  - Alertes, amb «{{n}} actives»;
  - Els meus favorits, amb «{{n}}»;
  - Els meus miradors, amb «{{n}}» i la icona d’ubicació amb un +;
  - Observacions i trofeus, amb «{{n}} nits».
- **Compte i preferències:**
  - Dades del compte, amb el nom;
  - Idioma, amb l'idioma triat;
  - Mode nit, amb l'interruptor;
  - Tutorial;
  - Tanca la sessió, en `perill`.

Algunes files depenen d'altres tasques:
- «Els meus favorits» porta a `favorits`. «Els meus miradors» porta a la pantalla pròpia de la TG-312 quan estigui disponible; no són la mateixa llista.
- «Observacions i trofeus» no surt fins que hi hagi la TG-203 o la TG-207.
- «Tutorial» no surt fins que hi hagi la TG-300.

Els comptadors surten de les consultes que ja hi ha (plans i alertes). Si una consulta no ha acabat o falla, la fila no porta detall. No facis cap endpoint nou.

## Textos (ca)

| Clau | Text |
|---|---|
| `nav.back` | Enrere |
| `nav.backTo` | Enrere, {{to}} |
| `nav.close` | Tanca |
| `profile.groups.saved` | El que has desat |
| `profile.groups.account` | Compte i preferències |
| `profile.subtitle` | El que has desat i el teu compte |
| `profile.rows.plansDetail` | {{count}} propers (`_one`: 1 proper) |
| `profile.rows.alertsDetail` | {{count}} actives (`_one`: 1 activa) |
| `profile.rows.account` | Dades del compte |

Reaprofita les claus que ja hi ha si el text és el mateix. Esborra les que deixin de fer-se servir: «Torna al perfil», «Torna al calendari» i companyia. Afegeix les tres llengües (`locales.test.ts`).

## Criteris d'acceptació

- [ ] A les pantalles 07, 11, 14, 17, 19, 20 i 22, l'enrere diu on torna, i VoiceOver llegeix «Enrere, …».
- [ ] Si s'obre la fitxa d'un punt des d'una notificació, l'enrere porta a Explora.
- [ ] La fitxa del punt, el pla, Els meus plans, Alertes i els miradors tenen la barra inferior, amb la pestanya d'origen marcada. Tocar una pestanya hi porta sense apilar res.
- [ ] Fer un pla i fer una alerta pugen des de baix i es tanquen amb ✕.
- [ ] Només hi ha un component d'enrere i un de capçalera a tota l'app.
- [ ] El Perfil té els dos grups de la pantalla 18, i les files que depenen d'altres tasques s'amaguen fins que hi són.
- [ ] El mode nit es veu bé a totes aquestes pantalles.
- [ ] `npm run lint`, `npx tsc --noEmit` i els tests passen.

## Tests

- `BackButton`: el text i l'etiqueta amb `to`, i el `fallback` sense historial.
- `StackTabBar`: la pestanya marcada segons `des` i la navegació en tocar una pestanya.
- `origin.ts`: totes les claus.
- `ProfileScreen`: els dos grups, i que les files que depenen d'altres tasques s'amaguen.
- Actualitza els tests de presentació de les pantalles que canvien de capçalera i les files de `testing-ui-inventari.md`.

## Fronteres

- No canviïs el contingut de la fitxa del punt (TG-315, TG-296 i TG-219), d'Explora (TG-316), de les alertes (TG-318) ni del pla (TG-303 i TG-304). Només la capçalera, l'enrere, la barra i, a la fitxa, on van els botons de baix.
- `nova-alerta` i `alerta/[id]` són de la TG-318 i la TG-276. Aquí només es declaren com a modals.
