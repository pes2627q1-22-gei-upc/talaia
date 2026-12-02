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

Els textos de sota, en català, castellà i anglès, i on surt cada pas. El català és definitiu.

### TG-300 · Implementació

1. **Ruta `primer-cop`**, nova i a pantalla completa, sense barra, que puja des de baix. S'obre un cop, després del primer inici de sessió, si a AsyncStorage no hi ha `talaia:primer-cop`. Té una barra de progrés de tres trossos i «Salta» a dalt a la dreta, que la tanca i la marca com a feta. Un pas per pantalla, amb el botó principal a baix.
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
   - «Escriu un poble» obre el cercador de poblacions que ja fa servir Explora.

   Si es denega el permís, es continua igual.
4. **Pas 04, Avisos.** Ensenya dos avisos d'exemple.
   - «Sí, avisa'm» demana el permís amb `usePushPermission()`, com la #212. No cridis `usePushRegistration`: el munta el proveïdor una sola vegada, i una segona instància tornaria a registrar el token. Res de lògica nova de permisos.
   - «Ara no» continua sense demanar-lo.

   Tots dos acaben el primer cop i porten a `(tabs)`.
5. **04B, Les quatre pestanyes.** És una capa damunt de `(tabs)`, no una ruta:
   - el fons, `nit` amb opacitat;
   - la barra de baix, a sobre de la capa i ressaltada amb una vora `far`;
   - una targeta amb les quatre pestanyes i «Comença per Explora».

   Surt després del pas 04, i quan es toca Perfil → Tutorial. Es pot tancar tocant una pestanya, que hi porta. Desa `talaia:tour-pestanyes`.
6. **Pista del Mapa (08).** El primer cop que s'obre la pestanya Mapa, una targeta a baix (fons `crep`, vora `far`) amb «D'acord». Desa `talaia:pista-mapa`.
7. **Perfil → Tutorial** (la fila la deixa preparada la TG-314) torna a ensenyar 04B i esborra `talaia:pista-mapa`.
8. Amb «reduir moviment», tot entra amb una fosa i prou.

### TG-301 · Tests

- `onboardingModel`: quan s'ha d'ensenyar, què es desa i com se salta.
- El ViewModel: no torna a sortir, «Salta» ho marca tot com a fet, «Sí, avisa'm» crida `requestPermission` una vegada i «Ara no» no la crida.
- La pantalla 04B: totes quatre files i el focus de VoiceOver a la targeta.

## Textos (ca)

| Pas | Text |
|---|---|
| 02 títol | Què t'agrada mirar? |
| 02 explicació | Ho farem servir per triar què et surt a l'inici i quines alertes et proposem. Pots triar-ne més d'un. |
| 02 opcions | Pluges d'estels · Cel estrellat · La Lluna · Postes de sol · Constel·lacions · Via Làctia |
| comú | Continua · Salta · {{n}} de 3 |
| 03 títol | D'on surts normalment? |
| 03 explicació | Ho fem servir per calcular a quanta estona és cada lloc. La ubicació no surt del mòbil. |
| 03 botons | Fes servir la meva ubicació · Escriu un poble |
| 04 títol | Et podem avisar quan valgui la pena? |
| 04 explicació | Només del que triïs: una pluja d'estels, una nit molt clara o l'hora de sortir cap a un pla. |
| 04 avís 1 | Gemínides: cel ras aquesta nit — Serra del Montsec, 87/100. Surt a les 23:35 per arribar-hi a temps. |
| 04 avís 2 | Hora de sortir — El teu pla de les Gemínides comença d'aquí a 2 hores. |
| 04 peu | Ho pots canviar quan vulguis al Perfil. |
| 04 botons | Sí, avisa'm · Ara no |
| 04B títol | Talaia té quatre llocs |
| 04B explicació | Són a la barra de baix i hi són sempre. Toca'n un per anar-hi. |
| 04B files | Explora: On i quan anar. Comença aquí. · Mapa: Tots els punts i qualsevol lloc. · Calendari: Què passa al cel aquest mes. · Perfil: Els teus plans, alertes i trofeus. |
| 04B botó i peu | Comença per Explora · Ho pots tornar a veure a Perfil → Tutorial. |
| 08 pista | Toca qualsevol lloc del mapa — Et diem com es veurà el cel des d'allà, encara que no sigui un punt. — D'acord |

Els avisos d'exemple són il·lustratius, però han de tenir el format real dels avisos de l'API (TG-154).

## Criteris d'acceptació

- [ ] La primera vegada, després d'entrar, surten els tres passos i després 04B. La segona vegada, no.
- [ ] «Salta» porta directament a l'app i no torna a sortir.
- [ ] «Sí, avisa'm» mostra el diàleg del sistema, i després les alertes avisen. Ho comproves al mòbil amb una alerta que es compleixi.
- [ ] La pista del Mapa surt només el primer cop.
- [ ] Perfil → Tutorial torna a ensenyar 04B.
- [ ] Mode nit, text gran i VoiceOver es veuen i s'escolten bé.

## Fronteres

- No canviïs l'ordre ni el contingut d'Explora: és la TG-316, que llegeix `talaia:interessos` si hi és.
- No canviïs la fila «Tutorial» del Perfil (TG-314): només li dones el destí.
