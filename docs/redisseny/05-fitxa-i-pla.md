# 05 · De la fitxa al pla

**Pantalles:**
- 11 Fitxa del punt: [captura](pantalles/11-fitxa-del-punt.jpg), node `117:1521`
- 12A Nou pla: [captura](pantalles/12A-nou-pla.jpg), node `117:1672`
- 13 Pla desat: [captura](pantalles/13-pla-desat.jpg), node `118:1720`
- 14 El pla: [captura](pantalles/14-el-pla.jpg), node `118:1799`
- 19B Els meus plans, buit: [captura](pantalles/19B-els-meus-plans-buit.jpg), node `128:2789`

El camí de «vull veure això» fins a tenir un pla. Avui té 8 tocs, perd el fenomen pel camí i acaba en un atzucac. Ha de quedar en 6, sense tornar a demanar res, i amb el pla a l'abast.

## Què hi ha avui

- **La fitxa** (`features/point/PointDetailScreen.tsx` i `usePointDetailViewModel.ts`) rep només l'`id`, i sempre ensenya aquesta nit (troballa 19). El cor (`FavoriteButton`) és petit i se'n va en desplaçar la pantalla (troballa 23). «Crea un pla» fa `router.push('/pla/nou', { puntId, inici, fi })`, sense el fenomen (`usePointDetailViewModel.ts:369`).
- **El nou pla** (`features/plans/NewPlanScreen.tsx` i `useNewPlanViewModel.ts`) és un formulari. Tot i que ja accepta `esdevenimentId` (`app/pla/nou.tsx`), ningú no li'n passa cap, i en desar fa `router.back()` (`useNewPlanViewModel.ts:70`).
- **`pla/[id]`** és el formulari d'edició (`EditPlanScreen`). No hi ha una fitxa del pla.
- **Els meus plans buit** no té cap acció.

---

## TG-315

**Qui:** Joan · **Quan:** 05–07/12, després de la TG-314 · **Hores:** 4

1. **El context arriba a la fitxa.**
   - `punt/[id]` accepta `esdevenimentId`, `data` (la nit) i `des`.
   - Qui hi porta els passa: `useRecommendationsViewModel.ts:139` (resultats d'Explora i del Mapa), `useEventRecommendations.ts` (del fenomen), Explora (TG-316) i el Mapa (TG-305).
   - La fitxa calcula amb aquella nit.
   - A sota del títol hi ha una càpsula `crep` amb la icona del fenomen, «Per a les {{fenomen}} · nit de {{data}}» i «Canvia», que obre el selector de nit (`CalendarSheet`).
   - Sense fenomen, «Per a la nit de {{data}}».
2. **«Planifica aquesta nit»** (abans «Crea un pla») passa a `pla/nou` el `puntId`, l'`esdevenimentId`, la `data`, l'`inici` i el `fi`.
3. **12A, nou pla com a confirmació.** `NewPlanScreen` deixa de ser un formulari. Té:
   - el títol «El teu pla» i, a sota, «L'hem omplert amb el que miraves. Toca una fila per canviar-la.»;
   - una targeta de `ListRow` (TG-314), cadascuna amb el seu valor a la dreta, que obre el full que ja hi ha per canviar-lo:
     - Què veuràs, amb el fenomen, o «Qualsevol cel ras» si no n'hi ha (`EventSheet`);
     - On, amb el punt (`PointSheet`);
     - Quina nit, amb la data i l'índex d'aquella nit;
     - Hores, amb l'inici i el final;
     - Sortida, amb l'hora i d'on (`DepartureTimeSheet`);
   - **«Afegeix-lo al calendari del mòbil»**, amb un interruptor que fa servir el que ja hi ha de la TG-158 (`usePlanCalendar`). Al Figma diu «Avisa'm per sortir», però **no hi ha avisos de sortida**, i el calendari del mòbil fa aquesta feina;
   - «Després el podràs compartir amb un codi», només quan hi hagi la TG-303;
   - «Desa el pla» (principal) i la ✕ de la tasca (TG-314).
4. **13, pla desat.** En desar, la mateixa ruta modal passa a l'estat final. Ja no hi ha `router.back()`. Hi surt:
   - la icona ✓ dins d'un cercle `crep` amb vora `far`;
   - «Pla desat»;
   - «{{nom del pla}}, nit de {{data}}.»;
   - «Convida-hi algú», amb el codi, quan hi hagi la TG-303;
   - «Veure el pla» (principal), que tanca el modal i obre `pla/[id]` amb `des=plans`;
   - «Torna a la fitxa» (text).

   Amb «reduir moviment», sense animació.
5. **19B, llistes buides amb sortida.**
   - **Els meus plans buit:** icona de calendari, «Encara no tens cap pla», «Quan en desis un, sortirà aquí i a l'inici d'Explora.», «Busca on anar aquesta nit» (principal, porta a la pestanya Explora) i, quan hi hagi la TG-303, «Uneix-te a un pla amb un codi».
   - Els plans fets, buits, i els miradors o favorits buits fan igual, amb un botó cap a on se n'aconsegueixen: Explora o Mapa.
6. **Vocabulari.** Als tres idiomes, canvia els textos de la interfície que no segueixen el [vocabulari](../navegacio.md#vocabulari):
   - «esdeveniment» → «fenomen»;
   - «Punt de sortida», «Des d'on surts» i «On ets ara» → «D'on surts»;
   - «Torna al …» → l'enrere de la TG-314.

   Només els textos. No canviïs noms de codi ni de l'API.

**Textos (ca):** Per a les {{fenomen}} · nit de {{data}} · Per a la nit de {{data}} · Canvia · Planifica aquesta nit · El teu pla · L'hem omplert amb el que miraves. Toca una fila per canviar-la. · Què veuràs · On · Quina nit · Hores · Sortida · {{hora}} de {{lloc}} · Afegeix-lo al calendari del mòbil · Després el podràs compartir amb un codi. · Desa el pla · Pla desat · Veure el pla · Torna a la fitxa · Encara no tens cap pla · Quan en desis un, sortirà aquí i a l'inici d'Explora. · Busca on anar aquesta nit

**Criteris:**
- [ ] Des d'un fenomen del Calendari, el pla es fa amb 6 tocs i el fenomen ja ve triat.
- [ ] La fitxa oberta des d'un fenomen d'una altra nit ensenya aquella nit.
- [ ] En desar, «Veure el pla» obre el pla.
- [ ] Cap llista buida es queda sense un botó.

**Tests:** el ViewModel de la fitxa amb el context, el nou pla omplert amb els paràmetres, l'estat desat, i les llistes buides.

---

## TG-296

**Qui:** Vinyet · **Quan:** 02–03/12

El cor de la fitxa va fix a la capçalera, a la dreta i al costat de «Comparteix», i no se'n va en desplaçar la pantalla. És el component d'icona rodó de 44, i quan està desat, el cor és ple i en `far`. Les etiquetes són «Desa als favorits» i «Treu dels favorits». El cor gestiona el favorit del punt; no crea cap mirador personal.

---

## TG-295

**Qui:** Vinyet · **Quan:** fins al 02/12

Si per a la nit de la fitxa no hi ha índex, l'`IndexIndicator` diu «No disponible» i una línia ho explica. No s'ensenyen mai les dades d'avui com si fossin d'una altra nit. Amb la TG-315, la nit arriba per paràmetre.

---

## TG-217 i TG-219

**Qui:** Martina · **Quan:** fins a l'11/12

Les fotos van a la fitxa del punt, després dels factors, en una secció «Fotos»:
- una galeria horitzontal de les aprovades (TG-219);
- «Afegeix una foto» (TG-217): un quadrat amb un «+», de la mida de les miniatures, al final de la fila de la galeria. Surt també quan encara no hi ha cap foto i obre el selector.

No toquis la capçalera ni els botons de baix.

---

## TG-303 i TG-304

**Qui:** Joan · **Quan:** 09–12/12

1. **`pla/[id]` passa a ser la fitxa del pla (14).** L'edició va a una ruta modal nova (`pla/[id]/edita`), amb `EditPlanScreen`, que s'obre amb «Edita» a la capçalera. Ho fa la TG-303, que és la primera.
2. **La fitxa del pla** té:
   - `ScreenHeader` amb `back.to` segons `des` (per defecte, «Els meus plans») i «Comparteix» a la dreta;
   - el títol «{{fenomen}} al {{punt}}» i «Nit de {{data}}»;
   - la targeta del compte enrere (`crep`): «Falten {{n}} dies» o «Surts d'aquí a {{durada}}», i «Surts a les {{hora}} de {{lloc}} · {{temps}} en cotxe»;
   - l'`IndexIndicator`, amb «Previsió per a aquella nit. Actualitzada fa {{temps}}.»;
   - una targeta de `ListRow`:
     - Com arribar;
     - Apunta al cel (TG-246);
     - Xat del pla, amb el nombre de persones (TG-304);
     - Codi per unir-s'hi (TG-303);
     - Al calendari del mòbil.
   - el botó principal: «Com arribar» abans de la nit, i «Registra l'observació» durant la franja del pla (TG-201).

   **Estat a 12/12:** la fitxa del pla (TG-303) no té l'`IndexIndicator`, la fila «Al calendari del mòbil» ni «Registra l'observació»: el registre s'obre des de l'edició d'un pla acabat (en mode lectura), des de la fitxa del punt i des de l'historial. «Apunta al cel» espera la TG-246.
   - la barra inferior, amb Perfil marcat (`StackTabBar`, TG-314).

   Les files i els botons de tasques que encara no hi són no surten.
3. «Uneix-te a un pla amb un codi» va a Els meus plans (19), a sota de la llista, com a botó secundari.
