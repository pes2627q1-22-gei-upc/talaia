# Redisseny: què fa cadascú i com

Aquesta carpeta diu com s'implementa el redisseny de la TG-313, tasca per tasca. Serveix per a les persones i per als agents d'IA que programen amb elles.

- **Per què** és així: [`estudi.md`](estudi.md), [`../navegacio.md`](../navegacio.md) i l'[ADR-0043](../decisions/0043-navegacio-app.md).
- **Com és cada pantalla:** el Figma de mockups, a la pàgina [«Redisseny · Pantalles»](https://www.figma.com/design/PlPp0IGFIgROtXQMvNrNyE?node-id=112-496). És un prototip clicable (Presenta ▶). Les captures són a [`pantalles/`](pantalles/).

> **Si ets un agent d'IA:**
> 1. Llegeix aquest fitxer sencer.
> 2. Busca la teva tasca a la [taula de tasques](#tasques) i llegeix només l'apartat de la seva especificació.
> 3. Abans d'escriure codi, mira la pantalla: amb el MCP de Figma, `get_design_context` o `get_screenshot` amb `fileKey` `PlPp0IGFIgROtXQMvNrNyE` i el `nodeId` de la [taula de pantalles](#pantalles); sense, la captura de `pantalles/`.
> 4. Implementa només el que diu la teva tasca, encara que a la mateixa pantalla hi surtin coses d'altres. Les fronteres són a cada especificació. Si n'has de travessar una, para i pregunta.
> 5. Si el Figma i l'especificació no coincideixen, mana l'especificació. Si no ho resol, pregunta a en Joan, responsable del redisseny.

## Regles per a totes les tasques

Valen per a qualsevol pantalla que toquis. Són les regles de [`../navegacio.md`](../navegacio.md#regles-de-navegació), dites com es programen.

1. **Una feina per pestanya**, dita al subtítol de `Screen`: Explora «On i quan mirar el cel», Mapa «Punts, miradors i qualsevol lloc» (pendent: la pestanya Mapa encara no té subtítol), Calendari «Què passa al cel» i Perfil «El que has desat i el teu compte».
2. **Tornar.** Sempre amb `BackButton` i la prop `to`, que és el títol de la pantalla d'on vens: «‹ Resultats». No facis botons d'enrere propis. El `BackButton` amb `to` el fa la TG-314; mentre no estigui fusionada, fes servir el d'ara i deixa-hi `// TODO(TG-314): to="…"`.
3. **La barra inferior hi és a totes les pantalles de consulta**, també a les de la pila arrel (`punt/[id]`, `pla/[id]`, `plans`, `alertes`, miradors). No hi és a les tasques. Fes servir `StackTabBar` (TG-314).
4. **Les tasques pugen des de baix.** Ho són fer o editar un pla, una alerta o una observació, Apunta al cel i el primer cop. Es tanquen amb ✕ a dalt a la dreta, el títol va a l'esquerra i s'acaben amb el botó principal. Les rutes es declaren com a modal a `app/_layout.tsx` (TG-314).
5. **Un sol botó principal per pantalla** (`Button` `primary`), a baix, a l'abast del polze. Si n'hi ha un altre, és `secondary` i va al costat.
6. **El títol de la pantalla és el text del botó o la fila que l'obre.** Si la fila diu «Els meus plans», la pantalla es diu «Els meus plans».
7. **L'índex, sempre amb escala i paraula** (`IndexIndicator`, TG-298): «87/100 · Cel ras». I diu a quina hora correspon.
8. **El context viatja.** Si l'usuari ve d'un fenomen o d'una nit, passa'ls a la pantalla següent amb els paràmetres de la ruta: `esdevenimentId`, `data`, `inici` i `fi`.
9. **Res només amb un gest.** Si un full s'arrossega o el mapa es toca, hi ha d'haver també un botó o una pista visible.
10. **Res que no funcioni.** Si una acció depèn d'una tasca que encara no hi és, no es mostra. Res d'«Aviat».
11. **Textos.** Sempre per i18n, amb les mateixes claus a `ca`, `es` i `en`. El català és el del Figma i de l'especificació, lletra per lletra. Fes servir el vocabulari de [`../navegacio.md`](../navegacio.md#vocabulari): punt, lloc, mirador, fenomen, alerta, avís, «Apunta al cel».
12. **Design system.** Fes servir els tokens i els components de `shared/ui` ([`../design-system.md`](../design-system.md)). El Figma fa servir els mateixos tokens:
    - les variables `color/*` del Figma són les claus de `colors` a `tokens.ts`, amb aquests noms diferents: `crepuscle` és `crep`, `cel-ras` és `ras`, `justet` és `jus` i `tapat` és `tap`;
    - els estils de text `Talaia/*` són les variants d'`AppText`;
    - els mides i els radis que surten al Figma són els de `spacing`, `radii` i `sizes`.

    No copiïs valors en brut del Figma.
13. **Mode nit.** No cal fer res: si fas servir el tema (`useTheme`, `makeStyles`), la pantalla 25 surt sola.
14. **Proves.** Fes els tests de presentació i la comprovació visual de [`../testing-ui.md`](../testing-ui.md), i actualitza la fila de [`../testing-ui-inventari.md`](../testing-ui-inventari.md). Quan una pantalla canvia d'estructura, revisa també els tests de navegació que la toquen.
15. **Comentaris al codi.** Comenta només el que no s'entén llegint-lo. On una decisió ve del redisseny, n'hi ha prou amb una línia que digui d'on surt, per exemple: `// Barra també a la fitxa (ADR-0043, docs/redisseny/01-marc-de-navegacio.md)`.

## Tasques

L'ordre importa: la TG-314 posa el marc i la resta s'hi recolza. El tutorial (TG-299 a TG-301) va al final, quan la navegació ja és la definitiva.

| Ordre | Tasca | Qui | Dates | Hores | Especificació |
|---|---|---|---|---|---|
| 1 | TG-314 Marc de navegació: enrere amb destí, barra a les pantalles de la pila, tasques modals, capçaleres i Perfil en dos grups | Joan | 03–04/12 | 4 | [01-marc-de-navegacio.md](01-marc-de-navegacio.md) |
| 2 | **TG-316** Explora en una sola pregunta (05A, 06, 07B) | Martina | 07–08/12 | — | [03-explora.md](03-explora.md#tg-316) |
| 2 | TG-305 Punts i llocs al mapa, i «Llista» | Vinyet | 03–04/12 | — | [04-mapa.md](04-mapa.md#tg-305) |
| 2 | TG-296 Mirador fix a la capçalera de la fitxa | Vinyet | 02–03/12 | — | [05-fitxa-i-pla.md](05-fitxa-i-pla.md#tg-296) |
| 2 | **TG-317** Calendari en llista i fitxa del fenomen (16, 17) | Vinyet | 04–08/12 | 3 | [06-calendari.md](06-calendari.md#tg-317) |
| 3 | TG-315 El context viatja, nou pla en una pantalla, pla desat i llistes buides (11, 12A, 13, 19B) | Joan | 05–07/12 | 4 | [05-fitxa-i-pla.md](05-fitxa-i-pla.md#tg-315) |
| 3 | TG-310, TG-311, TG-215 Full del lloc, mirador i proposar-lo (10) | Joan, Mohamed | 07–10/12 | — | [04-mapa.md](04-mapa.md#tg-310-tg-311-i-tg-215) |
| 3 | TG-274 Xips de nit i de fenomen al Mapa (08) | Mohamed | fins al 11/12 | — | [04-mapa.md](04-mapa.md#tg-274) |
| 3 | **TG-318** Alertes que s'entenen (20, 21; formulari amb ajudes en lloc de la frase del 21A), després de la TG-276 | Martina | 09/12 | — | [07-perfil-i-alertes.md](07-perfil-i-alertes.md#tg-318) |
| 4 | TG-297 «Els teus plans» i «Aquesta nit surts» a Explora (05A, 15) | Vinyet | 09–10/12 | — | [03-explora.md](03-explora.md#tg-297) |
| 4 | TG-303, TG-304 El pla: codi, participants i xat (14) | Joan | 09–12/12 | — | [05-fitxa-i-pla.md](05-fitxa-i-pla.md#tg-303-i-tg-304) |
| 4 | TG-312, TG-203, TG-207 Miradors, historial i trofeus al Perfil (22) | Vinyet, Victor | fins al 12/12 | — | [07-perfil-i-alertes.md](07-perfil-i-alertes.md#tg-312-tg-203-i-tg-207) |
| 4 | TG-201, TG-246, TG-247 Registrar, Apunta al cel i on s'hi entra (23, 24) | Vinyet, Joan, Mohamed | fins al 12/12 | — | [08-a-la-nit.md](08-a-la-nit.md) |
| 4 | TG-210, TG-211, TG-213 Constel·lacions | Vinyet, Martina, Mohamed | fins al 11/12 | — | [03-explora.md](03-explora.md#constellacions-tg-210-tg-211-i-tg-213) |
| 4 | TG-217, TG-219 Fotos a la fitxa | Martina | fins al 11/12 | — | [05-fitxa-i-pla.md](05-fitxa-i-pla.md#tg-217-i-tg-219) |
| 5 | TG-299, TG-300, TG-301 El primer cop: tres preguntes, les quatre pestanyes, pistes i permís d'avisos (02–04, 04B) | Joan | 10–14/12 | — | [02-primer-cop.md](02-primer-cop.md) |
| 6 | TG-283 Guerrilla final, amb les sis accions de [`estudi.md`](estudi.md#5-les-pantalles) | Vinyet | 11–14/12 | — | Aquest fitxer |

En negreta, les tres tasques noves de l'01/12. Les dates i les hores són les del Taiga: la TG-317 en té 3 d'estimades, la TG-316 5 i la TG-318 3. Les hores de les altres no canvien, tret de la TG-314 (de 3 a 4 h) i la TG-315 (de 2 a 4 h). La US120 [TEC] passa de 53 a 67 punts.

## Pantalles

`fileKey` del Figma: `PlPp0IGFIgROtXQMvNrNyE`. La ruta és la d'Expo Router després del redisseny; «nova» vol dir que encara no existeix.

| # | Pantalla | Node | Captura | Ruta | Tasques |
|---|---|---|---|---|---|
| 02 | Primer cop: què t'agrada mirar? | `120:2332` | [02](pantalles/02-que-t-agrada-mirar.jpg) | `primer-cop` (nova, modal) | TG-300 |
| 03 | Primer cop: d'on surts? | `120:2423` | [03](pantalles/03-d-on-surts.jpg) | `primer-cop` | TG-300 |
| 04 | Primer cop: avisos | `120:2467` | [04](pantalles/04-avisos.jpg) | `primer-cop` | TG-300 |
| 04B | Les quatre pestanyes | `128:2637` | [04B](pantalles/04B-quatre-pestanyes.jpg) | capa damunt de `(tabs)` | TG-300 |
| 05A | Explora | `114:598` | [05A](pantalles/05A-explora.jpg) | `(tabs)/(explora)/index` | TG-316, TG-297 |
| 06 | Què vols veure? | `114:899` | [06](pantalles/06-que-vols-veure.jpg) | full sobre Explora | TG-316 |
| 07 | Resultats | `115:833` | [07](pantalles/07-resultats.jpg) | `(tabs)/(explora)/recomanacions` | TG-314, TG-305 |
| 07B | Ajusta la cerca | `115:1037` | [07B](pantalles/07B-ajusta-la-cerca.jpg) | full sobre Resultats | TG-316 |
| 15 | Explora quan surts aquesta nit | `115:1172` | [15](pantalles/15-explora-amb-pla.jpg) | `(tabs)/(explora)/index` | TG-297 |
| 08 | Mapa | `116:1124` | [08](pantalles/08-mapa.jpg) | `(tabs)/mapa/index` | TG-274, TG-305, TG-300 (pista) |
| 09 | Mapa: un punt | `116:1292` | [09](pantalles/09-mapa-punt.jpg) | full sobre el Mapa | TG-305 |
| 10 | Mapa: un lloc qualsevol | `116:1466` | [10](pantalles/10-mapa-lloc.jpg) | full sobre el Mapa | TG-310, TG-311, TG-215 |
| 11 | Fitxa del punt | `117:1521` | [11](pantalles/11-fitxa-del-punt.jpg) | `punt/[id]` | TG-314, TG-315, TG-296, TG-219 |
| 12A | Nou pla | `117:1672` | [12A](pantalles/12A-nou-pla.jpg) | `pla/nou` (modal) | TG-315 |
| 13 | Pla desat | `118:1720` | [13](pantalles/13-pla-desat.jpg) | estat final de `pla/nou` | TG-315 |
| 14 | El pla | `118:1799` | [14](pantalles/14-el-pla.jpg) | `pla/[id]` | TG-303, TG-314 |
| 16 | Calendari | `118:1933` | [16](pantalles/16-calendari.jpg) | `(tabs)/calendari/index` | TG-317 |
| 17 | Fitxa del fenomen | `118:2058` | [17](pantalles/17-fenomen.jpg) | `(tabs)/calendari/[id]` | TG-317, TG-247 |
| 18 | Perfil | `119:1962` | [18](pantalles/18-perfil.jpg) | `(tabs)/perfil` | TG-314 |
| 19 | Els meus plans | `119:2153` | [19](pantalles/19-els-meus-plans.jpg) | `plans` | TG-314 |
| 19B | Els meus plans, buit | `128:2789` | [19B](pantalles/19B-els-meus-plans-buit.jpg) | `plans` | TG-315 |
| 20 | Alertes | `119:2245` | [20](pantalles/20-alertes.jpg) | `alertes` | TG-318, TG-314 |
| 21A | Nova alerta (descartada: es fa com el 21B, vegeu la TG-318) | `119:2335` | [21A](pantalles/21A-nova-alerta.jpg) | `nova-alerta` (modal) | TG-318 |
| 22 | Observacions i trofeus | `119:2490` | [22](pantalles/22-observacions-i-trofeus.jpg) | noves, a la pila arrel amb la barra (`observacions`, `historial-observacions`, `trofeus`, `insignies`, `observacio-detall/[id]`) | TG-203, TG-207 |
| 23 | Registra l'observació | `120:2525` | [23](pantalles/23-registra-l-observacio.jpg) | modal | TG-201 |
| 24 | Apunta al cel | `120:2594` | [24](pantalles/24-apunta-al-cel.jpg) | modal | TG-246, TG-247 |
| 25 | Mode nit | `128:2864` | [25](pantalles/25-mode-nit.jpg) | qualsevol | (surt sol) |

Les versions B (05B, 12B i 21B) són al Figma, però no es fan en aquest sprint. L'excepció és la nova alerta, que s'acosta al 21B (vegeu la TG-318).

## Fora d'aquest sprint

- Explora i Mapa en una sola pestanya (05B).
- El nou pla pas a pas (12B).
- Escriure per buscar a «Què vols veure?» i el cercador «Cerca un punt o un poble» del Mapa: per ara no hi ha camp de text.
- Fer un pla en un lloc que no és del catàleg (`PlaNou.puntId` ha de ser un punt publicat).
- Avisos per sortir cap a un pla: ho fa el calendari del mòbil (TG-158).
- Entrar a l'app sense compte.

## Prova

La TG-283 fa la guerrilla final amb les sis accions de la taula de tocs de [`estudi.md`](estudi.md#5-les-pantalles). Es compten els tocs i les ajudes que calen. Si hi ha temps abans de programar la TG-314 i la TG-315, val la pena una guerrilla curta sobre el prototip de Figma.
