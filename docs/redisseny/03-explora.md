# 03 · Explora

**Pantalles:**
- 05A Explora: [captura](pantalles/05A-explora.jpg), node `114:598`
- 06 Què vols veure?: [captura](pantalles/06-que-vols-veure.jpg), node `114:899`
- 07B Ajusta la cerca: [captura](pantalles/07B-ajusta-la-cerca.jpg), node `115:1037`
- 15 Explora quan surts aquesta nit: [captura](pantalles/15-explora-amb-pla.jpg), node `115:1172`

Explora passa de ser un formulari de quatre camps a ser una sola pregunta. A sota hi ha el que té valor sense haver de fer res: el millor lloc d'aquesta nit, el que passa aquesta setmana i els teus plans (troballes 13, 17, 18 i 22).

## Què hi ha avui

`features/explore/ExploreScreen.tsx` i `useExploreViewModel.ts` tenen, per aquest ordre:
- el títol «Què vols veure?»;
- la graella de set objectius (`GoalCard`), quatre amb «Aviat»;
- «Des d'on surts» (`useOriginField`);
- «Quan», amb el segmentat i `CalendarSheet`;
- la franja horària (`TimeRangeSheet`);
- la distància (`Slider`);
- el botó «Troba el millor lloc».

En tocar el botó, es fa `router.push('/recomanacions', …)` amb `objectiu`, `lat`, `lon`, `data`, `desDe`, `finsA`, `tempsMaxim` i `lloc` (`useExploreViewModel.ts:104`). Els resultats són `MapScreen` amb `RecommendationsHeader` i `RecommendationsSheet`.

---

## TG-316

**Qui:** Martina · **Quan:** 07–08/12 · **Hores:** les del Taiga · **Tasca nova** (US120 [TEC])

### Què has de fer

1. **Model sense React.** Treu la construcció de la consulta del ViewModel i fes-ne `buildRecommendationsQuery(choice, defaults)` a `exploreModel.ts`. Els valors per defecte són els d'ara: la ubicació actual o l'última, aquesta nit, la franja de sempre i la distància de sempre. La fan servir 05A, 06 i 07B. Amb tests.
2. **05A, inici d'Explora**, de dalt a baix:
   - `Screen` amb el títol «Explora» i el subtítol «On i quan mirar el cel».
   - **El lloc de `TonightPlanCard`**, que omple la TG-297. Deixa el component creat i que, de moment, retorni `null`.
   - **La pregunta.** Una càpsula ampla (fons `sheet`, vora `vora`, icona de cerca en `far`) amb «Què vols veure?», que obre 06. A la dreta, un xip amb la nit triada («Aquesta nit ▾») que obre 07B.
   - **«Aquesta nit, a prop teu».** Una targeta amb el primer resultat de la consulta per defecte: el primer interès de `talaia:interessos` (TG-300) o, si no n'hi ha, «Cel estrellat». Hi va el nom, el municipi i el temps en cotxe, l'`IndexIndicator` i el millor moment. Si la resposta de l'API dona la Lluna, una línia amb la Lluna. Si no la dona, no la inventis. «Obre la fitxa» porta a `punt/[id]` amb `des=explora`, `data`, `inici` i `fi`. Mentre carrega, un `Skeleton`. Si no hi ha ubicació, «Digues d'on surts», que obre el camp d'origen. Si hi ha un error, `StateMessage` amb «Torna-ho a provar».
   - **«Constel·lacions».** Una targeta compacta obre directament la llista de la nit actual o propera, independentment dels filtres de cerca (TG-334).
   - **«Aquesta setmana al cel».** Una llista horitzontal amb els fenòmens dels pròxims set dies, del mateix repositori que el Calendari. Si n'hi ha d'interessos de l'usuari, van primer. Si no n'hi ha cap, el pròxim. En tocar-ne un, es va als resultats del fenomen, com fa «On veure-ho» al Calendari (`useEventRecommendations`).
   - **El lloc de `PlansSection`**, que omple la TG-297. Deixa el component creat i que retorni `null`.
   - Fora el formulari, la graella amb «Aviat» i «Troba el millor lloc».
   - **Les alertes:** un botó amb una campaneta a la capçalera, a dalt a la dreta, que obre `alertes` (afegit de l'equip del 07/12). Substitueix el «Crea una alerta» del final d'Explora.
3. **06, «Què vols veure?».** Un `Sheet` gairebé de pantalla completa, amb el títol «Què vols veure?» i «Cancel·la». No té camp de text, perquè aquest sprint no es busca escrivint. Té tres seccions:
   - **«Aquesta setmana al cel»:** els fenòmens de la setmana, en files.
   - **«Què vols veure»:** una graella de 2 × 3 amb els objectius que funcionen. Les constel·lacions tenen un accés propi a Explora (TG-334).
   - **«Llocs»:** com a molt tres dels teus miradors o favorits.

   Un toc en un objectiu o un fenomen va directe als resultats amb els valors per defecte. Un toc en un lloc obre la seva fitxa.
4. **07B, «Ajusta la cerca».** Un `Sheet` sobre els resultats, que s'obre amb un botó «Filtres» (icona de lliscadors, etiqueta «Ajusta la cerca») a la capçalera dels resultats (`RecommendationsHeader`). També s'obre amb el xip de la nit de 05A. Té:
   - «Quina nit», un `SegmentedControl` amb «Aquesta nit», «Demà», la data triada i «Un altre dia» (que obre `CalendarSheet`);
   - «Hores», una fila amb el valor que obre `TimeRangeSheet`;
   - «D'on surts», una fila que fa servir `useOriginField`;
   - «Fins a quina distància», amb el `Slider` i el valor a la dreta;
   - «Restableix» a dalt;
   - el botó principal «Mostra els resultats», que actualitza els paràmetres de la ruta de resultats (`router.setParams`).

   Reaprofita els components de `features/explore`.
5. **La llegenda als resultats.** Sota la consulta, una càpsula amb «Índex sobre 100: com més alt, millor es veu».

### Textos (ca)

| Clau (suggerida) | Text |
|---|---|
| `explore.title` · `explore.subtitle` | Explora · On i quan mirar el cel |
| `explore.ask` | Què vols veure? |
| `explore.tonightNear` · `explore.openPoint` | Aquesta nit, a prop teu · Obre la fitxa |
| `explore.thisWeek` | Aquesta setmana al cel |
| `explore.noOrigin` | Digues d'on surts |
| `explore.sheet.cancel` · `explore.sheet.goals` · `explore.sheet.places` | Cancel·la · Fenòmens · Els teus favorits (canviat a la prova del 08/12: «Què vols veure» repetia el títol, i «Llocs» no deia d'on surten) |
| `explore.adjust.title` · `explore.adjust.reset` | Ajusta la cerca · Restableix |
| `explore.adjust.night` · `…tonight` · `…tomorrow` · `…otherDay` | Quina nit · Aquesta nit · Demà · Un altre dia |
| `explore.adjust.hours` · `…allNight` | Hores · Tota la nit |
| `explore.adjust.origin` · `…distance` · `…byCar` | D'on surts · Fins a quina distància · {{time}} en cotxe |
| `explore.adjust.cta` | Mostra els resultats |
| `recommendations.legend` | Índex sobre 100: com més alt, millor es veu |

### Criteris d'acceptació

- [ ] Explora ensenya el millor lloc d'aquesta nit sense tocar res, i la pregunta és el primer element que es pot tocar.
- [ ] Amb un toc des de 06 es veuen resultats, i els valors per defecte es poden canviar a 07B.
- [ ] No queda cap objectiu amb «Aviat».
- [ ] Hi ha els llocs de `TonightPlanCard` i `PlansSection`, buits.
- [ ] Hi ha els estats de càrrega, error i sense ubicació.
- [ ] Les claus que ja no fa servir cap pantalla, esborrades de les tres llengües.

### Tests

- `buildRecommendationsQuery`.
- El ViewModel: la targeta d'aquesta nit, els estats, l'ordre per interessos i la navegació amb els paràmetres.
- 07B: que canviar un valor actualitza la ruta.
- Els tests de presentació, i les files de `testing-ui-inventari.md` d'Explora i dels resultats.

### Fronteres

- `TonightPlanCard` i `PlansSection` són de la TG-297. Només crees els fitxers buits i el lloc on van.
- L'enrere «‹ Explora» dels resultats és de la TG-314, i «Llista», de la TG-305.

---

## TG-297

**Qui:** Vinyet · **Quan:** 09–10/12, després de la TG-316 · **Pantalles:** 05A (secció «Els teus plans») i 15

### Què has de fer

1. **`features/explore/PlansSection.tsx`.** Si hi ha plans propers, la secció «Els teus plans», amb un o dos. Cada pla és una targeta amb la caixa de data, «{{fenomen}} al {{punt}}» i «Surts a les {{hora}} · {{índex}}/100». En tocar-la, `pla/[id]` amb `des=explora`. Sense plans, la secció no surt.
2. **`features/explore/TonightPlanCard.tsx` (pantalla 15).** Si un pla és d'aquesta nit i encara no s'ha acabat, una targeta a dalt de tot, amb fons `crep` i vora `far`. Hi va:
   - «Aquesta nit surts»;
   - el nom del pla;
   - «Surts d'aquí a {{durada}}» i «A les {{hora}} · {{temps}} en cotxe»;
   - l'`IndexIndicator`;
   - «Com arribar» (principal), que obre el mateix que «Com arribar» a la fitxa;
   - «Obre el pla» (secundari).

   El compte enrere es refresca cada minut amb un `setTimeout` que es torna a armar després de cada actualització, no amb `setInterval`, i només amb la pantalla enfocada.
3. Les dades surten de `plansRepository`, sense endpoints nous.

### Textos (ca)

Els teus plans · Surts a les {{hora}} · Aquesta nit surts · Surts d'aquí a {{durada}} · A les {{hora}} · {{temps}} en cotxe · Com arribar · Obre el pla

### Criteris d'acceptació

- [ ] Amb un pla demà, surt a «Els teus plans»; amb un pla aquesta nit, surt la targeta de dalt; sense plans, res.
- [ ] Des d'Explora, el pla s'obre amb un toc (troballa 22).

---

## Constel·lacions (TG-210, TG-211 i TG-213)

Segueixen els mateixos patrons que el fenomen ([06-calendari.md](06-calendari.md)):

- **TG-210 (Vinyet), la llista** ([mockup 15 de la Inception](https://www.figma.com/design/PlPp0IGFIgROtXQMvNrNyE?node-id=72-442)):
  - s'hi entra des de la targeta «Constel·lacions» d'Explora (TG-334);
  - és una ruta de la pila d'Explora (`(tabs)/(explora)/constellacions`), amb la barra inferior i `ScreenHeader` amb `back.to = "Explora"`;
  - mentre no estigui fusionada, la casella no surt.
- **TG-211 (Martina), la fitxa:** és com la del fenomen, amb `back.to` = «Constel·lacions» i dos botons a baix: «Apunta al cel» (secundari, de la TG-247) i «On veure-la» (principal, de la TG-213). Si una de les dues tasques encara no hi és, el seu botó no surt.
- **TG-213 (Mohamed):** «On veure-la» porta als resultats amb l'objectiu de la constel·lació. L'enrere dels resultats diu el nom de la constel·lació. Depèn de les recomanacions per a una constel·lació, que són la TG-212 (Hugo, 03–04/12): fins que no hi siguin, el botó no surt.
