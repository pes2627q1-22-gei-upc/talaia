# 04 · Mapa

**Pantalles:**
- 08 Mapa: [captura](pantalles/08-mapa.jpg), node `116:1124`
- 09 Un punt: [captura](pantalles/09-mapa-punt.jpg), node `116:1292`
- 10 Un lloc qualsevol: [captura](pantalles/10-mapa-lloc.jpg), node `116:1466`

El Mapa ja és una pestanya (TG-278, fusionada). El redisseny posa ordre en el que hi passa:
- tocar un punt del catàleg ensenya el punt;
- tocar qualsevol altre lloc el consulta, i queda clar que no s'ha creat cap punt (troballes 16 i 21);
- res no depèn només del gest, perquè hi ha «Llista».

## Què hi ha avui

- `app/(tabs)/mapa/index.tsx` pinta `features/map/MapScreen.tsx` (`useMapViewModel.ts`), amb `NightMap` com a DOM component.
- Tocar un punt obre la fitxa directament (`useMapViewModel.ts:215`).
- Tocar qualsevol altre lloc posa una agulla amb un anell discontinu i obre la targeta «Lloc triat», que diu que no és un punt del catàleg i en calcula l'índex. És provisional fins a la TG-310 (TG-305, #221).
- Si «A prop meu» no té la ubicació, el mateix toc tria d'on surts, però l'app ho confirma abans de fer-lo servir com a origen (TG-305).

## Comú a totes les tasques d'aquesta pantalla

- A dalt hi ha la fila de xips (TG-274) i, a la dreta, «A prop meu». El camp «Cerca un punt o un poble» sobre el mapa **no es fa** aquest sprint. La llista de punts del mapa sí que té un cercador (issue de Taiga TG-330, PR #283), com la de la comparació.
- El marcador d'un punt és l'anell amb la xifra, del color de la franja. El d'un lloc tocat és una agulla en `far` amb l'anell discontinu. No s'han de poder confondre.
- Els fulls de 09 i 10 són un `Sheet` sobre el mapa, amb la nansa. La barra inferior queda a sota, visible.

---

## TG-274

**Qui:** Mohamed · **Quan:** fins a l'11/12 · **Història:** HU47

El desplegable del fenomen ja no va a «Mostra el mapa», que ha desaparegut, sinó a la fila de xips de dalt de la pestanya Mapa:
- «Aquesta nit ▾» tria la nit: aquesta nit, demà o una data.
- «Qualsevol cel ras ▾» tria el fenomen; ve de la TG-273.

El xip «Miradors» del Figma no es fa: els miradors surten sempre al mapa (TG-311). Cada xip obre un `Sheet` amb les opcions, i en triar-ne una, els marcadors es tornen a calcular. El text del xip és el valor triat.

**Criteri:** canviar el fenomen o la nit canvia les xifres dels marcadors, i el xip diu què s'ha triat.

**Com ha quedat (TG-274 i TG-319, 10/12):**
- El xip del fenomen diu «Condicions ▾» per defecte, no «Qualsevol cel ras ▾» (canvi del 07/12). Amb les condicions, `/punts` va sense `objectiu`, i cada marcador té el color dels núvols de l'hora en curs: les franges de l'índex aplicades al factor `condicions.nuvols`. No porta xifra ni avís de dia. La llegenda diu «Cel ras», «Alguns núvols» i «Tapat».
- El full del xip ofereix les condicions i els set objectius d'`OBJECTIUS_INDEX`. Amb un fenomen, `/punts?objectiu=` torna l'índex, i el marcador porta la xifra. Si `actiu` és `false`, el marcador és gris amb un guió. Si no n'hi ha cap d'actiu, surt «No hi ha res a veure ara». La «Llista» rep el fenomen amb el paràmetre `fenomen`.
- «Aquesta nit ▾» queda fora d'abast: cal un paràmetre de nit a `/punts`.

---

## TG-305

**Qui:** Vinyet · **Quan:** 03–04/12

1. **Un gest, un significat.** Tocar el mapa sempre consulta. Triar d'on surts passa a ser un mode explícit, amb el seu botó per acabar, o es treu del mapa. El text «Tria un punt al mapa» canvia a «Toca qualsevol lloc del mapa».
2. **Punt o lloc.**
   - **Tocar un punt** obre el full 09, el de la captura. Té:
     - el nom i el text «Punt d'observació · {{municipi}} · a {{temps}}»;
     - el cor del mirador;
     - l'`IndexIndicator`;
     - «Millor moment: de {{inici}} a {{fi}}» i «Ara, a les {{hora}}: {{índex}}/100»;
     - «Com arribar» (secundari) i «Obre la fitxa» (principal), que porta a `punt/[id]` amb `des=mapa`.
   - **Tocar un lloc qualsevol** posa l'agulla de lloc i obre el full 10. El contingut és de la TG-310. Mentre no hi sigui, el full ensenya el que fa ara `SpotCard`, amb el títol «Lloc triat» i «No és un punt del catàleg».
3. **Llegenda.** Una targeta petita a baix a l'esquerra amb «70–100 · Cel ras», «40–69 · Justet» i «0–39 · Tapat», cadascuna amb el punt del seu color. Es pot plegar.
4. **«Llista».** Una càpsula al costat de la llegenda, a baix a l'esquerra (així ho va decidir la sprint master a la #221), amb la icona de llista i «Llista», que obre els mateixos punts ordenats, a `mapa/recomanacions`. Als resultats (07), «Llista» és a la capçalera del full i el desplega sencer sense haver d'arrossegar.

Si no hi ha temps per al full 09, tocar un punt pot continuar obrint la fitxa directament, com ara. Però punt i lloc sempre s'han de distingir.

**Criteris:**
- [ ] Ningú no pot creure que ha creat un punt: el lloc té una agulla diferent i el text ho diu.
- [ ] Tocar el mapa no fa mai res més que consultar.
- [ ] «Llista» funciona sense arrossegar res.

---

## TG-310, TG-311 i TG-215

Full del lloc (10). Hi treballen tres persones, cadascuna en un tros:

| Tasca | Qui | Què | Quan |
|---|---|---|---|
| TG-310 | Joan | El full: títol, índex d'ara, millor franja, la previsió hora a hora amb el `HourlyChart` de la fitxa i la pista «Toca una hora per veure'n el detall». Les dades són de `GET /visibilitat?hores=` (TG-308, Hugo). | fins al 08/12 |
| TG-311 | Mohamed | «Desa com a mirador», el **botó principal** del full. Demana un nom i desa. Els miradors surten sempre al mapa. | fins al 10/12 |
| TG-215 | Mohamed | «Proposa'l com a punt», un botó de text que obre el formulari de proposta (TG-214). | ja vençuda: el formulari pot continuar on és, i l'entrada des d'aquest full s'afegeix quan hi hagi la TG-310 |

**Important:** el Figma posa «Planifica-hi una sortida» com a botó principal. **No es fa.** Un pla necessita un punt publicat (`PlaNou.puntId`, a `packages/shared/src/plans.ts`). El botó principal és «Desa com a mirador». Fer un pla en un mirador queda per després.

**Textos (ca):** Lloc triat · No és un punt del catàleg · Ara, a les {{hora}} · Millor: de {{inici}} a {{fi}} · {{índex}}/100 · Toca una hora per veure'n el detall · Desa com a mirador · Proposa'l com a punt

**Criteris:**
- [ ] Del full del lloc sempre es pot fer alguna cosa: desar-lo o proposar-lo. Cap atzucac.
- [ ] La previsió surt hora a hora.
- [ ] El full es tanca amb ✕ i torna al mapa.
