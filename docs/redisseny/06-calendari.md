# 06 · Calendari i fitxa del fenomen

**Pantalles:**
- 16 Calendari: [captura](pantalles/16-calendari.jpg), node `118:1933`
- 17 Fitxa del fenomen: [captura](pantalles/17-fenomen.jpg), node `118:2058`

## Què hi ha avui

- **El Calendari** (`features/calendar/CalendarScreen.tsx` i `useCalendarViewModel.ts`) té, a dalt, la graella del mes (`MonthCalendar`), els filtres i, a sota, la llista de fenòmens. Les fletxes per canviar de mes són petites i el lliscament no es descobreix (troballa 14). Un fenomen passat i un de futur es veuen gairebé iguals (troballa 27).
- **La fitxa del fenomen** (`features/event/EventDetailScreen.tsx`) té el seu propi enrere, «Torna al calendari». «On veure-ho» va a `calendari/recomanacions` (`useEventRecommendations.ts`).

---

## TG-317

**Qui:** Vinyet · **Quan:** 04–08/12 · **Hores:** 3 · **Tasca nova** (US120 [TEC])

1. **16, Calendari en llista.** De dalt a baix:
   - `Screen` amb el títol «Calendari» i el subtítol «Què passa al cel».
   - Els filtres d'ara, com a xips.
   - **«Aquesta setmana»:** una targeta amb vora `far` i el fenomen més destacat dels pròxims set dies. Si no n'hi ha cap, el pròxim. Té:
     - la caixa de data, en `far`;
     - el nom (`title`);
     - una frase amb la descripció curta que ja dona l'API;
     - «On veure-ho» (principal), amb el mateix destí d'ara;
     - «Apunta al cel» (secundari, de la TG-247), que no surt fins que la TG-247 i la TG-246 hi siguin.
   - **El mes.** Una fila amb «{{mes}} {{any}}» i un botó «Mes ▾» que desplega o plega `MonthCalendar`. Per defecte està plegat. Quan està desplegat, les fletxes tenen la mida de tacte mínima (`sizes.touch`).
   - **La llista** dels fenòmens del mes, cadascun amb la caixa de data, el nom, una línia i la icona de la categoria (`phenomenonAppearance.ts`). Un toc obre la fitxa. Els passats van amb opacitat reduïda i el text «Ja ha passat», que no depèn només del color.
2. **17, fitxa del fenomen.**
   - L'enrere és el `BackButton` amb `to="Calendari"` i `fallback` a la pestanya Calendari (TG-314). Treu el botó propi i la clau `event.back`.
   - Hi ha el cel d'ara (`EventSky`), el títol i «{{tipus}} · {{nit}}».
   - Fins a tres dades en caselles, només les que dona l'API: la taxa («Fins a {{n}}» / «estels per hora»), el millor moment i la Lluna.
   - «Com observar-ho», en un paràgraf, amb el text que ja hi ha.
   - L'enllaç «Avisa'm si serà bona nit» obre `nova-alerta` amb l'objectiu del fenomen. Només surt si el fenomen en té un a «Què vols veure?»: avui, les pluges d'estels (`pluja_estels`), i els eclipsis quan deixin de ser «Aviat». La fase lunar, les conjuncions i la superlluna no en tenen cap. Una alerta no té data: avisa la nit que l'índex d'aquell objectiu hi arribi, sigui aquesta pluja o una altra. Ho prepara la TG-318: fins que no hi sigui, no surt.
   - A baix, just a sobre de la barra: «Apunta al cel» (secundari, TG-247) i «On veure-ho» (principal).
   - **Si el fenomen ja ha passat,** els dos botons no surten. Hi surt «Ja ha passat» i, si n'hi ha, «El pròxim: {{data}}», que obre la pròxima vegada (troballa 27).

**Textos (ca):** Calendari · Què passa al cel · Aquesta setmana · On veure-ho · Apunta al cel · Mes · Ja ha passat · El pròxim: {{data}} · Fins a {{n}} · estels per hora · El millor moment · Com observar-ho · Avisa'm si serà bona nit

### Ajustos acordats a la TG-317 (07/12/2026)

La revisió amb Vinyet concreta les diferències respecte de la proposta inicial i del mockup:

- **Destacat:** «En els propers dies» quan el màxim següent és dins dels set dies; «Pròxim fenomen» si és posterior. Es tria el pròxim màxim (o inici si no en té); amb precisió de dia, es manté durant tot aquell dia civil de Catalunya. Es tenen en compte els tipus filtrats; la resposta pública no dona una classificació de rellevància. La data queda al costat de l'etiqueta i del títol; la descripció es plega amb un control +/− dins d'un cercle discret.
- **Filtres:** desplegable sota «Què passa al cel», amb selecció múltiple. «Tots els fenòmens» és una opció global circular separada de les caselles dels tipus. Amb tots seleccionats, els textos dels tipus s'atenuen però les icones mantenen el color. El botó tancat conserva els colors habituals.
- **Passats:** en un mes anterior, «Mostra els passats» està activat i bloquejat. En tornar al mes actual o futur, es recupera la preferència manual.
- **Mes:** «Mes» amb icona de calendari obre un full amb la graella i fletxes grans. Navegar-hi no canvia la llista fins a confirmar «Veure aquest mes/dia». Inclou «Torna al mes actual». En triar un dia, el resum és «Desembre 2026 · Dia 9», amb «Mostra tot el mes» a sota. En confirmar es limita el desplaçament a la capçalera del mes, sense afegir alçada artificial al contingut.
- **Períodes:** la llista mostra el rang abreujat amb un color diferent de la descripció. En seleccionar un dia, inclou els fenòmens actius aquell dia; els que hi tenen el màxim apareixen primer i ressaltats. La graella només posa punts al dia del màxim (o inici si no en té).
- **Fitxa:** cel integrat fins a dalt, enrere comú només amb icona i etiqueta accessible «Enrere, Calendari», i el mateix degradat de protecció de la barra d'estat que la fitxa del punt. Sota el títol només hi ha el tipus, amb icona i color de categoria; la data no es repeteix al subtítol.
- **Dades de la fitxa:** dues caselles que reparteixen l'amplada: «Quan» (dia o període, amb la franja horària coneguda també si passa en un sol dia) i «Millor moment» quan es coneix. Si el fenomen dura un sol dia, el millor moment només mostra l'hora precisa; si dura més, mostra dia i hora disponible. No s'inventen hores quan només es coneix el dia. Les nits amb horari conegut es formulen com «Nit del … al …».
- **Textos de la fitxa:** «Què veuràs», «Aquesta vegada» i «Com observar-ho», segons les dades disponibles; cos de text diferenciat dels títols i font amb icona d'informació. No es mostren caselles de taxa o Lluna que el contracte del detall no proporciona.
- **Passats a la fitxa:** «Ja ha passat» dins d'una superfície discreta sense acció. «El pròxim» queda pendent de disposar d'una identificació fiable de la següent ocurrència; no s'infereix només pel tipus de fenomen.

**Criteris actualitzats:**

- [x] El Calendari mostra el fenomen destacat i «On veure-ho», amb descripció plegable.
- [x] El filtre permet combinar tipus i tornar a «Tots els fenòmens».
- [x] El selector mensual mostra la graella, té controls tàctils grans i aplica la navegació en confirmar.
- [x] Els passats s'identifiquen explícitament i es mostren automàticament als mesos anteriors.
- [x] Un dia seleccionat inclou fenòmens actius durant aquell dia; els punts només indiquen el màxim o inici.
- [x] La fitxa mostra dia/període i millor moment sense repetir la data sota el títol ni inventar precisió.
- [x] La fitxa torna al Calendari amb l'enrere comú i manté amagades les accions de tasques encara no integrades.

**Comprovació visual:** Vinyet confirma el 07/12/2026 la revisió del Calendari i la fitxa en iPhone, iOS 27.2.1, Expo Go, ca/es/en i mida de text per defecte. Pendents: Android i text ampliat. Les captures compartides durant la revisió no estan arxivades al repositori.

**Tests:** el ViewModel (el fenomen destacat i els passats), el plegat del mes, i la fitxa d'un fenomen passat i d'un de futur.

**Fronteres:** l'acció d'«Apunta al cel» és de la TG-247, i la de l'alerta, de la TG-318. Aquí només els poses on van i els amagues mentre no hi siguin.

---

## TG-247

**Qui:** Mohamed · **Quan:** fins al 12/12

El botó «On mirar» es diu **«Apunta al cel»**, com diu el vocabulari. És secundari i va:
- a la targeta «Aquesta setmana» del Calendari;
- a la fitxa del fenomen, al costat d'«On veure-ho»;
- a la fitxa de la constel·lació (TG-211), al costat d'«On veure-la»;
- a la fila «Apunta al cel» del pla (TG-303).

Obre la vista AR (TG-246), que és una tasca modal, amb l'objectiu per paràmetre. Mentre la TG-246 no hi sigui, el botó no surt.
