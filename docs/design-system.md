# Design system (marca Talaia)

Font de veritat visual: els mockups de **Figma** (16 pantalles). Aquest document recull els tokens i els components base, implementats a TG-113 a `apps/mobile/src/core/theme/tokens.ts` i `apps/mobile/src/shared/ui/`. Tema **fosc** per defecte: és una app que s'usa de nit.

## Colors

| Token | Hex | Ús |
|---|---|---|
| `nit` | `#0E1433` | Fons principal |
| `card` | `#141B42` | Targetes |
| `sheet` | `#161D45` | Fulls inferiors (bottom sheets), botó secundari |
| `vel` | `#1E2657` | Etiquetes i targeta seleccionada |
| `crep` | `#28316B` | Superfícies elevades, estats actius, esquelets |
| `linia` | `#26306A` | Separadors i vores |
| `vora` | `#333D7A` | Vora del que es pot prémer (botó secundari, targeta seleccionada) |
| `lluna` | `#EEF0F7` | Text principal |
| `boira` | `#9AA3C7` | Text secundari |
| `far` | `#FFB547` | Accent principal (CTA, destacats) |
| `ras` | `#5FD4C4` | Índex bo / cel ras |
| `tap` | `#E0708A` | Índex dolent / cel tapat, errors |
| `perill` | `#FF7474` | Accions destructives, com tancar la sessió o descartar canvis |
| `jus` | `#E3C58F` | Índex regular |
| `pedra` | `#D9C4A0` | Accent càlid secundari |
| `fenomenEstels` | `#DDD0B8` | Calendari: pluges d'estels |
| `fenomenLluna` | `#AEBDEB` | Calendari: fases i eclipsis lunars, superllunes |
| `fenomenSol` | `#F6C56B` | Calendari: eclipsis solars |
| `fenomenConjuncio` | `#CCA6E6` | Calendari: conjuncions i altres fenòmens |

`vel` i `vora` surten del Figma (TG-113): `vora` unifica tres vores gairebé iguals (`#2E3875`, `#333D7A`, `#36408A`).

Els quatre tokens `fenomen*` són categories del calendari, sense significat de qualitat de l'índex ni d'estat. Els punts, les icones i els filtres comparteixen el color de cada categoria. Les etiquetes «Avui» i «Demà» i la icona de passat fan servir colors neutres.

**Degradats** (`gradients` a `tokens.ts`): `cel`, el fons de la benvinguda, de `#0B1030` a `#17205A` (58 %) i `#2F3680`; `pointMapFade`, la transició transparent del mapa de la fitxa cap a `nit` (punt intermedi `#0E143333`). `eventSky`, el cel de la fitxa d'un esdeveniment (mockup 09), de `#1C2560` a `#0B1030`, i `eventHorizon`, l'horitzó que el tanca per sota, de transparent a `#06091A` (72 %). S'apliquen amb `expo-linear-gradient`. Els colors exclusius dels degradats viuen aquí. `pointMapColors` agrupa els colors amb alfa del marcador i de l'atribució del mapa DOM.

Escala de l'índex de visibilitat: `tap` (0–39) → `jus` (40–69) → `ras` (70–100). *Llindars a confirmar amb la fórmula v1 (TG-98).* L'app no els calcula: la franja arriba de l'API (`IndexVisibilitat.franja`) i és el nom del token de color.

### Mode nit (paleta `vermell`, ADR-0032)

Quan s'observa, l'app passa a vermell sobre negre: el blau i el verd trenquen l'adaptació de l'ull a la foscor. És la paleta `colorsVermell` (amb `gradientsVermell` i `pointMapColorsVermell`) de `tokens.ts`, amb les mateixes claus.

| Token | `vermell` | | Token | `vermell` |
|---|---|---|---|---|
| `nit` | `#000000` | | `lluna` · `far` · `ubicacio` · `ras` · `perill` | `#FF0000` |
| `card` | `#0F0000` | | `boira` | `#F20000` |
| `sheet` | `#120000` | | `jus` | `#F80000` |
| `vel` | `#170000` | | `tap` · `pedra` · `fenomen*` | `#F20000` |
| `crep` | `#1C0000` | | | |
| `linia` | `#2E0000` | | | |
| `vora` | `#5A0000` | | | |

- **Regles,** comprovades per `palettes.test.ts` i `contrast.test.ts` (`core/theme/__tests__/`): només el canal vermell, i el text ≥ 4,5:1 sobre totes les superfícies (de `nit` a `crep`), com en el tema normal. Les franges, les categories i els errors també són text.
- **El text principal i el secundari surten gairebé iguals:** el contrast màxim sobre el negre és 5,25:1. La jerarquia la fan la mida i el pes.
- **Les franges de l'índex i les categories del calendari no es distingeixen pel color.** Al costat sempre hi ha d'haver el número o el text.
- **Com es fa servir:** les pantalles no importen `colors`: fan servir `useTheme()` i `makeStyles()` (`core/theme/theme.tsx`), i així es tornen a pintar quan canvia el tema. Una regla d'ESLint (`no-restricted-imports`) ho fa complir.
- **Icones SVG:** els SVG porten el seu color. Una icona que no té `tintColor` el pren de `useNightTint()`, que en mode nit dona `lluna` (o `nit` amb `useNightTint('nit')`, sobre un botó `primary`) i en el tema normal no fa res.
- **Mapes:** les DOM components (`NightMap`, `PointLocationMapContent` i `ZonePickerMap`) no veuen el tema. Reben `night`, posen `filter: grayscale(1)` només al canvas de MapLibre i, a sobre de tot, una capa `#FF0000` amb `mix-blend-mode: multiply` (`core/theme/nightMap.ts`). El que es dibuixa al canvas rep la paleta normal, i el filtre el passa a vermell. Els marcadors HTML, l'atribució i els controls reben la del tema: el gris els apagaria (`#FF0000` → `#360000`), i la capa no els canvia.
- **Quan s'activa (TG-240, `features/nightMode/`):**
  - **A mà:** l'interruptor «Mode nit» del Perfil, amb sessió o sense. La tria es desa a AsyncStorage (`talaia:mode-nit`) fins a les 06:00 següents (`nextNightEnd`): si es tria a la 01:00, caduca cinc hores després.
  - **Sol:** si no hi ha cap tria vigent i l'usuari és a menys de 500 m del punt d'un pla seu durant la franja del pla (de l'inici a `dataHoraFi` o, si no en té, fins a les 06:00). Ho avisa a dalt, amb «Desactiva», i VoiceOver ho llegeix.
  - **Ubicació:** només es mira durant la franja d'un pla, en primer pla, cada 5 minuts i en tornar a l'app. Només si l'usuari ja ha donat el permís: el mode nit no el demana mai, i sense permís només hi ha l'interruptor. La posició no surt del mòbil.
  - `NightModeProvider` (a `AppProviders`) decideix el nom del tema i el passa al `ThemeProvider`. La lògica és a `nightModeModel.ts`, sense React.

## Tipografia

- **Big Shoulders Display** — titulars, xifres de l'índex, marca.
- **Atkinson Hyperlegible Next** — text de lectura, botons, etiquetes (llegibilitat de nit i accessibilitat).

Es carreguen amb `@expo-google-fonts` al layout arrel. Cada pes és una família (`fonts` a `tokens.ts`): no s'escriu `fontWeight`. Les pantalles fan servir `<AppText variant="…" color="…">`.

| Variant | Font | Mida / interlineat | Ús (Figma) |
|---|---|---|---|
| `indexLg` | Big Shoulders 800 | 66 / 76 | Xifra de l'índex al detall del punt |
| `indexMd` | Big Shoulders 800 | 40 / 46 | Xifra de l'índex a les llistes |
| `display` | Big Shoulders 800 | 38 / 40 | Títol de pantalla («Calendari») |
| `title` | Atkinson 700 | 22 / 28 | «On i quan mirar el cel.» |
| `heading` | Atkinson 700 | 17 / 22 | Capçalera de secció |
| `body` | Atkinson 400 | 16 / 23 | Text de lectura |
| `label` | Atkinson 700 | 16 / 20 | Botons, nom d'un punt |
| `small` | Atkinson 400 | 14 / 20 | Text secundari |
| `chip` | Atkinson 600 | 14 / 18 | Xips de filtre |
| `link` | Atkinson 700 | 13 / 17 | Enllaços («Mostra'ls tots») |
| `caption` | Atkinson 400 | 12 / 17 | Notes petites |
| `hourlyIndex` | Big Shoulders 800 | 27 / 30 | Valor de l'hora seleccionada a la fitxa del punt |
| `tag` | Atkinson 700 | 12 / 16 | Etiquetes |
| `overline` | Atkinson 800 | 10,5 / 14, majúscules | Franja sota la xifra («CEL RAS») |

Espaiats (`spacing`): 2 (entre un títol i el seu subtítol) · 4 · 8 · 12 · 16 · 20 · 24 · 32, sense sumar-hi ni restar-hi píxels. Radis (`radii`): 10 (etiquetes) · 14 (camps i controls de formulari) · 16 (botons, targetes) · 20 (targeta de l'índex) · píndola. Mides fixes (`sizes`): botó 54, xip 34, tacte mínim 44, icona 22 (petita, 16) i la vora ressaltada en `far`, d'1,5 (`emphasisBorder`: l'opció triada del primer cop i la barra mentre el tutorial l'explica). «Què vols veure?» fa servir targetes de 81 amb icona de 26 i files de formulari de 46. El rànquing fa servir una columna d'índex de 72, una nansa de 36 × 4 i punts de llegenda de 8. La fitxa del punt fa servir mapa de 300, gràfic horari de 64, columna horària de 44, amplada de l'índex de 96 i marcador de 66 (nucli 43, tija 18, halo 10). El calendari fa servir files de fenomen de 82 i una caixa de data de 46 × 54. La fitxa de l'esdeveniment fa servir una targeta del cel de 106 amb un horitzó de 28 i l'anell del radiant de 34. «Apunta al cel» fa servir punts de 8 per als astres, un disc de 16 per a la Lluna, un anell de 64 per a l'objectiu i etiquetes de 160 d'amplada.

## Components base (TG-113)

A `apps/mobile/src/shared/ui/`. Cap pantalla torna a definir un botó, una targeta o un xip.

| Component | Què és |
|---|---|
| `AppText` | Text amb una variant tipogràfica i un color de token |
| `PressableScale` | Base de tot el que es pot prémer: s'enfonsa a 0,96 i torna amb un spring; `haptic` (`true` o `'selection'`) |
| `Button` | `primary` (`far`, una per pantalla) · `secondary` (`sheet` + `vora`) · `light` (`lluna`, «Continua amb Google») · `text` (enllaç `far`) · `danger` (com `text`, en `perill`: accions que esborren, TG-269). Icona opcional |
| `ActionBar` | Accions fixes a sota d'una fitxa, fora del scroll (TG-213, TG-247): el `secondary` a l'esquerra i el `primary` a la dreta, a parts iguals; amb un sol botó, tota l'amplada. Amb la lletra del sistema a partir del 130 %, un sota l'altre. A sota hi pot anar un avís (`children`) |
| `Card` | Targeta `card` + `linia`; amb `selected`, `vel` + `vora`; amb `onPress`, es pot prémer |
| `Chip` | Xip de filtre de 34 d'alçada (seleccionat: `far`), amb `hitSlop` fins a 44 |
| `IndexIndicator` | Xifra de l'índex amb el color de la franja; `md` hi afegeix la franja a sota, `lg` és només la xifra; `withScale` hi posa «/100» petit en `boira` (fitxa i punt triat al mapa, TG-298) |
| `Skeleton` | Esquelet de càrrega que batega en opacitat |
| `StateMessage` | Estat buit o d'error, amb acció opcional |
| `TextField` | Camp de text (TG-249): etiqueta `small` `boira`, fons `sheet`, vora `vora` (`far` amb el focus, `tap` amb error), radi de formulari i 54 d'alçada. L'error surt a sota com a alerta |
| `Screen` | Esquelet de pantalla: fons, títol `display` i subtítol; amb `back` o `close` (pantalles de la pila), la capçalera és `ScreenHeader`. El primer cop que es munta, entra amb una fosa i 6 pt |
| `ScreenHeader` | L'única capçalera de la pila (TG-314, ADR-0043): a les pantalles de consulta, `BackButton` a l'esquerra i el títol `heading` al costat; a les tasques, el títol a l'esquerra i la ✕ («Tanca») a la dreta, rodona de 44 sobre `sheet` amb vora `vora`. El títol és el text del botó o la fila que hi porta |
| `ListRow` · `ListCard` | Fila d'una llista (TG-314): icona `pedra`, títol `label`, valor a la dreta (`small`, `boira`) i fletxa; o un interruptor, o una acció en `perill` sense fletxa. Les files van dins d'una `ListCard` (`card`, vora `linia`, radi de targeta) separades per una línia `linia` |
| `SegmentedControl` | Control segmentat (TG-101): la peça triada (`crep`) llisca darrere el text sense rebot; cada opció és una pestanya accessible. `onReselect` avisa si es torna a tocar la triada |
| `MonthCalendar` | Calendari mensual a l'estil de l'inline d'iOS (TG-101): fletxes `far`, avui en `far`, el dia triat dins un cercle `far` que apareix amb una molla i els dies fora de rang apagats. Es canvia de mes lliscant o amb les fletxes; la setmana comença en dilluns (ca, es) o en diumenge (en) |
| `WheelPicker` | Roda a l'estil de l'alarma d'iOS (TG-101): les files giren en cilindre (`rotateX` i opacitat al fil de la interfície), banda `crep`, vores que s'esvaeixen, un tic de vibració a cada fila i dona la volta. Diverses rodes poden compartir una sola banda (`band={false}`) |
| `Slider` | Barra lliscant (TG-101): pista `crep`, valor `far` i control `lluna`. Segueix el dit al fil de la interfície, avança per passos amb un tic de vibració a cada pas i s'hi ajusta en deixar-la; amb un lector de pantalla, puja i baixa un pas |
| `Sheet` | Full inferior (TG-101): puja sobre un fons `nit` enfosquit i es tanca tocant fora, amb el botó enrere d'Android o amb el gest d'escapament de VoiceOver. Amb «reduir moviment», només una fosa |
| `ConfirmationSheet` | Confirmació d'una acció que esborra sobre un `Sheet`: títol, missatge `boira`, «Cancel·la» `secondary` i l'acció en `perill`. Tancar la sessió i eliminar una alerta (TG-269); fa servir aquest full en lloc del diàleg natiu |

L'índex, al Figma, és només la xifra amb el color de la franja i l'etiqueta: ni anell ni barra. L'anell és dels marcadors del mapa (capa de MapLibre, TG-90) i les barres, del desglossament per factors (TG-105).

El full del rànquing es pot arrossegar per la nansa cap avall per plegar-lo i cap amunt per recuperar-lo (TG-141), amb Reanimated i una acció accessible equivalent. Encara no hi són: les etiquetes i la llegenda del mapa (TG-89/TG-90/TG-102) i les icones de Talaia (`Button` ja accepta `icon`). La barra de pestanyes és pròpia (`core/navigation/TabBar.tsx`, ADR-0037), amb quatre pestanyes (Explora, Calendari, Alertes i Perfil): una càpsula `card` sota les pantalles, l'activa en `far` sobre `crep` i les altres en `boira`.

## Moviment i fluïdesa

L'app ha de ser molt estètica i anar sempre fluida: és part del producte, no un acabat final. Tota pantalla nova passa aquestes regles abans de la PR.

**Tokens de moviment** (`motion` a `core/theme/tokens.ts`; són valors inicials i s'ajusten al dispositiu):

| Token | Valor | Ús |
|---|---|---|
| `motion.fast` | 150 ms | Resposta al tacte, canvis de color o d'estat petits |
| `motion.base` | 250 ms | Aparèixer i desaparèixer elements, canvi de càrrega a contingut |
| `motion.slow` | 400 ms | Fulls inferiors, transicions pròpies entre vistes |
| `motion.spring` | `damping` 18 · `stiffness` 180 | El que l'usuari arrossega o el que «arriba» (full inferior, targetes) |
| `motion.press` | 0,96 en 90 ms · spring `damping` 19, `stiffness` 320, `mass` 0,6 | Prémer: s'enfonsa de seguida i torna amb un rebot mínim |
| `motion.stagger` | 40 ms | Retard entre elements que entren en cascada (llistes, targetes, contingut de la benvinguda) |
| `motion.leave` | 720 ms | Sortida d'una pantalla amb coreografia abans de navegar (el salt de la benvinguda) |

Corbes: en entrar, desacceleració (`Easing.out(Easing.cubic)`); en sortir, acceleració (`Easing.in(Easing.cubic)`). Mai lineal.

**Regles**

1. **Reanimated** (ja instal·lat) per a tota animació: corre al fil de la interfície. Res d'`Animated` de React Native ni de `setState` a cada fotograma.
2. S'animen només `transform` i `opacity`. Animar mides o posicions (`width`, `height`, `top`…) obliga a recalcular el disseny i talla.
3. **Resposta immediata al tacte:** tot element que es pot prémer s'enfonsa a 0,96 en 90 ms i torna amb un spring que s'assenta amb un rebot mínim (`motion.press`). A les accions clau (desar un pla, activar una alerta, triar un punt al mapa), un cop de vibració lleu (`haptic`); als xips i controls de selecció, el tic de selecció (`haptic="selection"`, ja ho fa `Chip`).
4. **Moure's entre pantalles:** la pila fa el lliscament d'iOS a les dues plataformes i, a iOS, es torna enrere lliscant des de qualsevol punt (`core/navigation/transitions.ts`). Les tasques (fer o editar un pla o una alerta) pugen des de baix i es tanquen amb la ✕ (`taskOptions`). Les pestanyes canvien a l'instant, sense animació: es fan servir desenes de vegades al dia i animar-les les faria lentes. El contingut d'una pantalla entra amb una fosa curta només el primer cop que es munta (`Screen`).
5. **Càrregues sense salts:** un esquelet amb la forma del contingut, que ocupa el mateix espai, i fosa de `motion.base` quan arriben les dades. No hi ha spinners a pantalla completa ni textos «Carregant…».
6. **Mai una pantalla buida si ja hi havia dades:** TanStack Query ensenya les de la memòria cau mentre refresca.
7. Les llistes que poden créixer van virtualitzades (`FlatList`), mai amb un `map` dins d'un `ScrollView`.
8. Res de càlcul pesat mentre s'anima: les dades arriben preparades del ViewModel (`useMemo`), no es transformen a la View.
9. Es respecta l'opció del sistema de reduir el moviment (`useReducedMotion` de Reanimated): les animacions es converteixen en fosos curts.
10. **Objectiu: 60 fps.** Es comprova al dispositiu, amb Expo Go en mode de producció (`npx expo start --no-dev --minify`). El mode de desenvolupament va més lent i no serveix per jutjar-ho. El mapa és un WebView (ADR-0015): mira-hi els fps en un Android de gamma mitjana, i sense el mode d'estalvi d'energia.

## Il·lustracions

Es fan servir els SVG exportats del Figma tal com són, sense redibuixar-los, i es pinten amb `expo-image` (funciona a Expo Go). La benvinguda (TG-82) és a `apps/mobile/assets/images/welcome/`: resplendor, turó, logotip, la icona del correu i, a `torre/`, els vectors de la torre per separat (cos, muralla, merlet, finestra i estel) perquè es puguin animar. Els 42 estels surten de l'export del Figma com a dades (`features/auth/stars.ts`): cadascun és un punt `lluna` amb la seva posició, mida i opacitat. Les capes es col·loquen amb les coordenades del frame de 393 d'amplada. En pantalles baixes la il·lustració s'encongeix perquè la torre no quedi tallada (`illustrationScale`, amb test).

### La benvinguda: coreografia

La pantalla d'accés és l'única amb una coreografia pròpia: és la primera impressió de la marca. És una línia de temps a l'estil de GSAP (`TL` a `features/auth/intro/timeline.ts`, amb les corbes `expoOut`, `power2Out`, `backOut` i `sineInOut`), però amb un sol rellotge de Reanimated al fil de la interfície. El cel és un shader de **Skia** (`@shopify/react-native-skia`, que va a Expo Go): degradat de la marca, Via Làctia amb pols i franges fosques, tres capes d'estels que parpellegen i el feix del far.

| t | Què passa |
|---|---|
| 0 s | Un sol estel batega on hi haurà l'estel de la torre (dues vibracions suaus) |
| 0,4 s | El cel s'obre: una ona que surt de la torre encén els estels (`power2Out`, 1,3 s) |
| 1 s | Apareix la Via Làctia (`sineInOut`, 1,4 s) |
| 1,5 s | Floreix el resplendor, puja el turó i la torre s'alça de darrere seu (`expoOut`, 0,9 s) |
| 2,05 s | L'estel de la torre s'encén girant (`backOut`) amb un esclat de lent (vibració mitjana) |
| 2,25 s | La finestra s'il·lumina amb un parpelleig, com un fanal |
| 2,5 s | El feix del far escombra el cel de dreta a esquerra (1,1 s) i aviva els estels per on passa |
| 3,15 s | El feix dibuixa Cassiopea, la «W» (un toc per cada estel que s'uneix) |
| 3,35 s | El logotip puja del seu marc i l'estel de la «i» fa una espurna (vibració lleu) |
| 3,55 s | El contingut entra en cascada, 60 ms entre elements |
| 4,5 s | Fi |

- **Modes** (`useIntro`): sencera el primer cop (es guarda a AsyncStorage, `talaia:intro-vista`), curta a partir de 3,15 s les altres vegades, i quieta i ja acabada amb «reduir moviment». Un toc al cel la salta (350 ms). Per veure-la sencera: `/benvinguda?intro=sencera`.
- **Després continua viva:** els estels parpellegen i es mouen amb el giroscopi (paral·laxi de ±14 px), l'estel de la torre respira, cada 5,2 s passa un estel fugaç i, si es toca el cel, en surt un des del dit.
- **Sortida** (`motion.leave`): salt a la velocitat de la llum cap a l'estel de la torre, amb raigs, el cel que s'hi apropa i un flaix; després l'app entra amb una fosa. Amb «reduir moviment», una fosa curta.

**El que hem après amb Skia i els worklets**

- Skia compila els pipelines de la GPU el primer cop que dibuixa una cosa, i això atura la imatge (~0,7 s al simulador). Per això el que surt més tard es dibuixa des del principi amb opacitat 1/255 (`WARM` a `SkyCanvas.tsx`) i la línia de temps espera 300 ms (`INTRO_LEAD`).
- Dins d'un worklet, cap funció fletxa que no capturi res: el React Compiler la treu fora del component (`_temp`), deixa de ser worklet i l'app peta al fil de la interfície. Cal fer-ne una funció de mòdul amb `'worklet'`.
- Res d'`usePathValue`: es torna a disparar a si mateix. Un camí fix es passa com a text SVG; un d'animat, amb `useDerivedValue` i `Skia.PathBuilder`.
- A Jest, Skia corre sobre CanvasKit (`@shopify/react-native-skia/jestEnv.js`): els shaders es compilen de debò als tests.

## Mapa

Estil nocturn propi sobre les tessel·les vectorials de l'ICGC, recolorit amb aquesta paleta (aigua i terreny en blaus `nit`/`crep`, etiquetes `boira`). Atribució ICGC + OpenStreetMap obligatòria. Implementat a `apps/mobile/src/features/map/style/nightStyle.ts` (TG-89): terra `card`, aigua `nit`, vegetació `sheet`, carreteres `linia` (les principals `crep`), edificis `crep`, etiquetes `lluna`/`boira` sobre halo `nit`, terreny 3D amb ombrejat i cel de nit amb boira a l'horitzó (cel `nit`, horitzó `crep`, boira `card`; [ADR-0015](decisions/0015-mapa-dom-component.md)).

## Regles

- Cap color, mida de font o espaiat escrit a mà a les pantalles: sempre des dels tokens del tema.
- Contrast mínim WCAG AA per al text: ho comprova `core/theme/__tests__/contrast.test.ts` (RNF05, `docs/rnf.md`). `tap` sobre `crep` (3,9:1) només val per a text gran.
- Tots els textos visibles passen per i18n.
