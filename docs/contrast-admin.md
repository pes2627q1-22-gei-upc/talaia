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

S'han revisat en navegador les llistes de punts, usuaris i calendari, el formulari de punts, el focus d'un camp i el diàleg de moderació; el diàleg s'ha cancel·lat sense alterar dades. El resultat documenta les combinacions mesurades, no és una auditoria completa de tots els criteris WCAG ni de tots els navegadors. Resta pendent la comprovació visual del disseny estret i de la separació del botó de recàrrega quan una foto no es pot mostrar.
