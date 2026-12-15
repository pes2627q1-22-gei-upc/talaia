# ADR-0041: Índex per fenomen sobre la v2: la fórmula de l'ADR-0027 amb la Lluna amagada i la humitat

**Estat:** Acceptada · **Data:** 2026-11-30 · Concreta l'[ADR-0027](0027-index-per-objectiu.md) sobre l'[ADR-0038](0038-index-v2-lluna-humitat.md) · TG-272 (HU47), TG-273, TG-274

## Context

La HU47 ([TG-270](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/270)) demana que, en obrir «Mostra el mapa», es pugui triar el fenomen i que l'índex de cada punt sigui el d'aquell fenomen, amb «la fórmula nova, que es defineix al començament del sprint». Fins ara l'índex és el mateix per a tots els objectius (ADR-0018 i ADR-0038), i per a alguns dona just el contrari del que es vol: 0 a l'hora de la posta, 60 a la Via Làctia amb Lluna plena, el mateix valor una nit qualsevol que la del màxim de les Gemínides.

L'[ADR-0027](0027-index-per-objectiu.md) ja proposa la forma (`100 × N × C × Q`, un perfil per objectiu) des del 21/10, però és anterior a la v2: no fa servir la Lluna amagada pel relleu ni la humitat, i deixa oberts la humitat a la posta, la Lluna com a objectiu nou i si la posta i la sortida comparteixen fila. Aquest ADR la tanca per al Sprint 3.

## Decisió

```
índex(objectiu) = 100 × N × C × Q × H        arrodonit a l'enter, de 0 a 100; les franges de sempre (0–39, 40–69, 70–100)
```

N núvols, C condició (si l'objectiu **es pot veure** aquella hora en aquell punt: si és 0, no hi ha res a veure), Q qualitat (com de bé es veu) i H la humitat de la v2. Tots els factors es retallen a [0, 1]. Notació: F, Lₕ i H són els de la v2; S el factor Sol de la v1 (1 amb el Sol sota −12°, 0,5 en el crepuscle nàutic, 0 abans).

| Objectiu | C: es pot veure si… | Q: és millor com més… | N | H |
|---|---|---|---|---|
| `cel_estrellat` | S | `0,6·F + 0,4·Lₕ` | v2 | sí |
| `constellacions` | S | `0,4 + 0,3·F + 0,3·Lₕ`: les estrelles brillants es veuen des de ciutat i amb Lluna | v2 | sí |
| `via_lactia` | Sᵥ × G: Sᵥ = 1 sota −18°, 0,5 en el crepuscle astronòmic, 0 abans; G = 1 si el centre galàctic és sobre l'horitzó del punt, 0,5 si no (la banda d'hivern, més feble) | `Fᵥ × Lᵥ`: `Fᵥ = (SQM − 19,5) / 2`; `Lᵥ = 1 − fracció × min(1, alçada / 10°) × a` (a = 0,5 si el relleu la tapa, com a la v2) | v2 | sí |
| `pluja_estels` | S, si hi ha una pluja del calendari activa (entre `inici` i `fi`, amb `maxim`, `zhr` i `radiant_maxim`; si en falta algun, la pluja no compta); sense, 0 | `R × A × Z × (0,6·F + 0,4·Lₕ)`, la taxa visible relativa: R = sin(alçada del radiant); A = `10^(−0,3 × max(0, \|t − màxim\| en dies − 0,5))`, l'activitat (1 la nit del màxim, la meitat per cada dia més); Z = `min(1, ZHR / 100)` (les grans valen 1, una ZHR de 5 val 0,05). Amb dues pluges actives, la de R × A × Z més alt | v2 | sí |
| `eclipsi` | Un eclipsi del calendari en curs en algun moment de l'hora, amb l'astre (Sol o Lluna) sobre l'horitzó del punt | Solar: l'obscuració al punt; lunar: 1 | v2 | no |
| `posta_sol` · `sortida_sol` | Dins de l'hora, la vora de dalt del Sol travessa el perfil d'horitzó del punt, de baixada o de pujada, amb el Sol a 15° o menys | `1 − 0,5 × min(1, carena / 10°)` a l'azimut on ho fa: un horitzó pla o de mar val el doble que una carena de 10° | Només els baixos: `1 − baixos / 100`; si plou, 0 | no |

**El cel estrellat és la v2 sense cap canvi**: el mapa sense fenomen i els tests de la v2 no es mouen. Un test ho comprova hora a hora.

### Respecte de l'ADR-0027

- **La Lluna amagada i la humitat de la v2** (ADR-0038) entren a tots els objectius de nit. Als que miren el Sol o la Lluna com a objecte (posta, sortida, eclipsi), H = 1: la calitja hi afegeix color, no hi treu res.
- **«Sobre l'horitzó del punt»** és el de l'ADR-0038 (`amagatPelRelleu`: alçada aparent amb la refracció contra el perfil a l'azimut); sense perfil, l'horitzó astronòmic. El radiant fa servir l'alçada geomètrica, perquè els estels surten per tot el cel.
- **La posta i la sortida són dos objectius, amb dues files.** Tenen C diferents i la mateixa hora no pot ser totes dues alhora.
- **La vora de dalt del Sol** (alçada aparent + 0,27°) és el que es compara amb el perfil: amb un horitzó pla dona la mateixa posta que `nitAstronomica` (−0,833° geomètrics). Es mira cada 5 minuts dins de l'hora.
- **L'objectiu `lluna`** de l'ADR-0027 queda fora: no és a `ObjectiuObservacio` ni a «Què vols veure?», i afegir-lo toca l'app. Si l'equip el vol, és una història nova.
- **La pluja segons el màxim i la ZHR.** El calendari desa la finestra d'activitat sencera (les Gemínides 2026, del 04/12 al 20/12): sense A i Z, una nit qualsevol d'aquesta finestra donava el mateix que la del màxim, i una pluja de ZHR 5 el mateix que les Gemínides. A segueix el perfil exponencial habitual de l'activitat (Jenniskens, 1994) amb una pendent única de 0,3 per dia; la nit del màxim compta sencera (±0,5 dies) perquè molts màxims del calendari tenen precisió de dia i el pic dura hores. La pendent real de cada pluja és diferent (les Gemínides pugen més a poc a poc que no baixen): si cal, es pot desar al calendari.
- **Posta i sortida, amb el Sol baix.** Una carena alta al sud (Rasos de Peguera, uns 31°) pot amagar el Sol al migdia de l'hivern i destapar-lo una estona després: sense el límit de 15°, `posta_sol` donava 50 a les 13:00 locals 12 dels 122 dies mostrejats en aquell punt.
- **Eclipsi solar:** el calendari porta els contactes globals. El worker els passa als del punt amb `eclipsiAlLloc` (`SearchLocalSolarEclipse`): la fase parcial al lloc i la seva obscuració (el 02/08/2027 al Montsec, de 07:50 a 10:08 UTC i al 79 %, quan els contactes globals van de 07:30 a 12:43). Si des del punt no es veu, no compta. L'únic solar abans del final del curs és el del 12/08/2026, ja passat: no és urgent.

Exemples (Montsec, SQM 21,6, cel ras):

| Hora | Objectiu | Índex |
|---|---|---|
| 12/08/2026 21:00 UTC, Lluna nova, centre galàctic a 18° | `via_lactia` | **100** |
| 09/12/2026 22:00 UTC, Lluna nova, sense centre galàctic | `via_lactia` | **50** |
| 24/11/2026 23:00 UTC, Lluna plena alta | `via_lactia` / `cel_estrellat` | **< 5** / **≥ 60** |
| 14/12/2026 01:00 UTC, Gemínides (màxim el 14/12 a les 14:00, ZHR 150), radiant a més de 70° | `pluja_estels` | **> 90** |
| 05/12/2026 01:00 UTC, Gemínides actives però a 9 dies del màxim, radiant igual d'alt | `pluja_estels` | **< 5** |
| Una pluja de ZHR 5 al seu màxim, radiant alt | `pluja_estels` | **≤ 5** |
| Ciutat (SQM 17,5), Lluna nova | `constellacions` / `cel_estrellat` | **70** / **40** |
| Hora de la posta del 30/11, horitzó pla / carena de 10° | `posta_sol` | **100** / **50** (l'hora d'abans) |

### On es calcula

- **Codi pur a `@talaia/index`** (`objectius.ts`: `calculaIndexObjectiu(objectiu, entrada)` i `FORMULA_OBJECTIUS`, amb tots els pesos i llindars), compartit pel worker i l'API com la v2 (ADR-0031). Rep el mateix que `calculaIndex` més el lloc i les pluges i els eclipsis actius. Tipus `FactorsObjectiu` i `IndexObjectiuHora` a `@talaia/shared`: els factors porten N, C, Q i H, i les peces de cada objectiu (`radiant`, `centreGalactic`, `horitzo`, `obscuracio`…) perquè la fitxa ho pugui explicar.
- **Precalculat pel worker**, com diu l'ADR-0027 (ADR-0004): `index_visibilitat` guanya la columna `objectiu` (`check` amb els set valors, per defecte `cel_estrellat`) i la clau primària passa a ser `(punt_id, objectiu, hora)`. El worker calcula els set objectius de cada punt i hora amb la mateixa previsió i les mateixes efemèrides, i llegeix del calendari les pluges i els eclipsis de la previsió. Són unes 19.000 files per execució en lloc de 2.700. Totes les lectures d'ara filtren `objectiu = 'cel_estrellat'`, a la mateixa PR que la migració: si no, tornarien set files per punt i hora. També `indexHoresMany` de `/punts/comparacio` (TG-196): si no, la clau `punt/hora` es quedaria la fila d'un objectiu qualsevol.
- **Mida de la taula.** El worker ja esborra les hores de fa més de 24 h (`HORES_PASSADES_GUARDADES`), i això no canvia: per a cada punt i objectiu hi ha com a màxim les 96 hores de la previsió i les 24 passades. Amb els ~30 punts publicats, són unes 25.000 files (ara unes 3.600), uns 300 bytes per fila amb la clau primària: **menys de 10 MB**, lluny dels 500 MB del pla gratuït de Supabase. Creix amb els punts, no amb el temps: amb 300 punts serien uns 80 MB.
- **Implementació (part 2):** migració `20261203221500_index_per_objectiu.sql`; el worker llegeix una vegada per execució les pluges (amb màxim, ZHR i radiant) i els eclipsis **publicats i rellevants per a Catalunya** dels 5 dies de la previsió (`index/calendari.ts`). Si el calendari no es pot llegir, l'execució queda en error i no es desen la pluja ni l'eclipsi d'aquella hora: millor cap fila que un 0 que digui «no n'hi ha cap». Les files dels objectius porten `humitat_corregida` com les de la v2, per citar l'SMC.
- **Desplegament:** l'esquema nou i el codi d'abans no són compatibles en cap dels dos sentits (el codi nou filtra per `objectiu`; el worker d'abans fa `on conflict (punt_id, hora)`, que amb la clau nova falla). La part 2 i la TG-212 entren a `snapshot` just abans de la release, i mentrestant ningú no fa `supabase db push` des de `snapshot` ni hi executa el worker o l'API contra la base compartida. A la release, primer la migració i, en pocs minuts, el merge a `stable`: l'API d'abans funciona amb la taula migrada, i el worker d'abans perd com a molt una execució.
- **Alertes:** de moment s'avaluen totes amb el cel estrellat, com fins ara. Avaluar cada alerta amb el seu objectiu és canviar un filtre (`iv.objectiu = a.objectiu`), però canvia quan arriben els avisos: es decideix a part.
- **Actualització (2026-12-13, TG-289):** les recomanacions i les alertes de `pluja_estels` i `via_lactia` ja fan servir l'índex del seu objectiu. Amb el del cel estrellat, «Pluja d'estels» posava punts a 80+ una nit sense cap pluja activa, mentre el mapa amb el mateix fenomen els ensenyava en gris. La resta d'objectius (els «Aviat») continuen amb el del cel estrellat.
- **`GET /punts?objectiu=`** (TG-273, Mohamed) llegeix les files de l'objectiu triat, i el desplegable de «Mostra el mapa» (TG-274) l'envia. Vegeu «El mapa: `GET /punts`» a sota.

### El mapa: `GET /punts` (TG-273)

*Canvi de contracte de la HU47 del 07/12. L'opció A i la transició, confirmades per la Martina i el Hugo (08/12).*

- **Amb `?objectiu=`** (un dels set; si no, 400), `properties.index` és el d'aquell objectiu a l'hora en curs, o `null` si encara no s'ha calculat. No porta `condicions`.
- **`index.deDia`: és de dia.** El factor `sol` de la fila **`cel_estrellat`** de la mateixa hora és 0 (Sol sobre l'horitzó o en el crepuscle civil), per a tots els objectius: amb un altre objectiu, `/punts` llegeix també aquella fila (un segon `left join`, només per al Sol). No es fa servir el `sol` de cada objectiu: la posta, la sortida i l'eclipsi no en porten, i el de la Via Làctia (Sᵥ) val 0 també en el crepuscle nàutic, quan ja és fosc. Sense la fila `cel_estrellat`, `false`. És un fet, no una ordre de pintar en gris: a l'hora de la posta, `posta_sol` té `deDia: true`.
- **`index.actiu`: el fenomen passa a aquella hora**, la condició C de l'objectiu és més gran que 0. A la fila `cel_estrellat`, que desa els factors de la v2 sense `condicio`, és el factor `sol`, que és la seva C. `false` vol dir que no hi ha res a veure, faci el temps que faci: la posta o la sortida fora de la seva hora, l'eclipsi quan no n'hi ha cap, la pluja d'estels quan no n'hi ha cap d'activa, la Via Làctia abans del crepuscle astronòmic, el cel estrellat de dia. **El mapa (TG-274) decideix el color per `actiu`**: un punt amb `actiu: false` es pinta com a «res a veure», no en vermell com si fos tapat, i `deDia` en dona el motiu quan és de dia. També el porten els favorits (`/favorits`), que fan servir el mateix `IndexMapa`.

  | Exemple (Montsec, 08/12/2026, cel ras) | `deDia` | `actiu` |
  |---|---|---|
  | `cel_estrellat` a les 12:00 UTC | `true` | `false` |
  | `cel_estrellat` a les 17:00 UTC (crepuscle nàutic, `sol` 0,5) | `false` | `true` |
  | `via_lactia` a les 17:00 UTC | `false` | `false` |
  | `posta_sol` a les 16:00 UTC (l'hora de la posta, índex 100) | `true` | `true` |
  | `posta_sol` a les 22:00 UTC | `false` | `false` |
- **Sense objectiu, les condicions en lloc de la puntuació**, que de dia confon (un 0 a les 12:00 no diu res del cel d'aquella nit). Hi havia dues opcions:
  - **A (triada):** les condicions surten de la fila `cel_estrellat` de l'hora en curs, que ja és a la taula: `{ nuvols, lluna, foscor, humitat, deDia, foscorEstimada, humitatCorregida }` (`CondicionsPunt` a `@talaia/shared`). Els quatre primers són els factors de 0 a 1; `humitat` és `null` a les files de la v1, i `deDia` és el factor `sol` 0. No calen ni migració ni canvis al worker, i els marcadors per núvols fan servir `condicions.nuvols`. La humitat hi és des del principi perquè la targeta de paràmetres la pugui mostrar sense tornar a canviar el contracte.
    - `foscorEstimada` (columna `foscor_estimada`): el punt no té SQM i la foscor és l'estimada; no es pot presentar com a mesurada (ADR-0020, ADR-0031).
    - `humitatCorregida` (columna `humitat_corregida`): la humitat s'ha corregit amb l'estació de la XEMA més propera, i la targeta ha de citar el Servei Meteorològic de Catalunya (ADR-0025, ADR-0038).
    - Els factors són un `jsonb` sense esquema a la base de dades: l'API els valida, i si hi falta `nuvols`, `lluna` o `foscor` o no són de 0 a 1, `condicions` és `null` i queda un avís al log.
  - **B (descartada):** guardar el meteo en brut (% de núvols per capes, humitat) a cada fila. Donaria valors més llegibles (un 80 % de núvols en lloc d'un factor de 0,2), però calen una migració nova i canvis al worker, i no hi cap ni en les hores de la tasca ni en la restricció de la release (la migració de l'objectiu no es pot aplicar fins aleshores). Si la targeta necessita els valors en brut, és una història nova.
- **Transició:** sense objectiu, `/punts` retorna `condicions` i **també** l'`index` del cel estrellat, igual que ara, perquè el mapa d'abans de la TG-274 el continua llegint. A l'OpenAPI, aquest `index` és deprecated. Es treu en una PR posterior (una tasca d'≈1 h, que crea la Martina), quan la TG-274 sigui a `snapshot`. Si es prefereix un tall directe, la TG-273 i la TG-274 han d'entrar a la mateixa release.
- **Memòria cau** (ADR-0012): un document i un `ETag` per objectiu, més el de sense objectiu (per idioma, com fins ara), generats quan es demanen. L'objectiu entra al hash de l'`ETag`: dos documents iguals (per exemple, sense cap índex calculat) no comparteixen `ETag`, i un d'un objectiu no dona mai un 304 en un altre. `invalidate()` i el canvi de versió del worker els descarten tots.

## Alternatives descartades

- **Calcular-ho a l'API a cada consulta** a partir dels factors desats: no n'hi ha prou (la posta necessita els núvols baixos i la posició del Sol dins de l'hora, i la pluja el radiant), i contradiu l'ADR-0004.
- **Guardar només les hores amb C > 0:** una fila absent voldria dir «no es pot veure» i «no s'ha calculat» alhora (ADR-0027).
- **Una fórmula nova des de zero:** l'ADR-0027 ja estava raonada i revisada; només calia posar-la sobre la v2.

## Conseqüències

- TG-272 es desglossa en: **(1)** aquest ADR i la fórmula pura amb els tests (`objectius.ts`); **(2)** la migració de la columna `objectiu` i els filtres de les lectures d'ara; **(3)** el worker: els set objectius, amb les pluges i els eclipsis del calendari. La (2) i la (3) van juntes a la mateixa PR, abans de la TG-273 (07/12).
- Els pesos són una proposta: es validen a la daily, i amb les observacions del Sprint 3 si n'hi ha prou.
- L'ADR-0027 passa a «Substituïda per ADR-0041» quan aquest s'accepti.
- TG-212 (recomanacions per a una constel·lació) farà servir `constellacions` multiplicat per l'alçada de la constel·lació triada (TG-209, `constellacionsVisibles`).
