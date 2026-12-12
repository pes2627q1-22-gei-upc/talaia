# Contrast de la web d'administració (TG-282)

Revisió del 10/12/2026 de la paleta i els estils de `apps/admin/src/styles.css` i comprovació visual de pantalles representatives en Safari, amb la web local. Els valors són les ràtios WCAG calculades a partir dels colors CSS efectius; s'arrodoneixen aquí per llegibilitat, no per decidir si compleixen.

| Element i estat | Colors (primer pla / fons) | Ràtio | Mínim |
|---|---|---:|---:|
| Text principal sobre blanc | `#17213d` / `#ffffff` | 15,89:1 | 4,5:1 |
| Text secundari sobre superfície suau | `#535e73` / `#f6f7fa` | 6,09:1 | 4,5:1 |
| Navegació normal | `#d2d7e8` / `#0e1433` | 12,54:1 | 4,5:1 |
| Navegació amb cursor al damunt | `#ffffff` / `#28316b` | 12,06:1 | 4,5:1 |
| Navegació seleccionada | `#0e1433` / `#eef0f7` | 15,81:1 | 4,5:1 |
| Avís, error i estat positiu | `#70521a` / `#fff4df`; `#89374b` / `#fff0f2`; `#15574e` / `#e4f6f2` | 6,62:1; 7,01:1; 7,49:1 | 4,5:1 |
| Estat retirat o origen | `#465064` / `#edf0f2` | 7,08:1 | 4,5:1 |
| Botó principal, normal i amb cursor | `#ffffff` / `#17213d`; `#ffffff` / `#252d54` | 15,89:1; 13,27:1 | 4,5:1 |
| Botó secundari amb cursor | `#17213d` / `#edf2f0` | 14,05:1 | 4,5:1 |
| Botó de perill, normal i amb cursor | `#89374b` / `#ffffff`; `#89374b` / `#fff0f2` | 7,74:1; 7,01:1 | 4,5:1 |
| Confirmació del diàleg, normal i amb cursor | `#ffffff` / `#89374b`; `#ffffff` / `#6e2a3d` | 7,74:1; 10,19:1 | 4,5:1 |
| Vora dels camps, normal i amb cursor, sobre superfície suau | `#687789` / `#f6f7fa`; `#536372` / `#f6f7fa` | 4,27:1; 5,77:1 | 3:1 |
| Foc general sobre superfície suau | `#15574e` / `#f6f7fa` | 7,83:1 | 3:1 |
| Foc de navegació seleccionada | `#15574e` / `#eef0f7` | 7,36:1 | 3:1 |
| Foc de navegació normal i amb cursor | `#ffb547` / `#0e1433`; `#ffb547` / `#28316b` | 10,25:1; 6,86:1 | 3:1 |

El cursor sobre una pestanya seleccionada canvia el seu fons; el color del focus també canvia per conservar el contrast. Els controls desactivats no estan subjectes al mínim de contrast dels criteris 1.4.3 i 1.4.11. Les vores decoratives no es compten com a indicadors necessaris del control.

S'han revisat en navegador les llistes de punts, usuaris i calendari, el formulari de punts, el focus d'un camp i el diàleg de moderació; el diàleg s'ha cancel·lat sense alterar dades. També s'ha comprovat la finestra estreta en Safari: els filtres del calendari es redistribueixen, la navegació de moderació es desplega en dues files i la taula avisa del desplaçament horitzontal; amb Tab es pot arribar a les accions. El resultat documenta les combinacions mesurades, no és una auditoria completa de tots els criteris WCAG ni de tots els navegadors. Resta pendent la comprovació visual de la separació del botó de recàrrega quan una foto no es pot mostrar.

## Comprovacions addicionals d'accessibilitat

- En Safari, els formularis de punt i esdeveniment buits no s'han enviat: la validació nativa ha indicat el primer camp obligatori i hi ha situat el focus. No s'han creat dades.
- En el diàleg de rebuig d'una fotografia, el focus inicial és a «Cancel·la»; Tab i Shift+Tab el mantenen entre els botons, Escape el tanca i el focus torna a «Rebutja». No s'ha confirmat cap acció.
- Amb cinc increments d'ampliació de Safari des de la mida real, s'han inspeccionat el formulari de punt i el diàleg de fotografia. El text i les accions observats són llegibles; no s'ha mesurat el percentatge exacte ni revisat totes les pantalles amb zoom.
- L'arbre d'accessibilitat exposa noms per als controls observats, encapçalaments i el diàleg. Això no equival a escoltar el recorregut amb VoiceOver, que queda pendent. Tampoc no s'ha executat una auditoria automàtica amb axe: no estava instal·lat a l'entorn.
- S'ha provat la validació personalitzada del formulari de punt amb un nom format només per espais: no s'envia cap dada i apareix l'alerta «Indica el nom.». S'ha corregit el cas perquè el focus torni a «Nom» i el missatge quedi associat al camp invàlid; un test verifica també que l'estat s'esborra quan es corregeix el text. No s'ha verificat com ho anuncia VoiceOver.
- A Usuaris s'ha comprovat la cerca i el pas entre cerca i filtre amb Tab i Shift+Tab; després s'ha esborrat la cerca. Els recorreguts complets amb teclat i la resta de criteris AA queden pendents. El projecte esmenta WCAG AA, però aquesta tasca no especifica una versió concreta de WCAG.
