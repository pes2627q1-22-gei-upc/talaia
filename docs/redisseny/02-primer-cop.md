# 02 · El primer cop (TG-299, TG-300 i TG-301)

**Qui:** Joan · **Quan:** 10–14/12, després de la resta del redisseny · **Història:** HU49

**Pantalles:**
- 02 Què t'agrada mirar?: [captura](pantalles/02-que-t-agrada-mirar.jpg), node `120:2332`
- 03 D'on surts?: [captura](pantalles/03-d-on-surts.jpg), node `120:2423`
- 04 Avisos: [captura](pantalles/04-avisos.jpg), node `120:2467`
- 04B Les quatre pestanyes: [captura](pantalles/04B-quatre-pestanyes.jpg), node `128:2637`
- La pista del Mapa, que surt a la pantalla 08: [captura](pantalles/08-mapa.jpg), node `116:1124`

El tutorial (HU49) ja no és un tour de pantalles. Té tres parts:
1. Tres preguntes la primera vegada.
2. Una pantalla que ensenya les quatre pestanyes damunt la barra de veritat.
3. Pistes curtes en context.

Va al final perquè es fa sobre la navegació definitiva.

## Què hi ha avui

- No hi ha tutorial.
- **El permís de notificacions** no es demanava enlloc. L'arregla la Martina com a correcció de la TG-152 ([#212](https://github.com/pes2627q1-22-gei-upc/talaia/pull/212)): es demana en crear una alerta o en obrir Alertes amb una alerta activa, una sola vegada per sessió, amb `usePushPermission()` de `PushRegistrationProvider`. Aquesta tasca no el torna a arreglar: la pantalla 04 només hi afegeix un preavís i fa servir la mateixa petició.
- La ubicació es demana des d'Explora en triar «Ubicació actual» (`features/explore/useOriginField.ts`).

## Què has de fer

### TG-299 · Guió

Fet el 09/12: el guió és a la secció «Guió», més avall, i els textos ja són a l'app, a les claus `onboarding.*` dels tres idiomes. La TG-300 només els ha de fer servir.

### TG-300 · Implementació

Fet el 09/12 (`apps/mobile/src/features/onboarding/`). Els tests de la TG-301 hi són: `onboardingModel.test.ts`, `FirstRunScreen.test.tsx` i els casos del tutorial a `TabsLayout.test.tsx`, `MapScreen.test.tsx` i `ProfileScreen.test.tsx`.

1. **Ruta `primer-cop`**, nova i a pantalla completa, sense barra, que puja des de baix. S'obre un cop, després del primer inici de sessió, si a AsyncStorage no hi ha `talaia:primer-cop`. Té una barra de progrés de tres trossos i «Salta» a dalt a la dreta, que la tanca i marca com a fet tot el tutorial: desa `talaia:primer-cop`, `talaia:tour-pestanyes` i `talaia:pista-mapa`, perquè no surtin ni 04B ni la pista del Mapa. Un pas per pantalla, amb el botó principal a baix.
2. **Pas 02, Què t'agrada mirar?** Opcions de selecció múltiple, en una graella de 2 × 3, que es marquen amb vora `far` i el ✓:
   - pluges d'estels;
   - cel estrellat;
   - la Lluna;
   - postes de sol;
   - constel·lacions;
   - Via Làctia.

   Es desa a AsyncStorage `talaia:interessos` com a llista de claus (`'pluges' | 'cel_estrellat' | 'lluna' | 'postes' | 'constellacions' | 'via_lactia'`). La TG-316 en fa servir l'ordre a Explora. La lògica va a `features/onboarding/onboardingModel.ts`, sense React.
3. **Pas 03, D'on surts?** Preavís abans del permís del sistema:
   - «Fes servir la meva ubicació» demana el permís de localització en primer pla, com fa `useOriginField`.
   - «Ara no» continua sense demanar-lo.

   Si es denega el permís, es continua igual. El mockup hi tenia «Escriu un poble», però Explora no té cap cercador de poblacions ni desa un origen: sempre surt de la ubicació actual, i sense permís es tria un lloc tocant el mapa. Un poble escrit aquí no el faria servir res (TG-300).
4. **Pas 04, Avisos.** Ensenya dos avisos d'exemple.
   - «Sí, avisa'm» demana el permís amb `usePushPermission()`, com la #212. No cridis `usePushRegistration`: el munta el proveïdor una sola vegada, i una segona instància tornaria a registrar el token. Res de lògica nova de permisos.
   - «Ara no» continua sense demanar-lo.

   Tots dos acaben el primer cop i porten a `(tabs)`.
5. **04B, Les quatre pestanyes.** És una capa damunt de `(tabs)`, no una ruta:
   - el fons, `nit` amb opacitat;
   - la barra de baix, a sobre de la capa i ressaltada amb una vora `far`;
   - una targeta amb les quatre pestanyes, una línia que explica l'índex de visibilitat (`onboarding.tabs.index`) i «Comença per Explora».

   Surt després del pas 04, i quan es toca Perfil → Tutorial. Es pot tancar tocant una pestanya, que hi porta. Desa `talaia:tour-pestanyes`.
6. **Pista del Mapa (08).** El primer cop que s'obre la pestanya Mapa, una targeta a baix (fons `crep`, vora `far`) amb «D'acord». Desa `talaia:pista-mapa`.
7. **Perfil → Tutorial** (la fila la deixa preparada la TG-314) torna a ensenyar 04B i esborra `talaia:pista-mapa`.
8. Amb «reduir moviment», tot entra amb una fosa i prou.

### TG-301 · Tests

- `onboardingModel`: quan s'ha d'ensenyar, què es desa i com se salta.
- El ViewModel: no torna a sortir, «Salta» desa les tres claus i després no surten ni 04B ni la pista del Mapa, «Sí, avisa'm» crida `requestPermission` una vegada i «Ara no» no la crida.
- La pantalla 04B: totes quatre files i el focus de VoiceOver a la targeta.

## Guió (TG-299)

### Els passos i on surten

| Pas | Quan surt | On | Què desa | Textos |
|---|---|---|---|---|
| 02 Què t'agrada mirar? | El primer cop, després d'entrar, si no hi ha `talaia:primer-cop` | Ruta `primer-cop` (nova, a pantalla completa), pas 1 de 3 | `talaia:interessos` | `onboarding.interests.*`, `progress`, `continue`, `skip` |
| 03 D'on surts? | Després del pas 02 | `primer-cop`, pas 2 de 3. «Fes servir la meva ubicació» demana el permís com `useOriginField`; «Ara no» continua sense demanar-lo | Res de nou | `onboarding.origin.*` |
| 04 Avisos | Després del pas 03 | `primer-cop`, pas 3 de 3. «Sí, avisa'm» crida `usePushPermission().requestPermission` | `talaia:primer-cop` (també «Ara no») | `onboarding.alerts.*` |
| «Salta» (qualsevol pas) | A dalt a la dreta dels passos 02, 03 i 04 | Tanca `primer-cop` i porta a `(tabs)`, sense 04B | Les tres claus: `talaia:primer-cop`, `talaia:tour-pestanyes` i `talaia:pista-mapa` | `onboarding.skip` |
| 04B Les quatre pestanyes | Després del pas 04, i amb Perfil → Tutorial | Capa damunt de `(tabs)`, amb la barra de baix ressaltada i, sota les pestanyes, què és l'índex | `talaia:tour-pestanyes` | `onboarding.tabs.*`; el nom de cada pestanya és el de `tabs.*` |
| 08 Pista del Mapa | El primer cop que s'obre la pestanya Mapa | Targeta a baix del mapa | `talaia:pista-mapa` (Perfil → Tutorial l'esborra) | `onboarding.mapHint.*` |

### Què canvia respecte del mockup

- **04, els avisos d'exemple.** Ara són dos avisos reals, amb el format de `pushMessage` (`services/worker/src/alertes/enviament.ts`, TG-154). Els del Figma no ho eren:
  - «Gemínides: cel ras aquesta nit» no és cap avís que enviï l'API;
  - «Hora de sortir» tampoc: cap pla no avisa.
- **04, l'explicació.** Ja no promet «l'hora de sortir cap a un pla».
- **03, l'explicació.** S'ha tret «La ubicació no surt del mòbil». No és cert: Explora envia l'origen a `GET /recomanacions`, que en calcula les distàncies.
- **Sense guions llargs.** Els avisos d'exemple tenen el títol i el text separats, com a la notificació de veritat.

**Pendent:** les notificacions s'envien només en català (ADR-0028). En castellà i en anglès, els exemples de la pantalla 04 estan traduïts, però l'avís de veritat arribarà en català fins que el worker faci servir l'idioma del perfil.

### Els criteris de la HU49

| Criteri | Com es cobreix |
|---|---|
| Tour la primera vegada: mapa, índex, Explora, calendari, plans i alertes | 04B ensenya les quatre pestanyes (els plans i les alertes són a la fila del Perfil), la pista 08 explica el mapa i el pas 04 explica les alertes. 04B també explica l'índex de visibilitat (`onboarding.tabs.index`), i la fitxa del punt ho amplia al costat de la xifra (`point.indexExplanation`, TG-264) |
| Es pot saltar i no torna a sortir | «Salta» desa les tres claus (`talaia:primer-cop`, `talaia:tour-pestanyes` i `talaia:pista-mapa`). Si no se salta, 04B i la pista desen la seva quan es tanquen |
| Es pot tornar a veure des de Perfil | Perfil → Tutorial torna a ensenyar 04B i esborra `talaia:pista-mapa` |
| Expo Go i ca/es/en | Sense mòduls natius nous; els textos són als tres idiomes |

### Textos

El català és definitiu. Les claus són a `apps/mobile/src/core/i18n/locales/*.json`.

| Clau | ca | es | en |
|---|---|---|---|
| `onboarding.progress` | {{step}} de 3 | {{step}} de 3 | {{step}} of 3 |
| `onboarding.continue` | Continua | Continuar | Continue |
| `onboarding.skip` | Salta | Saltar | Skip |
| `onboarding.interests.title` | Què t'agrada mirar? | ¿Qué te gusta mirar? | What do you like to look at? |
| `onboarding.interests.message` | Ho farem servir per triar què et surt a l'inici i quines alertes et proposem. Pots triar-ne més d'un. | Lo usaremos para elegir qué te sale al inicio y qué alertas te proponemos. Puedes elegir más de uno. | We'll use it to choose what you see first and which alerts we suggest. You can pick more than one. |
| `onboarding.interests.options.pluges` | Pluges d'estels | Lluvias de estrellas | Meteor showers |
| `onboarding.interests.options.cel_estrellat` | Cel estrellat | Cielo estrellado | Starry sky |
| `onboarding.interests.options.lluna` | La Lluna | La Luna | The Moon |
| `onboarding.interests.options.postes` | Postes de sol | Puestas de sol | Sunsets |
| `onboarding.interests.options.constellacions` | Constel·lacions | Constelaciones | Constellations |
| `onboarding.interests.options.via_lactia` | Via Làctia | Vía Láctea | Milky Way |
| `onboarding.origin.title` | D'on surts normalment? | ¿Desde dónde sales normalmente? | Where do you usually set off from? |
| `onboarding.origin.message` | Ho fem servir per calcular a quanta estona és cada lloc. | Lo usamos para calcular a cuánto tiempo está cada lugar. | We use it to work out how long it takes to get to each place. |
| `onboarding.origin.useLocation` | Fes servir la meva ubicació | Usar mi ubicación | Use my location |
| `onboarding.origin.notNow` | Ara no | Ahora no | Not now |
| `onboarding.alerts.title` | Et podem avisar quan valgui la pena? | ¿Te avisamos cuando valga la pena? | Can we let you know when it’s worth it? |
| `onboarding.alerts.message` | Només del que triïs: una pluja d'estels o una nit molt clara al lloc que vulguis. | Solo de lo que elijas: una lluvia de estrellas o una noche muy clara en el lugar que quieras. | Only about what you choose: a meteor shower or a very clear night wherever you like. |
| `onboarding.alerts.exampleApp` | Talaia | Talaia | Talaia |
| `onboarding.alerts.exampleNow` | ara | ahora | now |
| `onboarding.alerts.exampleAgo` | fa {{count}} h | hace {{count}} h | {{count}} h ago |
| `onboarding.alerts.example1Title` | Bona nit per observar a Siurana | Buena noche para observar en Siurana | Good night for stargazing at Siurana |
| `onboarding.alerts.example1Body` | Índex de visibilitat 87 a les 23:00. Toca per veure el punt. | Índice de visibilidad 87 a las 23:00. Toca para ver el punto. | Visibility index 87 at 23:00. Tap to see the spot. |
| `onboarding.alerts.example2Title` | Bona nit per observar a Collformic | Buena noche para observar en Collformic | Good night for stargazing at Collformic |
| `onboarding.alerts.example2Body` | Índex de visibilitat 74 a la 01:00. Toca per veure el punt. | Índice de visibilidad 74 a la 01:00. Toca para ver el punto. | Visibility index 74 at 01:00. Tap to see the spot. |
| `onboarding.alerts.footer` | Ho pots canviar quan vulguis al Perfil. | Puedes cambiarlo cuando quieras en el Perfil. | You can change this anytime in Profile. |
| `onboarding.alerts.allow` | Sí, avisa'm | Sí, avísame | Yes, notify me |
| `onboarding.alerts.notNow` | Ara no | Ahora no | Not now |
| `onboarding.tabs.title` | Talaia té quatre llocs | Talaia tiene cuatro lugares | Talaia has four places |
| `onboarding.tabs.message` | Són a la barra de baix i hi són sempre. Toca'n un per anar-hi. | Están en la barra de abajo y siempre ahí. Toca uno para ir. | They’re in the bar at the bottom, always. Tap one to go there. |
| `onboarding.tabs.explore` | On i quan anar. Comença aquí. | Dónde y cuándo ir. Empieza aquí. | Where and when to go. Start here. |
| `onboarding.tabs.map` | Tots els punts i qualsevol lloc. | Todos los puntos y cualquier lugar. | Every spot, and anywhere else. |
| `onboarding.tabs.calendar` | Què passa al cel aquest mes. | Qué pasa en el cielo este mes. | What’s happening in the sky this month. |
| `onboarding.tabs.profile` | Els teus plans, alertes i trofeus. | Tus planes, alertas y trofeos. | Your plans, alerts and trophies. |
| `onboarding.tabs.index` | El número de cada lloc és l'índex de visibilitat: de 0 a 100, com més alt, millor es veurà el cel. | El número de cada lugar es el índice de visibilidad: de 0 a 100, cuanto más alto, mejor se verá el cielo. | The number on each place is the visibility index: from 0 to 100, the higher it is, the better the sky will look. |
| `onboarding.tabs.start` | Comença per Explora | Empezar por Explorar | Start with Explore |
| `onboarding.tabs.footer` | Ho pots tornar a veure a Perfil → Tutorial. | Puedes volver a verlo en Perfil → Tutorial. | You can see it again in Profile → Tutorial. |
| `onboarding.mapHint.title` | Toca qualsevol lloc del mapa | Toca cualquier lugar del mapa | Tap anywhere on the map |
| `onboarding.mapHint.message` | Et diem com es veurà el cel des d'allà, encara que no sigui un punt. | Te decimos cómo se verá el cielo desde allí, aunque no sea un punto. | We’ll tell you how the sky will look from there, even if it isn’t a spot. |
| `onboarding.mapHint.ok` | D'acord | De acuerdo | OK |

## Criteris d'acceptació

- [ ] La primera vegada, després d'entrar, surten els tres passos i després 04B. La segona vegada, no.
- [ ] «Salta» porta directament a l'app, i no torna a sortir res del tutorial: ni els passos, ni 04B, ni la pista del Mapa.
- [ ] «Sí, avisa'm» mostra el diàleg del sistema, i després les alertes avisen. Ho comproves al mòbil amb una alerta que es compleixi.
- [ ] La pista del Mapa surt només el primer cop.
- [ ] Perfil → Tutorial torna a ensenyar 04B.
- [ ] Mode nit, text gran i VoiceOver es veuen i s'escolten bé.

## Fronteres

- No canviïs l'ordre ni el contingut d'Explora: és la TG-316, que llegeix `talaia:interessos` si hi és.
- No canviïs la fila «Tutorial» del Perfil (TG-314): només li dones el destí.
