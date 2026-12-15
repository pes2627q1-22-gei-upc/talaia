# @talaia/api

API REST de Talaia: Node 22 + TypeScript (strict) + **Express 5** a `/api/v1`. Validació amb **zod** i OpenAPI generat dels mateixos esquemes amb `zod-to-openapi` ([ADR-0011](../../docs/decisions/0011-validacio-openapi-zod.md)).

## Arrencar

```bash
nvm use && npm install        # des de l'arrel: instal·la tots els workspaces
npm run api                   # = npm run dev -w services/api, amb recàrrega
```

- Salut: <http://localhost:3000/api/v1/health>
- Punts del mapa: <http://localhost:3000/api/v1/punts> (cal `DATABASE_URL`)
- Fitxa d'un punt: `http://localhost:3000/api/v1/punts/<id>?hores=24`
- Comparar punts: `http://localhost:3000/api/v1/punts/comparacio?ids=<id>,<id>&hores=24` (de 2 a 4 punts)
- Rutes fins a un punt: `GET /api/v1/punts/{id}/rutes?lat=41.3851&lon=2.1734` (cal `DATABASE_URL`)
- Calendari: `GET /api/v1/esdeveniments?des_de=2026-10-01&fins_a=2026-10-31` (JWT de Talaia o `X-API-Key` d'Aprop)
- Detall del fenomen: `GET /api/v1/esdeveniments/{id}` (mateixa autenticació; `Accept-Language: ca|es|en`, amb fallback al català)
- Desglossament de l'índex d'un punt: `http://localhost:3000/api/v1/punts/{id}/index?nit=2026-10-19` (cal `DATABASE_URL`)
- Perfil: `GET`, `POST`, `PATCH` i `DELETE /api/v1/perfil` (cal el JWT de Supabase a `Authorization: Bearer`)
- Administració: `/api/v1/admin/usuaris`, `/api/v1/admin/punts`, `/api/v1/admin/esdeveniments` i `/api/v1/admin/moderacio/{punts,fotos}` (JWT d'un compte amb `rol = 'admin'`)
- Alertes: `GET` i `POST /api/v1/alertes` i `PATCH` i `DELETE /api/v1/alertes/{id}` (cal el JWT de Supabase)
- Tokens de push: `PUT /api/v1/perfil/dispositius` i `DELETE /api/v1/perfil/dispositius/{token}` (JWT)
- Favorits: `GET` i `POST /api/v1/favorits` i `DELETE /api/v1/favorits/{puntId}` (cal el JWT de Supabase)
- Miradors personals: `GET` i `POST /api/v1/perfil/miradors` i `PATCH` i `DELETE /api/v1/perfil/miradors/{id}` (cal el JWT de Supabase)
- Plans: `POST` i `GET /api/v1/plans` (`?quan=futurs|passats`), i `GET`, `PATCH` i `DELETE /api/v1/plans/{id}` (cal el JWT de Supabase)
- Xat d'un pla: `POST /api/v1/plans/{id}/codi`, `POST /api/v1/plans/unir-se`, `GET /api/v1/plans/{id}/participants` i `GET` (`?des=<ISO>` o `?abans=<id>`) i `POST /api/v1/plans/{id}/missatges` (JWT)
- Fotos d'un punt: `GET /api/v1/punts/{id}/fotos` (pública, les aprovades) i `POST /api/v1/punts/{id}/fotos` (cal el JWT de Supabase); totes dues necessiten `SUPABASE_SERVICE_ROLE_KEY`
- Observacions: `POST` i `GET /api/v1/observacions`, `GET`, `PATCH` i `DELETE /api/v1/observacions/{id}`, `POST /api/v1/observacions/{id}/fotos` i `DELETE /api/v1/observacions/{id}/fotos/{fotoId}` (cal el JWT de Supabase; les fotos, `SUPABASE_SERVICE_ROLE_KEY`)
- Trofeus: `GET /api/v1/trofeus` (catàleg i progrés privat del perfil autenticat)
- Insígnies: `GET /api/v1/insignies` (insígnies descobertes pel perfil autenticat)
- Recomanacions: `http://localhost:3000/api/v1/recomanacions?objectiu=cel_estrellat&lat=41.39&lon=2.17&data=<YYYY-MM-DD>&desDe=22&finsA=6&tempsMaxim=150`; «a prop meu»: `…/recomanacions?lat=41.39&lon=2.17`; «on veure-ho»: `…/recomanacions?lat=41.39&lon=2.17&esdevenimentId=leonids-2026`
- Visibilitat d'una ubicació qualsevol: `http://localhost:3000/api/v1/visibilitat?lat=41.95&lon=1.52` (no cal `DATABASE_URL`; amb `&hora=<ISO 8601>`, una altra hora)
- Constel·lacions visibles aquesta nit: `http://localhost:3000/api/v1/constellacions/visibles?lat=42.02&lon=0.74` (no cal `DATABASE_URL`; amb `&nit=YYYY-MM-DD`, una altra nit)
- Documentació (Swagger UI): <http://localhost:3000/api/v1/docs>
- OpenAPI: <http://localhost:3000/api/v1/openapi.json>

| Ordre (`-w services/api`) | Què fa |
|---|---|
| `npm run dev` | `tsx watch`: recarrega en desar |
| `npm run build` | `tsup`: empaqueta a `dist/server.js`, amb el codi de `@talaia/*` a dins ([ADR-0013](../../docs/decisions/0013-acces-bd-kysely.md)) |
| `npm start` | Executa `dist/server.js` (cal `build` abans) |
| `npm run typecheck` | TypeScript strict (`tsconfig.base.json` de l'arrel). `tsc` només comprova tipus, no compila |
| `npm test` | Jest + supertest |
| `npm run lint` | ESLint amb la configuració de l'arrel |

## Variables d'entorn

Es llegeixen del `.env` de l'**arrel** del repo (`dev` i `start` el carreguen amb `--env-file-if-exists`; vegeu `.env.example`). Es validen a l'arrencada a `src/config/env.ts`: si n'hi ha alguna de malament, l'API no arrenca i diu quina és.

| Variable | Per defecte | Què és |
|---|---|---|
| `API_PORT` | `3000` | Port on escolta l'API |
| `DATABASE_URL` | — | Postgres (`postgresql://…`). **Opcional:** sense ella l'API arrenca amb un avís, `/health` funciona i `/punts`, `/punts/{id}`, `/punts/comparacio`, `/punts/{id}/index`, `/punts/{id}/rutes`, `/recomanacions`, `/perfil`, `/perfil/dispositius`, `/perfil/miradors`, `/admin`, `/alertes`, `/punts/{id}/fotos`, `/favorits`, `/plans` i `/observacions` responen 503 `database_unavailable`, i `/visibilitat` funciona amb la foscor estimada. Amb Supabase local: `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| `SUPABASE_URL` | `http://127.0.0.1:54321` | URL del projecte de Supabase. `requireAuth` hi valida els JWT amb el JWKS (`/auth/v1/.well-known/jwks.json`, ADR-0023): 401 si el token és dolent, 503 si Supabase no respon. Al compose de la VM és obligatòria |
| `SUPABASE_SERVICE_ROLE_KEY` | — | Clau `service_role` del mateix projecte. Només per a Storage (ADR-0039): signa les pujades i les lectures dels buckets privats `observacions` i `fotos-punts` i esborra les fotos d'un compte. **Opcional:** sense ella l'API arrenca amb un avís i crear un registre amb fotos, afegir-n'hi, pujar una foto a un punt, la galeria d'un punt amb fotos aprovades i esborrar un compte amb fotos responen 503 `storage_unavailable` (un registre sense fotos es pot crear, els registres es llegeixen amb les URL a `null` i un compte sense fotos es pot esborrar). **Secreta:** salta totes les RLS; mai a l'app ni a la web d'administració. En local, la de `npx supabase status` |
| `OPEN_METEO_BASE_URL` | `https://api.open-meteo.com/v1` | URL base d'Open-Meteo, la mateixa que fa servir el worker: `GET /visibilitat` hi demana la previsió de les ubicacions que no són al catàleg |
| `MOBILICAT_ROUTES_BASE_URL` | `https://api.mobili.cat` | URL base del servei de rutes de Mobilicat. La petició de Talaia a Mobilicat no requereix autenticació. L'API hi afegeix `GET /routes` |
| `APROP_API_KEY` | — | Secret de l'API assignat a Aprop. No s'inclou al repositori ni a l'app; sense configurar-lo, l'accés amb API key retorna 503, però l'accés JWT continua disponible. |

Una variable nova s'afegeix a l'esquema de `src/config/env.ts` i a `.env.example`. Cap secret al repo.

## Estructura

```
src/
  server.ts             Arrencada: valida l'entorn i fa listen
  app.ts                createApp(): middlewares, /api/v1, 404 i handler d'errors (els tests la fan servir sense port)
  config/env.ts         Variables d'entorn validades amb zod i versió de l'API
  openapi.ts            registry de zod-to-openapi i generació del document
  routes/
    index.ts            Router de /api/v1: munta un router per recurs, /openapi.json i /docs
    health.ts           GET /health
    punts.ts            GET /punts (objectiu, bbox, ETag, Cache-Control i 304), GET /punts/comparacio i GET /punts/{id}
    propostes.ts        POST /punts: proposar un punt de la comunitat, que queda PENDENT (HU28)
    esdeveniments.ts    GET /esdeveniments, autenticació API key o JWT
    auth.ts             GET, POST, PATCH i DELETE /perfil (JWT de Supabase, ADR-0023)
    alertes.ts          GET, POST, PATCH i DELETE /alertes: les alertes de l'usuari del JWT (HU16, HU18–HU20)
    dispositius.ts      PUT i DELETE /perfil/dispositius: Expo push tokens (ADR-0028)
    admin.ts            GET /admin/me, GET /admin/usuaris i PATCH /admin/usuaris/{id} (ADR-0029)
    favorits.ts         POST, GET i DELETE /favorits: els punts favorits de l'usuari del JWT (HU25–HU27)
    miradors.ts         POST, GET, PATCH {id} i DELETE {id} /perfil/miradors: els miradors personals de l'usuari del JWT (HU51)
    plans.ts            POST, GET, GET {id}, PATCH {id}, PUT {id}/calendari i DELETE {id} /plans: els plans d'observació de l'usuari del JWT (HU12–HU15)
    xatPla.ts           Xat d'un pla (HU50): codi, unir-se, participants i missatges; muntat a /plans abans de plans.ts
    fotosPunt.ts        GET i POST /punts/{id}/fotos: galeria de les aprovades (HU31) i fotos pendents de moderació (HU30)
    observacions.ts     POST i GET /observacions, GET, PATCH i DELETE {id}, POST {id}/fotos, POST {id}/fotos/{fotoId}/pujada i DELETE {id}/fotos/{fotoId}: registres d'observació amb fotos privades (HU21, HU23, HU24)
    puntIndex.ts        GET /punts/{id}/index: desglossament de l'índex per hores i factors (HU04)
    rutes.ts            GET /punts/{id}/rutes: alternatives des de l'origen de l'usuari (TG-135)
    recomanacions.ts    GET /recomanacions (validació de la consulta i OpenAPI)
    adminPunts.ts       /admin/punts: crear, editar i retirar punts (HU39), muntat a admin.ts
    adminModeracio.ts   /admin/moderacio/punts i /fotos: cues i aprovar o rebutjar punts proposats i fotos (HU40), muntat a admin.ts
    visibilitat.ts      GET /visibilitat: índex d'una ubicació qualsevol (X-Cache i OpenAPI)
    constellacionsVisibles.ts  GET /constellacions/visibles: constel·lacions visibles una nit (OpenAPI)
    query.ts            Helpers de query compartits: números amb missatge en català i paràmetres buits
  punts/
    puntsRepository.ts  Consultes dels punts publicats i del seu índex amb @talaia/db (ADR-0013)
    mapDocument.ts      GeoJSON del mapa i retall per bbox
    documentCache.ts    Document en memòria amb ETag del contingut (MapDocumentCache), amb invalidate()
    puntsService.ts     Memòria cau i bbox del mapa, fitxa i comparació amb l'índex per hores; errors de la base de dades → 503
    puntsAdminRepository.ts  Consultes de l'administració: tots els punts, crear i editar (HU39)
    puntsAdminService.ts     Regles de l'estat, 409 si l'slug existeix, 404, 503, i descarta el document del mapa a cada canvi
    propostesRepository.ts   Inserció de les propostes (COMUNITAT/PENDENT): límit, duplicats i slug en una transacció (HU28)
    propostesService.ts      Contorn de Catalunya (422) i errors 409 de les propostes
  moderacio/
    moderacioRepository.ts  Cues de punts i de fotos pendents; update atòmic (només PENDENT) i, per rebutjar una foto, delete + fitxer en una transacció
    moderacioService.ts     404 o 409 already_moderated quan no es modera res; descarta el mapa en aprovar un punt; signa i esborra les fotos de fotos-punts
  mobilicat/
    routesClient.ts     Client HTTP de GET /routes: validació, timeout i errors tipats
    rutesService.ts     Punt publicat + origen → resum de rutes o resposta parcial
  esdeveniments/
    dates.ts            Límits del dia civil de Catalunya convertits a UTC
    esdevenimentsRepository.ts  Consulta Kysely del calendari i el punt oficial
    esdevenimentsService.ts     Mapatge a la resposta pública i errors de la BD
  index/
    night.ts            Què és «una nit» (12:00 → 12:00, hora de Catalunya) i la nit per defecte
    indexSchemas.ts     Esquemes zod/OpenAPI de l'índex per hora (IndexHora), compartits per /punts/{id} i /punts/{id}/index
    breakdownService.ts Punt + nit → DesglossamentIndex; 404 si el punt no és públic, 503 si la BD falla
  alertes/
    alertesRepository.ts  Alertes de l'usuari amb @talaia/db: sempre filtrades pel perfil del JWT
  favorits/
    favoritsRepository.ts  Favorits d'un perfil amb @talaia/db: sempre filtrats pel perfil i pels punts publicats
    favoritsService.ts     Hora en curs de l'índex, 404 si el punt no és publicat i errors de la BD → 503
  miradors/
    miradorsRepository.ts  Miradors personals d'un perfil amb @talaia/db: límit i mateix lloc en una transacció, nom repetit per l'índex únic
    miradorsService.ts     Contorn de Catalunya (422), errors 404 i 409 i errors de la BD → 503
  plans/
    plansRepository.ts  Plans d'un perfil amb @talaia/db: sempre filtrats pel perfil, amb el punt (també si s'ha retirat)
    plansService.ts     Nom del punt per idioma, regles de temps de l'edició (validaCanvis), 422 si el punt o l'esdeveniment no hi són, 404 i errors de la BD → 503
    accesPla.ts         rolAlPla: creador, participant o null (404) d'un perfil en un pla (ADR-0044)
    xatPlaRepository.ts Codi d'invitació, unir-se (pla bloquejat mentre es compta), participants i missatges amb el cursor
    xatPlaService.ts    Regles d'accés del xat (404/403), generació del codi, quotes i errors de la BD → 503
    quota.ts            Quota per perfil en memòria (finestra fixa, 429 amb Retry-After)
  observacions/
    observacionsRepository.ts  Registres d'un perfil amb @talaia/db: límits, primera posició lliure, fotos pendents de més de 2 h, modificar, treure fotos i esborrar
    observacionsService.ts     Nit de l'observació, camins <perfil>/<registre>/<foto>.<ext>, URL signades i errors (404, 409, 422)
    storageGateway.ts          StorageGateway: un bucket de Supabase Storage amb la service_role (ADR-0039); errors → 503 storage_unavailable (no a les lectures)
  fotosPunt/
    fotosPuntRepository.ts     Fotos d'un perfil a un punt publicat: posició 0–4, 20 pendents per perfil i fotos sense pujar de més de 2 h; les aprovades d'un punt
    fotosPuntService.ts        Camins <punt>/<foto>.<ext>, pujada signada, URL signades de la galeria i errors (404, 409)
  recomanacions/
    franja.ts           Franja horària local de Catalunya (Europe/Madrid) → UTC, amb el canvi d'hora
    finestra.ts         Finestra horària d'un esdeveniment del calendari (codi pur, TG-140)
    rutes.ts            Estimació del temps en cotxe per al radi de /recomanacions
    recomanacionsRepository.ts  Punts dins del radi (PostGIS) i índex de la franja
    recomanacionsMemoria.ts     El catàleg i l'índex en memòria, 60 s (RNF02, TG-224)
    recomanacionsService.ts     Rànquing: millor hora, mitjana i distància; errors de la base de dades → 503
  constellacions/
    constellacionsService.ts  Catalunya, nit que toca i memòria cau del càlcul de @talaia/index
  visibilitat/
    catalunya.ts        `isInCatalonia`: dins del contorn o a 1,5 km o menys (codi pur)
    contornCatalunya.ts Contorn oficial de l'ICGC simplificat (MultiPolygon). Generat: data/README.md
    lruCache.ts         Memòria cau amb caducitat, LRU, una sola càrrega per clau i la caducada si falla
    sqmRepository.ts    El punt publicat amb SQM més proper i la seva posició (PostGIS)
    visibilitatService.ts  Cel·la, previsió i SQM en memòria cau, límits d'Open-Meteo, efemèrides i fórmula
  middleware/errors.ts  ApiError, 404 i handler central d'errors
```

## `GET /constellacions/visibles` (HU32, TG-209)

Quines constel·lacions es veuen una nit des de la ubicació de l'usuari, amb l'hora en què són més altes (tipus `ConstellacionsVisibles` a `@talaia/shared`). És un càlcul pur amb Astronomy Engine (`constellacionsVisibles` de `@talaia/index`): no cal `DATABASE_URL` ni cap servei extern.

- **Paràmetres:** `lat` i `lon` obligatoris, dins de Catalunya (el mateix contorn que `/visibilitat`; fora, 422 `fora_de_catalunya`), i `nit` (`YYYY-MM-DD`, el dia del vespre) opcional: per defecte, la que toca (`upcomingNight`: a partir de les 06:00, la que ve). Només s'accepten de la nit anterior a la que toca fins a un any vista (366 nits); fora d'aquest marge, 400 `validation_error`. Així ningú no pot forçar càlculs nous a cada petició amb nits del 2000 al 2100.
- **Què és visible:** cada una de les 88 constel·lacions de la IAU es representa pel seu centre (la mitjana de la seva àrea segons els límits oficials) i compta com a visible si el centre arriba a **12°** d'alçada durant la **foscor**: del final del crepuscle nàutic (Sol a −12°) al començament del de l'endemà. Per a cadascuna: `alcadaMaxima`, `azimut` i `horaMaxima` (quan és més alta i cap on cal mirar), `visibleDes`/`visibleFins` (la franja contínua que conté `horaMaxima`: entre aquests dos instants el centre no baixa dels 12°) i `franges`, totes les franges contínues en ordre. Una constel·lació a prop del pol pot tenir-ne dues: la Lira, al Montsec el 15/12, és alta de 17:33 a 20:23 UTC, es pon i torna a passar dels 12° a les 06:03. Ordenades de la més alta a la més baixa.
- **El catàleg** (TG-208: nom en ca/es/en, mite i curiositats) s'hi uneix pel `codi`, l'abreviatura de la IAU (`Ori`, `UMa`…). Mentrestant, la resposta porta el nom oficial en llatí (`nomLlati`).
- **Memòria cau:** el resultat d'una cel·la de 0,01° (la mateixa de `/visibilitat`) i una nit no canvia, i se'n guarden 1.000 combinacions durant un dia. Cada càlcul nou triga uns 35 ms. `Cache-Control: private, max-age=3600`, perquè la URL porta la ubicació.

```bash
curl 'http://localhost:3000/api/v1/constellacions/visibles?lat=42.02&lon=0.74&nit=2026-11-30'
# {"nit":"2026-11-30","lat":42.02,"lon":0.74,"foscor":{"inici":"2026-11-30T17:33:00.000Z","fi":"2026-12-01T06:00:00.000Z"},
#  "alcadaMinima":12,"constellacions":[{"codi":"Aur","nomLlati":"Auriga","alcadaMaxima":88.9,"azimut":146.4,
#  "horaMaxima":"2026-12-01T01:13:00.000Z","visibleDes":"2026-11-30T17:43:00.000Z","visibleFins":"2026-12-01T06:00:00.000Z",
#  "franges":[{"des":"2026-11-30T17:43:00.000Z","fins":"2026-12-01T06:00:00.000Z"}]}, …]}
```

## Administració del calendari (HU42, TG-198)

Les rutes `/admin/esdeveniments` exigeixen JWT d'un administrador no bloquejat i responen
amb `Cache-Control: no-store`. `GET /opcions` retorna els fenòmens publicables, les publicacions
existents i els mètodes de càlcul disponibles. `GET /` llista totes les ocurrències, també les
retirades; `GET /{id}` en retorna el detall administratiu. `POST /` crea una ocurrència i
`PATCH /{id}` en modifica els camps enviats; `{ "publicat": false }` la retira i
`{ "publicat": true }` la torna a publicar. El codi és estable, únic i no es pot editar.

El cos de creació inclou les dates ISO amb zona, precisió, fenomen, font **o** mètode de càlcul,
textos de visibilitat i observació en ca/es/en, rellevància, dificultat i dades opcionals de
pluja. Les dates i la precisió es validen conjuntament; `maxim` i `precisio.maxim` poden ser
`null` alhora. Els objectes enviats en un PATCH (com `textos` o `precisio`) substitueixen l'objecte
sencer. No s'editen els textos generals del fenomen ni el detall del càlcul. L'administrador ha
d'aportar les tres llengües en crear una ocurrència; una edició no pot eliminar traduccions
completes ja existents. Les dades antigues incompletes mantenen la reserva al català. Ha
d'escollir una font que realment documenti l'ocurrència. Els errors inclouen `validation_error`
(400), `event_not_found` (404), `event_already_exists` (409), `phenomenon_not_found`,
`source_not_found` i `method_not_found` (422).

La retirada conserva la fila i les referències; l'endpoint públic la deixa de retornar. El
tractament dels plans existents s'adapta a TG-198. Els clients de l'app poden mantenir dades en
memòria cau; una modificació no força l'actualització immediata dels dispositius.

Les proves PostgreSQL de TG-198 (`adminIntegration`, `adminFlowIntegration` i
`retiredEventIntegration`) requereixen una **base buida i aïllada**, mai la base compartida o de
producció: hi insereixen dades i no les esborren. Primer cal definir la funció
`public.set_data_actualitzacio` com a `services/api/src/testing/tg198-fixture.sql`, aplicar-hi les
migracions `20261013120000_crea_calendari_astronomic.sql`,
`20261015120000_procedencia_fenomens_calculats.sql` i
`20261129123825_estat_publicacio_esdeveniments.sql`, i després el fixture i els seeds 02 i 03.
Amb la URL d'aquesta base a `TG198_TEST_DATABASE_URL`, executar:

```bash
npm test -w services/api -- --runInBand 'adminIntegration|adminFlowIntegration|retiredEventIntegration'
```

A CI s'executen amb cobertura sobre un contenidor PostgreSQL efímer. En local són optatives i
només s'executen si es configura `TG198_TEST_DATABASE_URL`.

El fixture simplifica perfils, punts i plans; aquestes proves no substitueixen una verificació de
les migracions completes, Supabase Auth, PostGIS ni Expo Go.

## `GET /esdeveniments` (TG-108, TG-281)

El llistat compartit amb Aprop i l'app retorna `ubicacio` amb nom i coordenades. Quan hi ha
índexs positius per a la finestra d'observació, tria el punt publicat amb el millor valor
horari disponible; si no n'hi ha o falla la consulta dels índexs, conserva el punt general
d'Àger. Les pluges i els eclipsis fan servir l'índex corresponent i les altres categories el
cel estrellat com a aproximació. Per als esdeveniments llargs en curs, es mira la propera nit.
El valor màxim no garanteix condicions iguals en tota la finestra i la resposta no n'indica
l'hora. El contracte, les excepcions i els límits són a l'[ADR-0046](../../docs/decisions/0046-ubicacio-recomanada-aprop.md).

## `GET /esdeveniments/{id}` (HU10, TG-138)

Retorna la fitxa completa d'un esdeveniment publicable: camps bàsics del calendari, punt
general de referència, explicació del fenomen i de l'ocurrència i consells d'observació.
`horari` repeteix els instants `inici`, `maxim` i `fi` en UTC i associa a cadascun la seva
`precisio` (`dia`, `hora`, `minut` o `segon`). Per exemple, `maxim: 12:00Z` amb precisió
`dia` representa el dia conegut del màxim, no pas una hora astronòmica exacta.

`Accept-Language` admet preferències estàndard com `es-ES,es;q=0.9,en;q=0.8`; se selecciona
la primera llengua disponible entre català, castellà i anglès. Els camps que encara no tenen
traducció es completen en català, que també és l'idioma per defecte. El dataset actual conté
textos en català; les traduccions s'incorporen a la tasca d'i18n del contingut. El llistat
continua en català per al contracte acordat amb Aprop.

Exemple de resposta resumit:

```json
{
  "id": "orionids-2026",
  "tipus": "pluja_estels",
  "nom": "Oriònids",
  "inici": "2026-10-02T00:00:00.000Z",
  "maxim": "2026-10-21T12:00:00.000Z",
  "fi": "2026-11-07T23:59:59.000Z",
  "descripcio": "Pluja anual de meteors ràpids associada al cometa Halley.",
  "ubicacio": { "nom": "Centre d'Observació de l'Univers", "latitud": 42.024603, "longitud": 0.73684 },
  "font": "IMO",
  "horari": {
    "inici": "2026-10-02T00:00:00.000Z",
    "maxim": "2026-10-21T12:00:00.000Z",
    "fi": "2026-11-07T23:59:59.000Z",
    "precisio": { "inici": "dia", "maxim": "dia", "fi": "dia" }
  },
  "explicacio": {
    "fenomen": "Pluja anual de meteors ràpids associada al cometa Halley.",
    "particularitat": "El màxim és prou ample perquè també siguin útils les nits pròximes.",
    "observacioGeneral": "Busqueu un cel fosc durant la segona meitat de la nit.",
    "observacioEsdeveniment": "Observeu la matinada del màxim, quan Orió sigui més alt."
  },
  "objectiuCel": { "tipus": "radiant", "ascensioRecta": 95, "declinacio": 16 }
}
```

`objectiuCel` (TG-247) diu què s'ha de buscar al cel per veure'l, per a «Apunta al cel» de l'app:
`{ tipus: 'lluna' }` a les fases, les superllunes i els eclipsis de Lluna; `{ tipus: 'planeta',
planeta }` a les conjuncions, amb el primer planeta del codi del fenomen
(`conjuncio-lluna-jupiter` → `jupiter`, `conjuncio-mart-jupiter` → `mart`); i el radiant (J2000,
en graus, de `radiant_maxim`) a les pluges d'estels. Un eclipsi de Sol, o una pluja sense radiant,
porta `null`.

Respon 404 si l'identificador no correspon a cap esdeveniment publicable; manté 401 per
credencial absent o invàlida i 503 quan no es pot consultar la base de dades o el punt oficial.

## `GET /punts` (ADR-0012)

Un sol GeoJSON `FeatureCollection` amb tots els punts `PUBLICAT`: `[lon, lat]` amb 6 decimals i les propietats `id`, `nom`, `municipi`, `index` i, sense `objectiu`, `condicions`. `index` és el de l'**hora en curs** que ha desat el worker (TG-99), o `null` si encara no s'ha calculat (l'app pinta el marcador en gris). Què volen dir `deDia` i `actiu`, i quin dels dos decideix el color, és al punt «`index.deDia` i `index.actiu`» de sota.

- **`?objectiu=`** (HU47, TG-273, ADR-0041): opcional, un dels set objectius (`OBJECTIUS_INDEX` de `@talaia/shared`); un altre valor és un 400 `validation_error`. Amb objectiu, `index` és el d'aquell fenomen (la fila `index_visibilitat` amb aquell `objectiu`).
- **`index.deDia` i `index.actiu`** (ADR-0041): `deDia` és el factor `sol` 0 de la fila `cel_estrellat` de la mateixa hora, per a tots els objectius (un segon `left join` quan l'objectiu és un altre). `actiu` diu si el fenomen passa a aquella hora (la `condicio` de l'objectiu més gran que 0; a la fila `cel_estrellat`, el `sol`). El color del mapa es decideix per `actiu`: a l'hora de la posta, `posta_sol` porta `deDia: true` i `actiu: true`. Els favorits també el porten.
- **Sense `objectiu`:** cada punt porta `condicions` (`CondicionsPunt`: `nuvols`, `lluna`, `foscor` i `humitat`, de 0 a 1, i `deDia`, dels factors de la fila `cel_estrellat`; `humitat` és `null` a les files de la v1; `foscorEstimada` i `humitatCorregida`, de les columnes de la mateixa fila, per no presentar la foscor estimada com a mesurada i per citar l'SMC), o `null` si encara no s'han calculat o si als factors hi falta `nuvols`, `lluna` o `foscor` (amb un avís al log). **Transició:** també porta l'`index` del cel estrellat, com abans, perquè el mapa d'ara el continua llegint. Està marcat com a deprecated a l'OpenAPI i es treurà quan l'app enviï l'objectiu (TG-274).
- **Memòria cau:** un document per objectiu (més el de sense objectiu) i per idioma, que es construeix quan es demana i es regenera si té més de 5 minuts. L'`ETag` és un hash del contingut i de l'objectiu: el d'un objectiu no dona mai un 304 en un altre. Les peticions simultànies comparteixen una sola consulta, i si la base de dades falla se serveix l'últim document (503 si no n'hi ha cap). Quan l'administració crea, edita o retira un punt (`/admin/punts`), es descarten els documents de tots els objectius i la petició següent els regenera.
- **HTTP:** `Cache-Control: public, max-age=<segons fins a la propera hora>`. Amb `If-None-Match` igual a l'`ETag` (també `W/"…"`, que és com el deixa Nginx), 304 sense cos.
- **`?bbox=minLon,minLat,maxLon,maxLat`:** opcional. Retalla el document en memòria, sense consultar la base de dades. Si és invàlid, 400 `validation_error`.
- **Hora en curs i versió del worker** (ADR-0012, TG-99): a cada petició, l'API compara l'hora en curs (rellotge de l'API, sense anar a la BD) amb la del document, i si ha canviat el regenera amb l'índex de l'hora nova. A més, com a molt un cop per minut llegeix l'última execució de `execucions_worker` que ha desat algun punt, i si ha canviat també el regenera. L'`ETag` continua sent el hash del contingut.

## Proposar un punt: `POST /punts` (HU28, TG-214)

Un usuari proposa un punt d'observació nou (cos `PuntProposatNou` a `@talaia/shared`: `nom` i `municipi` de 1–100 caràcters, `descripcio` de 1–1000, retallats als extrems, i `lat`/`lon`). Passa per `requireUser`, només en aquesta ruta: el `GET /punts` del mateix camí continua sent públic. El cos és estricte: un `estat`, un `origen` o un `creadorId` són un 400.

- **Dins de Catalunya, en dos passos:** zod mira la caixa `CATALUNYA` (`@talaia/shared`, la mateixa de `/admin/punts` i de l'app, que no ofereix proposar un lloc de fora), que atura `lat` i `lon` intercanviades (400 `validation_error`); després, el servei mira el contorn de l'ICGC amb 1,5 km de marge (`isInCatalonia`, el de `/visibilitat`): un punt d'Andorra, de la Catalunya Nord o del mar és un 422 `fora_de_catalunya`.
- **El punt:** `origen = 'COMUNITAT'`, `estat = 'PENDENT'` i `creador_id` = el perfil del JWT. `slug` = el nom en kebab-case sense accents + `-` + 6 caràcters hexadecimals aleatoris (`mirador-de-la-mola-3f9a1c`); si ja existeix (`on conflict ("slug") do nothing`), es prova un altre sufix una vegada, i si torna a topar, 500. L'estació XEMA és la més propera; `sqm` i `horitzo` queden a `null`. `textos.ca` l'omple el trigger `sincronitza_textos_ca_punt`.
- **Límits:** com a molt 10 propostes `PENDENT` per usuari (`MAX_PROPOSTES_PENDENTS`, 409 `proposal_limit_reached`) i cap a 10 m o menys (`MATEIX_LLOC_M`) d'una altra proposta pendent seva (409 `proposal_already_exists`). Es comprova en una transacció amb el perfil bloquejat (`for update`), com als plans. A la base de dades, l'índex únic parcial `punts_propostes_pendents_nom_key` (`(creador_id, lower(nom)) where estat = 'PENDENT'`) impedeix dues propostes pendents amb el mateix nom: un 23505 d'aquest índex també és 409 `proposal_already_exists`; un 23505 de qualsevol altre índex no.
- **No surt a l'app:** `/punts`, la fitxa, `/recomanacions` i el worker només llegeixen els `PUBLICAT`, i no es descarta el document del mapa. Per això la resposta (201, `PuntProposat`: `id`, `nom`, `municipi`, `descripcio`, `lat`, `lon`, `estat: 'PENDENT'` i `dataCreacio`; `Cache-Control: no-store`) **no porta `Location`**: `GET /punts/{id}` respondria 404. La moderació és la TG-220.

Errors: JWT absent o invàlid → 401; compte bloquejat → 403 `account_blocked`; cos invàlid o fora de la caixa → 400 `validation_error`; usuari sense perfil → 404 `profile_not_found`; 409 `proposal_limit_reached` i `proposal_already_exists`; fora del contorn → 422 `fora_de_catalunya`; sense `DATABASE_URL` → 503 `database_unavailable`; un error inesperat de la base de dades → 500 `internal_error`.

## `GET /punts/{id}` (HU07, TG-92)

La fitxa d'un punt `PUBLICAT` (tipus `PuntFitxa` a `@talaia/shared`): metadades del catàleg, `lat`/`lon`, la foscor del cel `sqm` (mag/arcsec², ADR-0020; `null` si no està calculada) i `index`:

- `actual`: l'índex de l'hora en curs (UTC, a l'hora en punt) amb els factors i `foscorEstimada`, o `null` si el worker encara no l'ha calculat.
- `properesHores`: les `?hores=` següents (1–48, per defecte 24), en ordre. Si el worker n'ha calculat menys, només hi ha les que hi ha.
- **`?objectiu=`** (TG-341, ADR-0041): opcional, un dels set objectius (com `/punts?objectiu=`; un altre valor és un 400). L'índex és el d'aquell fenomen i els factors, els de `FactorsIndex`: a la posta, la sortida i l'eclipsi, que no porten Sol, `sol` és la condició (0 a les hores en què no passa) i no hi ha `foscor` ni `lluna`. És el que fa servir la fitxa oberta des d'una cerca o del mapa amb un fenomen. Sense, el cel estrellat. `GET /punts/{id}/index` també l'admet.

També porta `valoracio` (HU53, TG-328): `{ mitjana, total }`, la mitjana amb un decimal i el nombre de les `valoracioLloc` de les observacions de tots els usuaris en aquell punt, o `null` si no n'hi ha cap. Cada registre compta, també si un usuari en té més d'un.

Errors: `id` que no és un UUID o `hores` fora de rang → 400 `validation_error`; punt inexistent o no publicat → 404 `punt_not_found` (l'app tracta el 400 i el 404 igual: «aquest punt no existeix»); sense base de dades → 503. `Cache-Control` d'1 minut com a molt (no fins a la propera hora, com `/punts`), perquè una valoració nova es vegi aviat a la mitjana: qui ja tenia la fitxa desada pot trigar aquest minut a veure-la.

## `GET /punts/comparacio` (HU03, TG-196)

L'índex per hores de **2 a 4 punts** publicats en una mateixa vista (tipus `ComparacioPunts` a `@talaia/shared`), per a la pantalla de comparació (TG-197). Llegeix el mateix que la fitxa (`index_visibilitat`: l'hora en curs i les `?hores=` següents, 1–48, per defecte 24), però amb **una sola consulta per taula** per a tots els punts (`findPublishedMany` i `indexHoresMany` del repositori).

```
GET /api/v1/punts/comparacio?ids=7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d,0b8e6f5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b&hores=2
```

```json
{
  "hores": ["2026-12-01T21:00:00.000Z", "2026-12-01T22:00:00.000Z", "2026-12-01T23:00:00.000Z"],
  "punts": [
    {
      "id": "7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d",
      "nom": "Observatori del Montsec",
      "municipi": "Àger",
      "lat": 42.0244,
      "lon": 0.7364,
      "sqm": 21.4,
      "index": [
        { "hora": "2026-12-01T21:00:00.000Z", "valor": 84, "franja": "ras", "factors": { "nuvols": 1, "sol": 1, "foscor": 0.9, "lluna": 0.7 }, "foscorEstimada": false, "versio": 2 },
        { "hora": "2026-12-01T22:00:00.000Z", "…": "…" },
        { "hora": "2026-12-01T23:00:00.000Z", "…": "…" }
      ]
    },
    {
      "id": "0b8e6f5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b",
      "nom": "Cap de Creus",
      "municipi": "Cadaqués",
      "lat": 42.3189,
      "lon": 3.3159,
      "sqm": null,
      "index": [null, { "hora": "2026-12-01T22:00:00.000Z", "…": "…" }, { "hora": "2026-12-01T23:00:00.000Z", "…": "…" }]
    }
  ]
}
```

- **`ids`:** de 2 a 4 UUID diferents separats per comes (també val `?ids=a&ids=b`). No distingeix majúscules; la resposta els dona en minúscules. Els punts surten **en l'ordre d'`ids`**.
- **Eix comú:** `hores` és sempre l'hora en curs (UTC, a l'hora en punt) i les `hores` següents, és a dir, `hores + 1` instants, encara que no hi hagi índex. `index[k]` de cada punt és el de `hores[k]` (un `IndexHora`, com a la fitxa), o `null` si el worker no l'ha calculat per a aquell punt i hora.
- **Idioma:** el `nom` segueix `Accept-Language`, com a la fitxa (`Vary: Accept-Language`).
- **Errors:** `ids` que falta, amb menys de 2 o més de 4 punts, repetits o que no són UUID, o `hores` fora de rang → 400 `validation_error`; algun id que no és de cap punt `PUBLICAT` → 404 `punt_not_found` (el missatge diu quins); sense base de dades o amb la base de dades caiguda → 503 `database_unavailable`. `Cache-Control` fins a la propera hora.
- **Ruta:** és al router de la fitxa (`routes/punts.ts`), abans de `/:id`, perquè `comparacio` no s'interpreti com un id.

## `GET /punts/{id}/index` (HU04, TG-104)

El desglossament de l'índex d'un punt per a una nit: una entrada per hora amb el valor (0–100), la franja i els quatre factors de la fórmula v1 ([ADR-0018](../../docs/decisions/0018-formula-index-v1.md)): `nuvols`, `sol`, `foscor` i `lluna`, de 0 a 1, més `foscorEstimada`. El tipus és `DesglossamentIndex` a `@talaia/shared` i les dades surten de la taula `index_visibilitat`, que escriu el worker cada hora (TG-99): l'API no calcula res.

```json
{
  "punt": { "id": "6f1c2b7e-…", "nom": "Mirador del Montsec", "municipi": "Àger" },
  "nit": "2026-10-19",
  "hores": [
    { "hora": "2026-10-19T19:00:00.000Z", "valor": 89, "franja": "ras",
      "factors": { "nuvols": 1, "sol": 1, "foscor": 0.95, "lluna": 0.8 }, "foscorEstimada": false }
  ]
}
```

- **La nit** (`?nit=YYYY-MM-DD`, el dia del vespre, com `ConsultaRecomanacions.data`) va de les **12:00 locals** d'aquell dia a les 12:00 de l'endemà, en hora de Catalunya (`Europe/Madrid`, `nit.ts` de `@talaia/shared`, que `src/index/night.ts` reexporta amb l'esquema de `?nit=`): la nit del canvi d'hora té 25 o 23 hores. Sense `nit`, la d'avui: fins al migdia, la que s'està acabant; a partir del migdia, la que ve.
- **Només les hores calculades.** Si el worker encara no ha passat, `hores` és `[]` amb 200. Les hores de dia hi són amb `factors.sol = 0` i valor 0, perquè el component (TG-105) pugui mostrar on comença la nit.
- **Errors:** `id` que no és un UUID o `nit` invàlida o fora del 2000–2100 → 400 `validation_error`; cap punt `PUBLICAT` amb aquest `id` → 404 `punt_not_found` (com a `/punts/{id}`); sense `DATABASE_URL` o amb la base de dades caiguda → 503 `database_unavailable`.
- **HTTP:** `Cache-Control: public, max-age=<segons fins a la propera hora>`, com `/punts`: l'índex només canvia quan el worker recalcula.
- **Comparteix amb `/punts/{id}`** les consultes del repositori (`findPublished`, `indexHores`) i l'esquema `IndexHora` de l'OpenAPI (`src/index/indexSchemas.ts`); la ruta és un router a part (`routes/puntIndex.ts`).

## `GET /punts/{id}/rutes` (TG-135)

Consulta separada de la fitxa: l'app envia l'origen de la ubicació actual del dispositiu i l'API
resol el destí amb les coordenades del punt publicat. La fitxa `GET /punts/{id}` no crida
Mobilicat; si el proveïdor falla, la fitxa es continua mostrant. La consulta de rutes requereix
autenticació Talaia per no exposar públicament un intermediari cap a Mobilicat, i porta
`Cache-Control: private, no-store`, perquè la query conté la ubicació de l'usuari.

```http
GET /api/v1/punts/6f1c2b7e-3a9d-4c58-9e0b-2d7f1a4c8b35/rutes?lat=41.3851&lon=2.1734
```

`id` ha de ser un UUID publicat. `lat` i `lon` són coordenades WGS84 de l'origen, amb latitud
entre −90 i 90 i longitud entre −180 i 180. Cal `DATABASE_URL` per resoldre el destí.
`sortida` és opcional: un instant ISO 8601 amb zona horària, per exemple
`2026-11-23T18:30:00.000Z`. Si falta, la consulta es fa per sortir ara.
Abans d'enviar l'origen a Mobilicat, Talaia arrodoneix les coordenades a tres decimals (uns 100 m
de precisió) per no transmetre la ubicació exacta del dispositiu. Les hores de les alternatives es
retornen en UTC amb el sufix `Z`.

Per cada consulta, l'API fa una sola petició a Mobilicat amb `sortida` o l'instant actual en UTC,
`timePreference=DEPART_AT`, els modes `WALK,BIKE,BIKE_SHARE,CAR,PUBLIC_TRANSPORT` i `limit=5`.
Mobilicat ordena les alternatives de millor a pitjor: la primera és la que arriba abans per a una
sortida demanada. Això no implica que sigui la de menor durada. L'absència d'un mode en les alternatives
rebudes tampoc demostra que no hi hagi cap ruta d'aquell mode.

La resposta és `RutesPunt` (`@talaia/shared`), amb `estat`, `destacada` i `alternatives`. Cada
alternativa conserva els totals de Mobilicat (`distanciaMetres`, `duradaSegons`), la sortida i
l'arribada, els transbordaments i els modes dels trams; els trams de transport públic poden incloure
el tipus de vehicle, la línia i l'operador. `destacada` repeteix la primera alternativa de la llista.
Cada tram pot portar `efectesAvisos`, una llista de codis d'efecte únics en l'ordre rebut, per
exemple `["DETOUR", "UNKNOWN_EFFECT"]`. Una llista buida indica que el proveïdor ha enviat
una llista buida; el camp s'omet quan les dades no són interpretables. Un avís identificable
amb un efecte desconegut o invàlid es normalitza a `UNKNOWN_EFFECT`. Ni l'absència del camp ni
una llista buida garanteixen que no hi hagi incidències. No s'exposen els textos originals,
les causes, la severitat ni els enllaços; els avisos defectuosos no invaliden la ruta.
No es recalculen els totals a partir dels trams. Si Mobilicat retorna una durada o una distància
decimal, el client l'arrodoneix a l'enter més proper per mantenir el contracte de Talaia. No cal que
la resposta inclogui `walkDistanceMeters`, perquè Talaia no l'utilitza. Cada alternativa es valida
per separat: una ruta malformada o amb un mode de tram desconegut s'omet, però es conserven les altres
que siguin vàlides; si cap no ho és, la resposta parcial és `no_disponible`.

| `estat` | `destacada` i `alternatives` | Significat |
|---|---|---|
| `disponible` | Ruta destacada i fins a cinc alternatives | Mobilicat ha retornat rutes. |
| `sense_rutes` | `null` i `[]` | Mobilicat ha respost 200 amb `routes: []`; no s'han trobat propostes amb aquests modes i aquest horari. |
| `no_disponible` | `null` i `[]` | Timeout, error HTTP (inclòs el 501), error de xarxa o resposta invàlida. La ruta de Talaia respon 200 amb aquest estat parcial. |

Un JWT absent o invàlid dona 401 `unauthorized`; un compte bloquejat dona 403 `account_blocked`;
un UUID invàlid, coordenades fora de rang o `sortida` malformada donen 400 `validation_error`; un punt no publicat dona
404 `punt_not_found`; un error de base de dades dona 503 `database_unavailable`. Talaia respon 429
`too_many_requests` amb `Retry-After` si el compte o la instància ha de respectar l'interval mínim
de **5 s** abans de consultar de nou. Mobilicat té un timeout inicial de **5 s** i Talaia no hi fa
reintents automàtics.

El limitador en memòria aplica els cinc segons per compte i globalment: totes les persones usuàries
comparteixen el límit global de la instància (fins a 12 consultes per minut). Això assumeix que
Mobilicat veu la instància de Talaia com un únic dispositiu i compleix la interpretació més estricta
de la seva instrucció. El desplegament actual té una sola instància d'API; si s'afegeixen rèpliques,
caldrà coordinar el limitador amb un magatzem compartit. TG-136 ha d'evitar duplicats mentre una
consulta és en curs i respectar també `Retry-After`.

## `GET /recomanacions` (HU01, TG-100; HU02, TG-133; HU11, TG-140; HU34, TG-212)

El rànquing de punts per a la consulta de «Què vols veure?» (`ParametresRecomanacions` → `RecomanacionsResposta` a `@talaia/shared`). Només l'origen és obligatori: `lat` i `lon`. La resta és opcional, i el servei l'omple (`resolConsulta`):

| Paràmetre | Valors | Per defecte |
|---|---|---|
| `objectiu` | `ObjectiuObservacio`: `pluja_estels`, `via_lactia`, `posta_sol`, `sortida_sol` i `eclipsi` es classifiquen amb el seu índex (ADR-0041); dels tres últims només compten les hores en què passen (TG-341). La resposta porta l'`objectiu` de l'índex que s'ha fet servir, per passar-lo a la fitxa | `cel_estrellat`; amb un `esdevenimentId` d'un eclipsi, `eclipsi` |
| `data` | la nit, `YYYY-MM-DD`, entre el 2000 i el 2100 | la nit que toca (`upcomingNight`): fins a les 06:00, la que s'acaba; després, la que ve. No és com a `/punts/{id}/index` (12:00): al matí, la nit que s'acaba només té hores de dia |
| `desDe`, `finsA` | hores locals de Catalunya, 0–23, diferents; **van juntes** (només una → 400) | la nit sencera, de 12:00 a 12:00 (des de l'hora en curs) |
| `tempsMaxim` | minuts en cotxe, 1–600 | **60** (≈ 46,2 km); amb `esdevenimentId`, sense límit si s’omet |
| `limit` | 1–100 | 20 |
| `esdevenimentId` | el `id` (`codi`) de `GET /esdeveniments/{id}`; **no va amb** `data`, `desDe` ni `finsA` (→ 400) | — |
| `constellacio` | «On veure-la» (HU34, TG-212): el codi de la IAU (`Ori`, `UMa`…, el `codi` de `/constellacions/visibles`); **no va amb** `esdevenimentId` ni amb un altre `objectiu` (→ 400); desconegut → 404 `constellation_not_found` | — |

**Per a una constel·lació** (`constellacio`, TG-212): llegeix l'índex de l'objectiu `constellacions` (ADR-0041, `index_visibilitat.objectiu`) i el multiplica, hora a hora i punt a punt, pel factor de l'alçada del centre de la constel·lació (`factorAlcadaConstellacio` de `@talaia/index`: 0 sota 12°, 1 a partir de 30°, en línia recta entremig). `millorHora.factors.alcada` porta aquest factor, i la resposta, `constellacio: { codi, nomLlati }`. Si la constel·lació no arriba a 12° de nit (amb el factor Sol > 0) en cap hora de la franja des de cap punt del radi, per exemple el Sagitari al desembre, que només és amunt de dia, `avis: 'constellacio_no_visible'` (tots els índexs són 0); sense cap hora calculada, `sense_previsio`. El rànquing és l'habitual (millor hora, mitjana i distància). L'alçada és geomètrica: no té en compte el perfil d'horitzó del punt.

**«A prop meu»** (HU02): amb només la ubicació de l'usuari, `?lat=41.39&lon=2.17` torna el rànquing de la nit en curs a 60 minuts en cotxe. La resposta porta la `data` i el `tempsMaxim` que s'han fet servir, perquè l'app ensenyi la consulta resolta. La mateixa definició valida i documenta la query (ADR-0011).

- **Radi:** aquest rànquing continua estimant el temps en cotxe amb un radi en línia recta a **60 km/h** i un **desviament ×1,3** per les carreteres (`rutes.ts`): 150 min → 115,4 km. El `tempsEstimat` de cada punt surt de la mateixa fórmula a la inversa. La consulta directa a Mobilicat s'utilitza a `GET /punts/{id}/rutes`.
- **Nit i franja:** una nit va de les 12:00 locals de `data` a les 12:00 de l'endemà, com a `GET /punts/{id}/index` (`INICI_NIT` a `franja.ts`). Una hora d'abans de les 12 és la de l'endemà: de 01 a 05 amb `data=2026-10-21` és la matinada del 22. Si `finsA` < `desDe`, la franja acaba l'endemà de `desDe`. Es passa a UTC amb el canvi d'hora. Si ja ha començat, només compten les hores des de l'hora en curs; si ja ha acabat, 400 `franja_passada`.
- **Rànquing:** per a cada punt publicat dins del radi, la **millor hora** de la franja (l'índex més alt; la primera si n'hi ha d'empatades), la **mitjana** i `horesAmbIndex` (de quantes hores surt la mitjana). S'ordena per la millor hora, després per la mitjana i després per la distància. Es retornen els `limit` primers; `total` diu quants punts hi ha dins del radi.
- **Memòria** (RNF02, TG-224): el catàleg i l'índex de cada franja es guarden 60 s a l'API (`recomanacionsMemoria.ts`), i les peticions simultànies comparteixen la lectura. Un canvi del catàleg des de l'administració o la moderació ho descarta al moment; un recàlcul del worker pot trigar fins a 60 s a veure-s'hi.
- **Sense índex** (una nit més enllà de la previsió, ~4 dies): 200 amb `millorHora` i `mitjana` a `null` i els punts per distància. L'app hi pot dir «encara no hi ha previsió».
- **Objectiu:** es valida, però l'índex v1 és el mateix per a tots (ADR-0018). Per a `posta_sol` i `sortida_sol` surt baix, perquè el factor Sol val 0 de dia: l'adaptació per fenomen és d'un sprint posterior.

**«On veure-ho»** (HU11, TG-140): amb `esdevenimentId`, la nit i la franja surten de l'esdeveniment (`finestraEsdeveniment` a `finestra.ts`) i la resposta porta, a més, `esdeveniment` (`{ id, inici, maxim, fi }`). Es combina amb l'origen, `tempsMaxim`, `limit` i `objectiu`.

- **Hores conegudes** (eclipsis, conjuncions: `precisio.inici` i `precisio.fi` d'hora o més fines): la franja és `[inici, fi]`, ampliada a les hores senceres que la toquen (05:30–06:30 → les hores de les 05:00 i les 06:00).
- **Precisió de dia** (pluges d'estels de setmanes, fases de la Lluna, superllunes): el màxim de tot `[inici, fi]` seria una hora qualsevol dels dies de previsió. Per això, si la **nit del màxim** (la nit de 12:00 a 12:00 que el conté; sense màxim, la del primer dia) és la que toca (`upcomingNight`) o una de posterior, la franja és aquella nit sencera. Si ja ha passat però l'esdeveniment **encara dura** (`fi` ≥ ara), la nit que toca, retallada a `[inici, fi]`: les Leònides (6–30/11) encara es poden mirar el 20/11.
- **Qualitat i proximitat (TG-141):** primer el nivell de qualitat de la millor
  hora (`ras`, `jus`, `tap`); dins del mateix nivell, la puntuació
  `índex màxim − min(10, distànciaKm / 30)`, de més alta a més baixa.
  La distància compensa fins a 10 punts d’índex, a raó d’un punt per cada 30 km.
  Exemple: índex 100 a 150 km puntua 95 i guanya un 95 a 20 km, que puntua 94,33.
  Aquesta puntuació només ordena: l’índex que rep l’app continua sent el real.
  Els empats es resolen per distància, índex exacte, mitjana i identificador.
  Els punts sense índex van al final per distància. La puntuació contínua
  elimina els salts de les antigues franges de cinc punts dins de cada nivell.
  Es mantenen les fronteres de qualitat a 40 i 70: un 70 a 290 km passa davant
  d’un 69 a 1 km perquè `ras` es prioritza sobre `jus`.
- **Abast:** sense `tempsMaxim`, es consideren tots els punts publicats: la resposta
  porta `tempsMaxim: null` i `radiKm: null`. Un `tempsMaxim` explícit continua
  limitant el radi. S’ordena **abans** d’aplicar `limit` (20 per defecte);
  `total` compta tots els candidats. Aquesta ordenació i l’absència de límit per
  defecte s’apliquen a les cerques amb esdeveniment. Explora i «A prop meu»
  mantenen el contracte anterior.
- **Errors:** esdeveniment inexistent o no publicable → 404 `event_not_found` (el mateix que `GET /esdeveniments/{id}`); ja acabat (`fi` < ara) → 400 `franja_passada`. Si cap punt del radi té índex a la finestra (més enllà de la previsió), 200 amb els punts per distància i **`avis: 'sense_previsio'`** (`AvisRecomanacions`, una unió de literals perquè l'app en faci un `switch` exhaustiu).
- Sense `esdevenimentId`, la resposta no canvia: no porta ni `esdeveniment` ni `avis`.

Errors: paràmetres invàlids → 400 `validation_error`; franja passada → 400 `franja_passada`; esdeveniment inexistent → 404 `event_not_found`; sense base de dades → 503. `Cache-Control` fins a la propera hora.

## `GET /visibilitat` (HU05, TG-130; HU52, TG-308)

L'índex de visibilitat d'**una ubicació qualsevol de Catalunya**, la que l'usuari toca al mapa, per a una hora (tipus `ConsultaVisibilitat` → `VisibilitatUbicacio` a `@talaia/shared`). Els punts del catàleg tenen l'índex precalculat pel worker; aquest es calcula **al moment**, amb el mateix codi (`@talaia/index`: Open-Meteo, Astronomy Engine i la fórmula v1). Per què així: [ADR-0031](../../docs/decisions/0031-visibilitat-ubicacio-al-moment.md).

```json
{
  "lat": 41.95, "lon": 1.52, "sqm": null,
  "index": { "hora": "2026-11-12T21:00:00.000Z", "valor": 68, "franja": "jus",
             "factors": { "nuvols": 0.9, "sol": 1, "foscor": 0.6, "lluna": 1 }, "foscorEstimada": true },
  "deDia": false
}
```

- **Paràmetres:** `lat` i `lon` (graus WGS84, obligatoris) i `hora` (opcional, per defecte ara): un instant ISO 8601 **amb zona** (`2026-11-12T21:00:00Z` o `…+01:00`), del qual compta l'hora UTC que el conté. Des de l'hora en curs fins a **72 hores** endavant.
- **Diverses hores** (`hores`, 1–48, HU52, TG-308): com `?hores=` de la fitxa d'un punt. La resposta afegeix `properesHores`, l'índex de les hores següents a `hora`, en ordre i amb els factors. Totes surten de la mateixa previsió de la cel·la (memòria cau i `X-Cache` iguals), de manera que **compta com una sola consulta** per al límit del client i el global. Les hores més enllà de la previsió o de les 72 h consultables no hi són. Sense `hores`, la resposta és la d'abans, sense `properesHores`. És el que fa servir el full del lloc consultat (TG-310).
- **Fenomen** (`objectiu`, TG-341, ADR-0041): un dels set objectius, com `?objectiu=` de la fitxa d'un punt. L'índex és el de `calculaIndexObjectiu` de `@talaia/index`, el mateix que el worker, amb l'horitzó pla (un lloc qualsevol no té perfil). Els factors són els de `FactorsIndex`: a la posta, la sortida i l'eclipsi, `sol` és la condició (0 a les hores en què no passa) i no hi ha `foscor` ni `lluna`. `deDia` continua sent el Sol del cel estrellat. La pluja d'estels i l'eclipsi llegeixen el calendari (`visibilitat/calendariRepository.ts`, la mateixa consulta que el worker): sense `DATABASE_URL` o si falla, 503 `database_unavailable`.
- **Dins de Catalunya:** el límit oficial de l'ICGC (la unió de les províncies, 1:50.000), simplificat a 200 m i generat per `data/scripts/build-contorn-catalunya.ts` (`visibilitat/contornCatalunya.ts`, no s'edita a mà), amb un marge d'**1,5 km**: un lloc és dins si és dins del contorn o a 1,5 km o menys de la ratlla. Inclou Llívia i deixa fora Andorra.
- **La cel·la:** la ubicació s'arrodoneix a **0,01°** (~1 km). Hi surten `lat` i `lon`, i és on es demana la previsió i es calculen les efemèrides.
- **La foscor:** l'SQM del punt publicat més proper, si n'hi ha un a **1 km** o menys (la cel·la del mapa de foscor). Només compta com a **mesurada** si el punt és a la mateixa cel·la de 0,01°; si és d'una de veïna, el valor es fa servir però `index.foscorEstimada` és `true`. Sense cap punt prou a prop, `sqm: null` i la foscor estimada (0,6). La consulta té un timeout d'**1 s**: si la base de dades falla o tarda, la foscor és estimada, no es desa i la petició següent ho torna a provar. Sense `DATABASE_URL`, sempre estimada: la ruta no depèn de la base de dades.
- **Memòria cau:** la previsió de cada cel·la (de l'hora en curs en endavant) i, a part, el seu SQM es guarden en memòria **fins al minut 5 de l'hora següent**, quan el worker també torna a demanar la previsió. Com a molt **500 cel·les**: en passar-se'n, surt la que fa més temps que no es fa servir. Les consultes simultànies de la mateixa cel·la comparteixen una sola crida, i els errors no es desen. La capçalera `X-Cache` diu d'on surt la previsió:
  - `MISS`: aquesta petició ha cridat Open-Meteo.
  - `HIT`: no l'ha cridat, perquè la previsió ja hi era o l'ha portada una petició simultània que esperava. Una segona consulta de la mateixa cel·la, de qualsevol hora, és un `HIT`.
  - `STALE`: Open-Meteo ha fallat (o s'ha arribat a un dels límits) i és la previsió caducada de la cel·la, si en fa menys de **6 hores**. Si no n'hi ha cap, l'error.
- **Quota d'Open-Meteo:** com a molt **20 consultes noves per client i hora** (UTC) i **250 en total**, perquè la quota diària és compartida amb el worker. Una consulta nova és una que crida Open-Meteo (`MISS`): les cel·les a la memòria cau no hi compten. Passat el límit del client, **429 `too_many_requests`** amb `Retry-After` (segons fins a l'hora següent); passat el total, 503 `meteo_unavailable`. El client és `req.ip`: amb `trust proxy` a un salt (`app.ts`), l'adreça que Nginx afegeix al final de `X-Forwarded-For`, que el client no pot falsejar. Timeout de 5 s per a Open-Meteo.
- **HTTP:** `Cache-Control: private, max-age=<segons fins a la propera hora>`, com `/recomanacions`: la URL porta la ubicació de qui consulta. Per la mateixa raó, el log no en mostra mai les coordenades.

Errors: `lat`, `lon` o `hora` mal formats → 400 `validation_error`; fora de Catalunya → 422 `fora_de_catalunya`; hora abans de l'actual o més enllà de 72 h → 422 `hora_sense_previsio`; massa consultes noves del client → 429 `too_many_requests`; Open-Meteo no respon o s'ha arribat al sostre, i no hi ha cap previsió caducada per servir → 503 `meteo_unavailable`. L'app (TG-131) mostra un missatge per a cada codi.

## `/perfil` (TG-84, HU36 · TG-165, HU38 · TG-167)

El perfil de l'usuari autenticat (tipus `Perfil` a `@talaia/shared`, taula `perfils`). Totes demanen el JWT de Supabase (`requireUser`, ADR-0023). Les que tornen el perfil responen amb `Cache-Control: no-store`, perquè són dades personals.

- `POST /perfil`: el crea en el primer accés (201) o torna el que ja hi ha (200). L'app la crida després de cada login, amb `{ nom }` opcional (Apple no posa el nom al token).
- `GET /perfil`: el perfil, o 404 `profile_not_found` si encara no s'ha fet el `POST`.
- `PATCH /perfil`: de moment només es pot editar el nom: `{ "nom": "Martina" }` (1–100 caràcters, sense els espais dels extrems). Un camp que no es pot editar és un 400, no s'ignora. Torna el perfil amb el canvi; `data_actualitzacio` la posa el trigger de la taula.
- `DELETE /perfil`: elimina el compte i totes les dades de l'usuari (RGPD) i respon **204** sense cos. Primer esborra del bucket `observacions` (TG-200) tots els objectes de la carpeta `<perfil_id>/` (llegits de `storage.objects`) i del bucket `fotos-punts` (TG-216) totes les fotos del perfil, també les aprovades (llegides de `fotos_punt`, perquè el camí no porta el perfil): si Storage falla, respon 503 `storage_unavailable` i el compte no s'esborra (el que ja s'hagi esborrat de Storage no hi torna, i un reintent continua). Després fa `delete from auth.users` amb la connexió de `DATABASE_URL` (l'usuari `postgres` hi té permís; la service role key només serveix per a Storage); si això falla, respon 500 i el compte es queda i la resta cau en cascada: sessions, refresh tokens i identitats d'Auth, i `perfils` amb tot el que en penja (favorits, miradors personals, alertes, dispositius push…). Els punts que hagi creat es queden al catàleg sense creador: el creador només s'exigeix en crear un punt de la comunitat (trigger `punts_observacio_exigeix_creador`), no després. La cascada la prova `supabase/tests/eliminar_compte.test.sql` (pgTAP), que **la CI no executa**: cal passar-lo a mà amb `npx supabase test db` i Supabase local quan es toqui l'esquema de `perfils` o de les taules que en pengen (els tests de Jest simulen `deleteAccount`). Si l'usuari ja no hi era, també 204. Un compte bloquejat rep 403 i no es pot esborrar. El JWT que ja té l'app és vàlid fins que caduca: l'app ha de tancar la sessió en rebre el 204 (TG-168); si mentrestant torna a cridar `POST /perfil`, rep 401 `unauthorized`, no un perfil nou. **Atenció:** no comprova si és l'últim `admin`; si s'esborra, ningú no podrà desbloquejar comptes fins que se'n faci un altre amb SQL (ADR-0029).

**Taules noves amb dades d'un usuari** (plans, observacions…): han de penjar de `perfils(id)` amb `on delete cascade`, perquè `DELETE /perfil` les esborri. Les fotos de Storage no cauen en cascada: `deleteAccount` (`services/profileService.ts`) esborra les de `observacions` i `fotos-punts` abans; un bucket nou amb fotos d'usuari també s'hi ha d'afegir.

Errors: JWT absent o invàlid → 401 `unauthorized`; compte bloquejat → 403 `account_blocked`; cos invàlid → 400 `validation_error`; sense `DATABASE_URL` o sense poder validar el JWT → 503.

## `/favorits` (HU25–HU27 · TG-169)

Els punts favorits de l'usuari autenticat (tipus `Favorit` i `FavoritNou` a `@talaia/shared`, taula `favorits`). Com `/perfil`, les tres rutes passen per `requireUser` (JWT de Supabase i compte no bloquejat) i responen amb `Cache-Control: no-store`.

- `POST /favorits` amb `{ "puntId": "<uuid>" }`: desa el punt. És idempotent: 201 amb el favorit si és nou i 200 amb el mateix favorit si ja hi era (no en canvia la data). Només es poden desar punts `PUBLICAT`. El cos és estricte: un camp de més (per exemple `perfilId`) és un 400.
- `GET /favorits`: els favorits, els més nous primer (`[]` si no en té cap). Cada un és el punt (`id`, `nom`, `municipi`, `lat`, `lon`) amb l'`index` de l'hora en curs, com a `/punts` (`null` si el worker encara no l'ha calculat), i `dataCreacio`, quan es va desar. L'`id` és el del punt: el que obre la fitxa (`/punts/{id}`) i el que es passa al `DELETE`. El `nom` segueix `Accept-Language` (ca, es, en; reserva ca) com a `/punts` (TG-164), també a la resposta del `POST`.
- `DELETE /favorits/{puntId}`: treu el punt dels favorits. També és idempotent: 204 encara que no hi fos.

```json
[
  { "id": "6f1c2b7e-…", "nom": "Mirador del Montsec", "municipi": "Àger", "lat": 42.0244, "lon": 0.7364,
    "index": { "valor": 82, "franja": "ras", "deDia": false }, "dataCreacio": "2026-11-16T19:02:11.000Z" }
]
```

- **Només els de l'usuari:** el perfil és el que `requireUser` ja ha llegit a partir del `sub` del JWT (`req.account.perfilId`), mai el de la petició, i les consultes hi filtren a l'SQL. Esborrar el compte n'esborra els favorits (`on delete cascade`).
- **Punts retirats:** un punt que deixa de ser `PUBLICAT` no surt a `GET /favorits`, però la fila es conserva: si es torna a publicar, hi torna. El `DELETE` també el treu. Si s'esborra el punt, se n'esborren els favorits.
- **Si un punt és favorit** (botó de la fitxa, TG-170): l'app ho mira a la llista de `GET /favorits`. La fitxa (`/punts/{id}`) és pública i es desa a la memòria cau, i per això no porta cap marca per usuari. Com que `POST` i `DELETE` són idempotents, l'app pot canviar el botó a l'instant i enviar la petició al darrere.
- No hi ha límit de favorits: com a molt, un per punt del catàleg (clau primària `(perfil_id, punt_id)`).

Errors: JWT absent o invàlid → 401 `unauthorized`; compte bloquejat → 403 `account_blocked`; cos o `puntId` invàlids → 400 `validation_error`; usuari sense perfil (no ha fet `POST /perfil`) → 404 `profile_not_found`; `POST` d'un punt que no existeix o no és publicat → 404 `punt_not_found`; sense `DATABASE_URL` o amb la base de dades caiguda → 503 `database_unavailable`.

## `/perfil/miradors` (HU51 · TG-309)

Els miradors personals de l'usuari autenticat (tipus `MiradorPersonal`, `MiradorPersonalNou` i `MiradorPersonalCanvis` a `@talaia/shared`, taula `miradors_personals`): una ubicació qualsevol de Catalunya que l'usuari desa amb un nom des del full de «Calcula l'índex aquí» (TG-311). És **privat**: només el veu qui l'ha creat, no passa per moderació i no surt a `/punts`, a la fitxa ni a `/recomanacions` (proposar-lo a la comunitat és `POST /punts`, HU28). Com `/favorits`, les quatre rutes passen per `requireUser` (JWT de Supabase i compte no bloquejat) i responen amb `Cache-Control: no-store`.

- `POST /perfil/miradors` amb `{ "nom": "Turó de casa", "lat": 41.6422, "lon": 2.0187 }`: desa el mirador i respon **201** amb el `MiradorPersonal`. `nom` va d'1 a 60 caràcters (`MAX_NOM_MIRADOR`) i se'n treuen els espais dels extrems. `lat` i `lon` són graus WGS84 (fora de rang, 400) i han de ser dins de Catalunya: el límit de l'ICGC amb 1,5 km de marge (`isInCatalonia`, el mateix de `/visibilitat`), si no 422 `fora_de_catalunya`. Com a molt **50 per usuari** (`MAX_MIRADORS_PERSONALS`, 409 `viewpoint_limit_reached`), cap amb el mateix nom sense mirar majúscules (409 `viewpoint_name_taken`) ni a 10 m o menys d'un altre seu (`MATEIX_LLOC_M`, 409 `viewpoint_already_exists`). El recompte, el control del lloc i la inserció es fan en una transacció que bloqueja el perfil, i el nom el protegeix l'índex únic `miradors_personals_perfil_nom_key` (`perfil_id, lower(nom)`), també contra un doble toc. El cos és estricte: un camp de més (per exemple `perfilId`) és un 400.
- `GET /perfil/miradors`: els miradors, els més nous primer (`[]` si no en té cap).
- `PATCH /perfil/miradors/{id}` amb `{ "nom": "Turó del darrere" }`: reanomena el mirador i respon 200 amb el `MiradorPersonal` (`dataActualitzacio` la posa el trigger de la taula). Només es pot canviar el nom: un mirador no es mou (s'esborra i se'n desa un altre), i `lat` o `lon` al cos són un 400. El nom d'un altre mirador seu és un 409 `viewpoint_name_taken`; canviar només les majúscules del propi, no.
- `DELETE /perfil/miradors/{id}`: l'esborra i respon 204 sense cos. Deixa de comptar per al límit, el nom i els 10 m. Si el mirador té observacions (TG-321), no es perden: es queda a la taula amb `data_esborrat`, amagat de totes aquestes rutes, i les observacions el continuen mostrant amb `mirador.esborrat: true`. Si no en té, s'esborra de debò. El mirador es bloqueja mentre s'esborra, i una observació que s'hi desa alhora l'espera.

```json
[
  { "id": "7d3f2c1a-…", "nom": "Turó de casa", "lat": 41.6422, "lon": 2.0187,
    "dataCreacio": "2026-12-06T19:01:00.000Z", "dataActualitzacio": "2026-12-06T19:01:00.000Z" }
]
```

- **Només els de l'usuari:** el perfil és el que `requireUser` ja ha llegit a partir del `sub` del JWT (`req.account.perfilId`), mai el de la petició, i les consultes hi filtren a l'SQL. Un mirador d'un altre usuari respon 404 `viewpoint_not_found` igual que un que no existeix (o que ja s'ha esborrat), també al `DELETE`: l'app pot prendre aquest 404 com a esborrat. Esborrar el compte n'esborra els miradors (`on delete cascade`).
- **Sense índex:** un mirador no és un punt del catàleg i el worker no en calcula l'índex. Per mostrar-lo (TG-311, TG-312), l'app el demana a `GET /visibilitat?lat=…&lon=…` amb les coordenades del mirador, quan cal i no per a tots alhora (aquella ruta té un límit de consultes noves per client).
- **El mapa i «Els meus miradors»:** els miradors personals surten de `GET /perfil/miradors` i els punts desats de `GET /favorits`; l'app els ajunta. Un mirador no té fitxa: «obrir-lo al mapa» és centrar el mapa a `lat`/`lon` i obrir-hi el full de «Calcula l'índex aquí».

Errors: JWT absent o invàlid → 401 `unauthorized`; compte bloquejat → 403 `account_blocked`; cos o `id` invàlids → 400 `validation_error`; usuari sense perfil (no ha fet `POST /perfil`) → 404 `profile_not_found`; mirador que no és seu → 404 `viewpoint_not_found`; límit, nom repetit o mateix lloc → 409 (`viewpoint_limit_reached`, `viewpoint_name_taken`, `viewpoint_already_exists`); fora de Catalunya → 422 `fora_de_catalunya`; sense `DATABASE_URL` o amb la base de dades caiguda → 503 `database_unavailable`.

## `/plans` (HU12 · TG-156, HU14 · TG-161)

Els plans d'observació de l'usuari autenticat (tipus `Pla`, `PlaNou`, `PlaCanvis`, `QuanPlans` i `CalendariPla` a `@talaia/shared`, taula `plans`). Totes les rutes passen per `requireUser` (JWT de Supabase i compte no bloquejat) i responen amb `Cache-Control: no-store`. El nom del punt segueix `Accept-Language` (ca, es, en; reserva ca), com a `/punts`.

- `POST /plans`: crea el pla i respon 201 amb el mateix `Pla` que el `GET`, punt inclòs, perquè l'app no l'hagi de tornar a demanar. Són obligatoris `puntId` (un punt `PUBLICAT`) i `dataHoraInici`; `esdevenimentId` (l'`id` de `GET /esdeveniments/{id}`, és a dir, el `codi`), `dataHoraFi` (posterior a l'inici), `calendariEventId` (≤ 255) i `notes` (≤ 1000) són opcionals. Les dates són ISO 8601 **amb zona** i es desen en UTC. No es comprova que la data sigui futura: ho fa l'app (TG-157). El cos és estricte: un camp de més (per exemple `perfilId`) és un 400. L'esdeveniment ha de ser un dels que `GET /esdeveniments/{id}` retorna (rellevant per a Catalunya i publicable; `esdevenimentsPublics`), perquè `/recomanacions?esdevenimentId=` no respongui 404 amb el mateix id. Com a molt 20 plans pendents per usuari (`MAX_PLANS_FUTURS`; els passats no hi compten) i un sol pla per punt i hora d'inici (índex únic `plans_perfil_punt_inici_key`): un doble toc a «Crea el pla» no en crea dos. El perfil es bloqueja (`for update`) mentre es crea, com a les alertes.
- `GET /plans`: tots els plans per data (`[]` si no en té cap): els que ha creat i aquells on s'ha unit amb el codi (TG-303), cadascun amb el `rol`, com `GET /plans/{id}` (un participant hi rep `calendariEventId: null`). Amb `?quan=futurs`, els que encara no s'han acabat, del més proper al més llunyà. Un pla s'acaba a `dataHoraFi` o, si no en té, al final de la nit que conté l'inici (les 12:00 locals de l'endemà de la nit, com `nightWindow(defaultNight(inici)).to`; `fiEfectiu` a `plansRepository.ts`): un pla «aquesta nit a les 21:00» continua sent futur mentre s'observa. Amb `?quan=passats`, la resta, del més recent al més antic.
- `GET /plans/{id}`: el pla, amb el `rol` de qui el demana (`PlaAmbRol`): `creador` o `participant` (TG-302). Un participant només el pot llegir i hi rep `calendariEventId: null`, perquè el vincle és del mòbil del creador. Per a qualsevol altre usuari respon 404 igual que si no existís, per no revelar-ne l'existència. `PATCH`, `PUT …/calendari` i `DELETE` continuen sent només del creador: un participant hi rep el mateix 404.
- `PATCH /plans/{id}` (HU14, TG-161): modifica el pla i respon 200 amb el mateix `Pla` que el `GET` (`dataActualitzacio` la posa el trigger). Cos estricte i parcial (`PlaCanvis`): `puntId`, `esdevenimentId`, `dataHoraInici`, `dataHoraFi` i `notes`, amb els límits del `POST`, i almenys un; `null` treu el fenomen, el final o les notes. `calendariEventId` no hi és: va pel `PUT …/calendari`. Tot es comprova sobre el **pla resultant**: final posterior a l'inici, punt publicat i sense duplicats. Un esdeveniment nou ha de ser públic (422 `event_not_found`); el que ja estava vinculat es pot conservar encara que s'hagi retirat. `Pla.esdeveniment` inclou el nom localitzat i `publicat` per identificar també una ocurrència retirada. Un pla acabat no es pot modificar, i un inici nou no pot ser al passat. El repositori bloqueja el pla i comprova les referències dins de la transacció.
- `PUT /plans/{id}/calendari` (TG-158): desa el vincle amb l’esdeveniment creat al calendari del mòbil. Cos estricte `{ "calendariEventId": "…" }`, text no buit de fins a 255 caràcters, retallat als extrems. Respon 204 i és idempotent; un pla inexistent o aliè és un 404 `plan_not_found`. L’UPDATE filtra pel perfil del JWT i l’id del pla, sense canviar-ne el punt, dates, fenomen ni notes. L’app desa primer el pla i només després crea l’esdeveniment i envia aquest vincle. No cal cap migració: la columna ja existeix.
- `DELETE /plans/{id}` (TG-162): esborra el pla i respon 204. Un pla inexistent o aliè és un 404 `plan_not_found`, igual que al `GET`; el `DELETE` filtra pel perfil del JWT. També es pot esborrar el d'un punt retirat. L'esdeveniment del calendari del mòbil no el toca: l'esborra l'app, perquè `calendariEventId` només val al mòbil que el va crear, i abans comprova que l'inici, el final i el municipi coincideixin amb els del pla.

```json
{
  "id": "60fd5b2e-…",
  "punt": { "id": "b0ccbb91-…", "nom": "Centre d'Observació de l'Univers", "municipi": "Àger", "publicat": true },
  "esdevenimentId": "leonides-2026",
  "dataHoraInici": "2026-11-17T21:00:00.000Z",
  "dataHoraFi": "2026-11-18T01:00:00.000Z",
  "calendariEventId": null,
  "notes": "Portar el trípode",
  "dataCreacio": "2026-11-16T18:07:31.752Z",
  "dataActualitzacio": "2026-11-16T18:07:31.752Z"
}
```

- **Només els de l'usuari:** el perfil és el que `requireUser` ja ha llegit a partir del `sub` del JWT (`req.account.perfilId`), mai el de la petició, i totes les consultes del repositori hi filtren a l'SQL (`where perfil_id = $1`). Esborrar el compte n'esborra els plans (`on delete cascade`, TG-167).
- **Punts retirats:** només es pot crear un pla amb un punt `PUBLICAT`, però si el punt es retira després, el pla continua sortint amb `punt.publicat: false`: el `GET` no filtra per l'estat del punt. Si el punt s'esborra de debò, s'esborren els seus plans (vegeu P23 a `docs/decisions/pendents.md`).
- `PATCH` (TG-161) i `DELETE` (TG-162) només els pot fer el creador: a un participant del xat (TG-302), que sí que pot fer el `GET`, li responen 404.

Errors: JWT absent o invàlid → 401 `unauthorized`; compte bloquejat → 403 `account_blocked`; cos, `quan` o `id` invàlids (també `dataHoraFi` ≤ `dataHoraInici`) → 400 `validation_error`; usuari sense perfil → 404 `profile_not_found`; pla que no és de l'usuari → 404 `plan_not_found`; `POST` amb un punt que no existeix o no és publicat → 422 `punt_not_found`, o amb un esdeveniment que no existeix o no és públic → 422 `event_not_found`; `POST` amb 20 plans pendents → 409 `plan_limit_reached`, o (també `PATCH`) amb un pla al mateix punt i hora → 409 `plan_already_exists`; `PATCH` d'un pla acabat → 409 `plan_finished`, d'un punt retirat (encara que no es canviï) → 422 `punt_not_found`, i amb un inici nou al passat → 400 `validation_error`; sense `DATABASE_URL` o amb la base de dades caiguda → 503 `database_unavailable`.

## `/trofeus` (TG-206)

`GET /api/v1/trofeus` requereix JWT i perfil, retorna totes les famílies privades amb `codi`, `nom`, `descripcio`, `icona`, `nivellAssolit`, `progres`, `objectiu`, `nivellSeguent` i la llista `nivells` amb els seus objectius i si s'han assolit. Els textos segueixen `Accept-Language` (ca, es, en; reserva ca); `Cache-Control: no-store`. Els noms i les icones són provisionals.

`nivellAssolit` és l'ordinal històric màxim (0 si no n'hi ha). `progres` és el recompte actual, i pot disminuir si s'esborren observacions; `objectiu` i `nivellSeguent` corresponen al primer nivell posterior al màxim històric. Si la família s'ha completat, `nivellSeguent` és `null` i `objectiu` és el llindar de l'últim nivell, fins i tot si el recompte actual baixa. Els nivells assolits no es tornen a concedir. Sense sessió, compte bloquejat, perfil o base de dades: 401, 403, 404 o 503 respectivament, com les altres rutes privades.

La família `mesos_any` compta els mesos diferents amb observacions, encara que siguin d'anys diferents. En canvi, la insígnia anual `any_sota_estrelles` exigeix una observació en cadascun dels dotze mesos d'un mateix any i té una edició per any completat.

**Cicle de vida i esborrat (TG-205):** els assoliments pengen del perfil, no del registre: es conserven en esborrar una observació (`DELETE /observacions/{id}`) i s'eliminen en esborrar el compte. La creació bloqueja primer el perfil i després les observacions del perfil abans de comptar-les; l'esborrat bloqueja el perfil **abans** del registre, de manera que una creació concurrent l'espera i compta el resultat confirmat. Les lectures del progrés no escriuen ni concedeixen trofeus.

La validació de vigència de l'esdeveniment és al `POST /observacions`: fa servir `observationMatchesEvent` i retorna 422 `event_outside_observation_window` si la data no encaixa. El selector pot consultar `GET /observacions/esdeveniments-disponibles`, que aplica la mateixa regla. TG-205 només elimina registres: no ha de tornar a validar l'esdeveniment ni impedir l'esborrat perquè ja no sigui vigent. El `PATCH /observacions/{id}` (TG-204) hi aplica la mateixa validació quan canvia la data o l'esdeveniment.

Retirar un punt o un esdeveniment no elimina les observacions ni altera els assoliments. Una eliminació física d'un punt elimina en cascada les seves observacions (i pot deixar fotos òrfenes, P23); eliminar físicament un esdeveniment deixa `esdeveniment_id` a `null`, i ja no compta per als criteris que depenen de l'esdeveniment. Canviar el fenomen o la categoria d'un esdeveniment també pot canviar el progrés calculat. En tots aquests casos els nivells històrics es conserven. La col·lecció de 22 codis és fixa i no té clau forana perquè els fenòmens es carreguen després de les migracions: cal preservar aquests codis i revisar expressament qualsevol retirada o canvi del catàleg.

## `/insignies` (TG-275)

`GET /api/v1/insignies` requereix JWT i perfil i retorna `total` (nombre de tipus al catàleg), `descobertes` (nombre de tipus descoberts) i `insignies`, amb les dades localitzades de les descobertes. Les pendents no revelen ni el codi ni les metadades. Les edicions anuals d'un mateix tipus s'agrupen a `edicions`, en ordre ascendent; `assolidaEl` és la data del primer assoliment. Els textos segueixen `Accept-Language` (ca, es, en; reserva ca) i la resposta inclou `Cache-Control: no-store`. Sense sessió, compte bloquejat, perfil o base de dades: 401, 403, 404 o 503, respectivament.

«Seguint el rastre» requereix el mateix fenomen en tres anys naturals diferents, no necessàriament consecutius. «Les dues cares de la Lluna» accepta tant una lluna plena com una superlluna plena, juntament amb una lluna nova. Per a «Les quatre estacions», cada nit compta segons l'estació astronòmica al migdia local que inicia la nit, encara que canviï abans que es faci fosc. En crear una observació s'avalua també l'historial anterior, incloses les observacions amb data anterior a la creació del perfil.

## Xat d'un pla (HU50 · TG-302, ADR-0044)

El creador comparteix un codi, qui el té s'hi uneix i tots s'escriuen missatges, amb consultes periòdiques i no temps real (ADR-0044). Taules `plans.codi_invitacio`, `plans_participants` i `plans_missatges` (RLS sense polítiques: només hi entra l'API) i tipus `CodiPla`, `UnioPla`, `ParticipantPla`, `MissatgePla`, `MissatgePlaNou`, `RolAlPla` i `PlaAmbRol` a `@talaia/shared`. Totes les rutes porten `requireUser` (403 `account_blocked`: un compte bloquejat no hi pot ni llegir ni escriure) i responen amb `Cache-Control: no-store`. El router (`routes/xatPla.ts`) es munta a `/plans` **abans** del de plans, perquè aquest posa `requireUser` a tot el router i les peticions del xat el passarien dues vegades.

**Accés** (`accesPla.ts` → `rolAlPla`, amb el perfil del JWT): el creador i els participants poden llegir el pla, els participants i els missatges, i escriure-hi. Per a qualsevol altre, el pla no existeix: 404 `plan_not_found`, el mateix cos que un id inventat, no un 403.

- `POST /plans/{id}/codi`: només el creador (un participant, 403 `plan_creator_only`). Respon 200 `{ "codi": "K7QM4XPA" }`. La primera vegada el genera amb `crypto.randomInt` (8 caràcters de `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, el format del `check` `plans_codi_invitacio_format`) i el desa amb `update … where codi_invitacio is null`: dues peticions alhora no se'l trepitgen. Si ja és d'un altre pla (23505 de `plans_codi_invitacio_key`), en prova un altre (com a molt 5). Després torna sempre el mateix.
- `POST /plans/unir-se` amb `{ "codi": "…" }` (estricte; s'hi treuen els espais dels extrems i es passa a majúscules; un format que no quadra és un 400). Respon `{ "plaId", "rol" }`: **201** si s'hi acaba d'unir, **200** si ja hi era o és el creador (que no s'hi afegeix mai com a participant). Un codi que no és de cap pla, 404 `invite_code_not_found`. Com a molt 20 participants a part del creador (`MAX_PARTICIPANTS`, 409 `participant_limit_reached`): la transacció bloqueja la fila del pla (`select … for update`) abans de comptar-los. Qui ja hi és rep 200 encara que el pla sigui ple.
- `GET /plans/{id}/participants`: el creador primer (`dataUnio` = quan va crear el pla) i després els participants per ordre d'arribada, amb `perfilId`, `nom`, `avatarUrl`, `rol` i `dataUnio`.
- `GET /plans/{id}/missatges`: en ordre `(dataCreacio, id)`, amb el nom de l'autor (`autor: { perfilId, nom }`), com a molt 200 (`MAX_MISSATGES`). Sense cursor, els 200 darrers. Amb `?des=<ISO amb zona>` (la `dataCreacio` de l'últim que té l'app), tots els del marge de **10 s** abans de `des` (`MARGE_CURSOR_MS`: `data_creacio` és l'hora d'inici de la transacció, i un missatge pot fer commit després d'un de posterior) i, com a molt 200, els posteriors: el límit no compta el marge, i la consulta següent sempre avança. L'app descarta els repetits per `id`. Amb `?abans=<id d'un missatge>` (l'historial), els 200 anteriors a aquell missatge, o `[]` si no és del pla. `des` i `abans` alhora → 400.
- `POST /plans/{id}/missatges` amb `{ "text": "…" }`: d'1 a 1.000 caràcters comptats com `char_length` (un emoji és un caràcter) i no només espais en blanc (espais, `\t`, `\n` i `\r`), la mateixa regla que el `check` `plans_missatges_text_valid`, comprovada abans d'arribar a la base de dades. Es desa tal com arriba. Respon 201 amb el `MissatgePla`. Si el pla s'esborra entre la comprovació i l'insert (23503), 404.

**Quotes** (`quota.ts`), per perfil i en memòria: 20 missatges per minut entre tots els plans (`MAX_MISSATGES_PER_MINUT`) i 10 intents d'unir-se per hora (`MAX_UNIONS_PER_HORA`), també els que no troben cap pla, perquè els codis no es puguin endevinar. Els codis mal formats (400) no hi compten. Passat el límit, 429 `too_many_requests` amb `Retry-After`. La finestra comença amb el primer intent. Com que és en memòria, val mentre l'API sigui un sol procés (ADR-0044), i un reinici la posa a zero.

Errors: JWT absent o invàlid → 401 `unauthorized`; compte bloquejat → 403 `account_blocked`; un participant que demana el codi → 403 `plan_creator_only`; `id`, cos, codi, `des` o `abans` invàlids, o `des` i `abans` alhora → 400 `validation_error`; usuari sense perfil → 404 `profile_not_found`; pla que no existeix o del qual no és creador ni participant → 404 `plan_not_found`; codi desconegut → 404 `invite_code_not_found`; pla ple → 409 `participant_limit_reached`; quota → 429 `too_many_requests`; sense `DATABASE_URL` o amb la base de dades caiguda → 503 `database_unavailable`.

## `/observacions` (HU21 · TG-200, ADR-0039)

En crear una observació, la resposta incorpora `trofeusNous`, una llista de `{ familiaCodi, nivell }` amb els nivells acabats d'atorgar (buida si no n'hi ha). El nivell és l'ordinal, no l'objectiu. El registre i els assoliments es desen a la mateixa transacció; les URL de pujada continuen signant-se abans.

També incorpora `insigniesNoves`, una llista de `{ codi, anyEdicio }` amb les insígnies acabades d'atorgar; `anyEdicio` és `null` si no és una edició anual. Les dades de les insígnies descobertes es poden consultar a `GET /api/v1/insignies`.

Els registres d'observació de l'usuari autenticat (tipus `RegistreObservacio`, `RegistreObservacioNou`, `RegistreObservacioCreat`, `ResumRegistreObservacio`, `FotoRegistre`, `FotoNova` i `PujadaFoto` a `@talaia/shared`; taules `registres_observacio` i `fotos_registre`). Totes les rutes passen per `requireUser` i responen amb `Cache-Control: no-store`. El nom del punt segueix `Accept-Language`, com a `/plans`.

**El lloc (TG-321):** un registre és d'un punt del catàleg (`punt`) o d'un mirador personal de l'usuari (`mirador`, `/perfil/miradors`): exactament un dels dos, l'altre és `null`. A la taula, `punt_id` o `mirador_id` (check `registres_observacio_un_lloc_check`), i la clau forana `(mirador_id, perfil_id)` garanteix que el mirador és del mateix perfil. `mirador` porta `{ id, nom, esborrat }`. Per als trofeus i les insígnies, un mirador és un lloc com un punt: compta per a «explorador», «habitual» i «gran nit».

- `POST /observacions`: cos estricte amb `puntId` (un punt `PUBLICAT`) o `miradorId` (un mirador seu que no ha esborrat; si no, 422 `viewpoint_not_found`), exactament un dels dos (si no, 400), `dataHora` (ISO 8601 amb zona, com a molt 1 h en el futur), `valoracio` (la de la nit, enter 1–5), i opcionals `valoracioLloc` (la del lloc, enter 1–5, només amb `puntId`; vegeu «Valoració del lloc»), `notes` (1–2000), `esdevenimentId` (un dels de `GET /esdeveniments/{id}`) i `fotos`: de 0 a 5 `{ "tipus": "image/jpeg" | "image/png" | "image/webp" | "image/heic" }`, els mateixos tipus que el bucket. Respon 201 amb el registre (`nit` calculada amb `defaultNight` de `@talaia/shared`) i una pujada per foto: `{ fotoId, ordre, path, token }`. L'app hi puja el fitxer amb `supabase.storage.from('observacions').uploadToSignedUrl(path, token, fitxer)`. El `path` és `<perfil>/<registre>/<foto>.<ext>`, amb l'extensió del tipus. Les pujades se signen **abans** de desar el registre: si Storage falla, 503 i no queda res desat. Dues observacions al mateix lloc i amb la mateixa `dataHora` són un doble toc (`registres_observacio_perfil_punt_hora_key` o `…_perfil_mirador_hora_key`, 409 `observation_already_exists`); al mateix lloc i la mateixa nit n'hi pot haver diverses (una posta i una sortida de sol) i 500 per perfil (`MAX_REGISTRES`, 409 `observation_limit_reached`; el perfil es bloqueja mentre es crea).
- **Valoració del lloc** (HU53, TG-328). `valoracio` és la de la nit i és privada. `valoracioLloc` valora el punt (accés, aparcament, foscor de l'entorn), es desa a `valoracio_lloc` i compta per a la mitjana pública de `GET /punts/{id}`, que no diu de qui és cap valoració. Amb `miradorId` és un 400: un mirador personal no té fitxa pública (a la taula, `registres_observacio_valoracio_lloc_punt_check`). Encara no es pot editar ni surt a les respostes de `/observacions`.
- `POST /observacions/{id}/fotos` (també el fa servir l'edició, TG-204): `{ "tipus": … }` → 201 amb la pujada, a la primera posició lliure (0–4). 404 `observation_not_found` si no existeix o no és de l'usuari, comprovat **abans** de signar la pujada (sense cridar Storage); després signa i desa, com el `POST`. 409 `photo_limit_reached` amb 5 fotos.
- `PATCH /observacions/{id}` (HU23, TG-204): cos estricte amb només els camps que canvien, almenys un, de `dataHora`, `valoracio`, `notes` i `esdevenimentId`. El lloc no es pot canviar: `puntId`, `miradorId` o qualsevol altre camp són un 400, i el cos buit també. `notes: null` i `esdevenimentId: null` els treuen. Bloqueja primer el perfil i després el registre (`for update`), el mateix ordre que el `POST` i la TG-205: dos `PATCH` alhora no es trepitgen amb la clau única. Si canvia el fenomen o la `dataHora`, el fenomen es torna a validar amb `observationMatchesEvent`, com al `POST` (422 `event_not_found` o `event_outside_observation_window`); si no, un fenomen que després s'ha despublicat no impedeix corregir la valoració. Una `dataHora` nova recalcula la `nit` i no pot coincidir amb una altra observació seva al mateix lloc (la mateixa clau única, `columnaLloc`; 409 `observation_already_exists`). Un punt retirat o un mirador esborrat no impedeixen modificar-la. 404 `observation_not_found` si no existeix o no és seva. Respon 200 amb el registre sencer i les URL signades, com el `GET /{id}`. Si s'hi posa un fenomen o es canvia la `dataHora`, **atorga** els trofeus i les insígnies que la correcció completa, com el `POST` (sense tornar-los: l'app no ho celebra), perquè la pantalla de trofeus, que compta en viu, no ensenyi un progrés complet sense el nivell. **No en treu cap.**
- `DELETE /observacions/{id}/fotos/{fotoId}` (TG-204): esborra la fila de la foto i, **abans del commit**, el fitxer de Storage, com la moderació de fotos (TG-220). Si Storage falla, 503 `storage_unavailable` i la foto es manté sencera (la transacció es desfà). Si el fitxer ja s'ha esborrat però després falla la base de dades (el commit), 503 i la fila es manté sense fitxer: la foto surt amb `url: null` i un nou `DELETE` l'acaba d'esborrar, perquè esborrar un camí que ja no hi és no és cap error. La posició (`ordre`) queda lliure per al `POST …/fotos`. 404 `observation_not_found` o `photo_not_found`. Respon 204.
- `POST /observacions/{id}/fotos/{fotoId}/pujada` (TG-205): l'app el crida després de pujar el fitxer amb el `token`. Si la foto és d'una observació seva, 204 sense tocar Storage. Si l'observació o la foto ja no hi són (s'han esborrat mentre es pujava amb un token encara vàlid), esborra el fitxer perquè no quedi orfe i respon 404 `observation_not_found` o `photo_not_found`. Sense la fila no se sap l'extensió: esborra els quatre camins possibles (`<perfil>/<registre>/<foto>.{jpg,png,webp,heic}`), sempre amb el perfil del JWT; si Storage falla, el 404 es manté i l'error va al log. A l'app, si aquesta crida falla, la pujada no falla, perquè el fitxer ja hi és: ho escriu al log i continua, i només un 404 `observation_not_found` invalida `['observacions']`. Una pujada que acaba sense aquesta crida (l'app es tanca o la crida falla) pot deixar el fitxer al bucket.
- `DELETE /observacions/{id}` (HU24, TG-205): esborra l'observació i les seves fotos i respon 204. Bloqueja primer el perfil i després el registre (`for update`), el mateix ordre que el `POST` i el `PATCH`. Dins de la transacció només hi ha la base de dades: esborra la fila (les de `fotos_registre` cauen en cascada) i fa el commit; si falla, 503 `service_unavailable` i no s'esborra res, ni a Storage (l'error original va al log). Després, fora de la transacció i sense els bloquejos, esborra del bucket els fitxers de totes les fotos (també les pendents de pujar: un camí sense fitxer no és cap error) amb un temps límit de 5 s (`STORAGE_REMOVE_TIMEOUT_MS`). Si Storage falla o no respon a temps, respon 204 igualment, perquè l'observació ja no hi és, i escriu al log (`[observacions] fitxers orfes de l'observació esborrada …`) els camins que cal esborrar a mà. Així un Storage penjat no reté el bloqueig del perfil (que aturaria els `POST` i `PATCH` de l'usuari) ni una connexió del pool. És l'ordre contrari de `DELETE {id}/fotos/{fotoId}`, que esborra el fitxer abans del commit. 404 `observation_not_found` si no existeix o no és seva. **Els trofeus i les insígnies ja guanyats es conserven** (el `progres` de `GET /trofeus` sí que pot baixar). El fenomen no es torna a validar.
- `GET /observacions`: les de l'usuari per `dataHora` descendent, sense les fotos però amb la `miniatura` (URL signada d'1 h de la primera foto pujada, o `null`) i `nombreFotos` (les pujades). Si Storage falla, respon igualment 200 amb `miniatura: null` i ho escriu al log.
- `GET /observacions/esdeveniments-disponibles?dataHora=2026-10-10T21%3A00%3A00Z`: esdeveniments públics elegibles per a l'instant indicat (ISO 8601 amb zona), amb el mateix format que `GET /esdeveniments` i el punt general d'Àger. Aplica exactament la finestra del `POST`; una llista buida vol dir que no hi ha candidats. Requereix sessió i perfil. Resposta `Cache-Control: no-store`; sense punt de referència del calendari, 503 `reference_point_unavailable`.
- `GET /observacions/{id}`: el registre amb totes les fotos; `url` és una URL signada d'1 h, o `null` si el fitxer encara no s'ha pujat o si Storage falla (200 igualment, i l'error al log). Si és d'un altre usuari, 404 com si no existís.
- **Fotos que no arriben mai.** La fila de `fotos_registre` es crea quan es signa la pujada, i el token dura 2 h. El `GET /{id}` i el `POST /{id}/fotos` esborren les files sense objecte a `storage.objects` de més de 2 h, perquè no ocupin una de les 5 posicions (`purgaPendents`).
- **Privadesa.** El bucket és privat i sense polítiques a `storage.objects`: amb la clau anònima o amb el JWT d'un usuari no s'hi pot llegir ni escriure res. Només s'hi entra amb les URL que signa l'API (`StorageGateway`, amb la `service_role`). Esborrar el compte n'esborra els fitxers (vegeu `/perfil`). Si un punt s'esborra de debò, els seus registres cauen però les fotos queden al bucket (P23 a `docs/decisions/pendents.md`).

Les regles de la base de dades (valoració 1–5, una sisena foto, mateix punt i hora, bucket privat, cascada en esborrar el compte) les prova `supabase/tests/registres_observacio.test.sql` amb pgTAP, i les dels miradors (exactament un lloc, el mirador del mateix perfil, la baixa lògica i esborrar el compte) `supabase/tests/registres_observacio_miradors.test.sql`, i la de la valoració del lloc `supabase/tests/registres_observacio_valoracio_lloc.test.sql`: `npx supabase test db`, a mà, perquè la CI no l'executa.

Errors: 401 `unauthorized`; 403 `account_blocked`; 400 `validation_error`; 404 `profile_not_found` o `observation_not_found`; 409 `observation_already_exists`, `observation_limit_reached` o `photo_limit_reached`; 422 `punt_not_found`, `event_not_found` o `event_outside_observation_window`; 503 `database_unavailable` (sense `DATABASE_URL`) o `storage_unavailable` (Storage no respon o no hi ha `SUPABASE_SERVICE_ROLE_KEY`; només `POST /observacions`, `POST /observacions/{id}/fotos`, `DELETE /observacions/{id}/fotos/{fotoId}` i `DELETE /perfil`; el `DELETE /observacions/{id}` no, perquè esborra els fitxers després del commit) o `service_unavailable` (la base de dades falla en esborrar una observació). Un error inesperat de la base de dades és un 500 `internal_error`.

Si una observació s'associa a un esdeveniment, la seva data ha d'estar entre el migdia local del dia anterior al primer dia i el migdia local del dia posterior a l'últim (inici inclòs, fi exclosa; `Europe/Madrid`). Per als límits amb precisió de dia de pluges importades de l'IMO s'interpreta el dia UTC de la font; els altres límits s'interpreten en hora de Catalunya. Els instants es comparen en UTC. La finestra és una tolerància per al registre, no una garantia de visibilitat. Els registres anteriors no es modifiquen.

## `/punts/{id}/fotos` (HU30 · TG-216, HU31 · TG-218, ADR-0039)

Les fotos que els usuaris pugen a un punt perquè altres vegin què s'hi pot fotografiar (tipus `PujadaFotoPunt`, `EstatFotoPunt`, `FotoPuntNova` i `FotoPunt` a `@talaia/shared`; taula `fotos_punt`). Fan servir el mateix mecanisme que les fotos de `/observacions`, amb un bucket **privat** propi, `fotos-punts`: també és privat perquè una foto pendent no la pugui veure ningú amb l'enllaç. La galeria de la fitxa en dona URL signades de les aprovades.

- `GET /punts/{id}/fotos` (TG-218): **pública**, sense JWT. Respon 200 amb `[{ id, url, dataCreacio }]`: les fotos `APROVADA` del punt amb el fitxer a `storage.objects`, de la més nova a la més antiga i com a molt `MAX_FOTOS_GALERIA` (50), perquè cada petició signa totes les URL. Les `PENDENT` i les `REBUTJADA` no surten mai, ni qui ha pujat cap foto. `url` és una URL signada d'1 h (una sola crida a `createSignedUrls`); una foto que Storage no troba no surt. Respon amb `Cache-Control: public, max-age=300`: una còpia desada sempre porta URL vàlides 55 minuts més, i una foto aprovada triga com a molt 5 minuts a sortir. 404 `punt_not_found` si el punt no existeix o no és `PUBLICAT` (també si està retirat i tenia fotos aprovades). A diferència de `/observacions`, si Storage falla respon 503 `storage_unavailable` en lloc de fotos sense URL: la galeria no tindria res a ensenyar, i una llista buida es quedaria a la memòria cau.

- `POST /punts/{id}/fotos`: `requireUser` i cos estricte `{ "tipus": "image/jpeg" | "image/png" | "image/webp" }` (`TIPUS_FOTO_PUNT`: sense HEIC, que la web de moderació no pot mostrar a Chrome ni Firefox; l'app hi puja JPEG) → 201 amb `Cache-Control: no-store` i `{ fotoId, ordre, path, token, estat: "PENDENT" }`. L'app hi puja el fitxer (com a molt 5 MB, el límit del bucket) amb `supabase.storage.from('fotos-punts').uploadToSignedUrl(path, token, fitxer)`. El `path` és `<punt>/<foto>.<ext>`, **sense el perfil**: sortirà a les URL de la galeria i no ha de permetre lligar les fotos d'una mateixa persona. La pujada se signa **abans** de desar la fila: si Storage falla, 503 i no s'ocupa cap posició.
- **Límits:** cada usuari té com a molt 5 fotos a cada punt (`MAX_FOTOS_PUNT`; `ordre` 0–4, únic per `(perfil_id, punt_id, ordre)`, 409 `photo_limit_reached`) i 20 de pendents de moderació entre tots els punts (`MAX_FOTOS_PENDENTS`, 409 `pending_photo_limit_reached`; no hi compten les que ja no es poden pujar). El perfil es bloqueja mentre es desa. Les que no s'han pujat al cap de 2 h s'esborren en demanar-ne una altra al mateix punt i alliberen la posició. Les `REBUTJADA` també ocupen posició: amb 5 de rebutjades, l'usuari rep `photo_limit_reached` per sempre en aquell punt, i la moderació de fotos (TG-220) ha de decidir si rebutjar n'esborra la fila (i el fitxer) per alliberar-la.
- **Moderació:** totes entren `PENDENT`; `APROVADA` i `REBUTJADA` les posa la moderació (TG-220), i la galeria (`GET`) només ensenya les aprovades. Una fila `PENDENT` es crea en signar la pujada, abans que hi hagi el fitxer, i només es purga quan el mateix usuari en demana una altra al mateix punt: la cua i l'aprovació (TG-220) han de mirar que el fitxer sigui a `storage.objects` (bucket `fotos-punts`), com fa la purga, perquè la galeria no ensenyi fotos buides (el `GET` ja se salta les aprovades sense fitxer).
- **Punt retirat:** el `POST` respon 404 `punt_not_found`, i les fotos que ja tenia es queden (la galeria només mira punts publicats). Si un punt s'esborra de debò, les files cauen però els fitxers queden al bucket (P23 a `docs/decisions/pendents.md`).
- **Eliminar el compte:** n'esborra totes les fotos, també les aprovades. Com que el camí no porta el perfil, els fitxers es busquen a `fotos_punt` (vegeu `/perfil`).

Les regles de la base de dades (5 fotos, estats, bucket privat, cascada en esborrar el compte) les prova `supabase/tests/fotos_punt.test.sql` amb pgTAP: `npx supabase test db`, a mà, perquè la CI no l'executa.

Errors: 401 `unauthorized`; 403 `account_blocked`; 400 `validation_error`; 404 `punt_not_found` o `profile_not_found`; 409 `photo_limit_reached` o `pending_photo_limit_reached`; 503 `database_unavailable` o `storage_unavailable`.

## Rol d'administrador i comptes bloquejats (TG-177, HU41)

`perfils.rol` (`usuari` o `admin`) i `perfils.bloquejat` (ADR-0029). `routes/index.ts` crea un sol `requireUser` (`requireAuth` amb `accountStatus`): valida el JWT i llegeix el perfil, i si el compte està bloquejat respon **403 `account_blocked`**. Totes les rutes d'usuari l'han de fer servir; les rutes públiques (`/health`, `/punts`, `/punts/{id}`, `/punts/comparacio`, `/punts/{id}/index`, `/recomanacions`, `/visibilitat`, `/esdeveniments`) no hi miren. `GET /punts/{id}/rutes` també fa servir `requireUser` per protegir la quota compartida de Mobilicat. `requireAdmin`, posat al darrere, només deixa passar els administradors: si no, 403 `forbidden`.

Per fer administrador algú, al SQL Editor de Supabase:

```sql
update public.perfils set rol = 'admin' where email = '<correu>';
```

Rutes de `/admin` (tipus `UsuariAdmin` i `UsuariAdminCanvis` a `@talaia/shared`, `Cache-Control: no-store`):

- `GET /admin/me`: respon 204 sense cos si la sessió correspon a un administrador no bloquejat; la web el fa servir per comprovar l'accés sense descarregar la llista d'usuaris.
- `GET /admin/usuaris`: tots els perfils, els més nous primer, amb `rol`, `bloquejat` i `dataBloqueig`.
- `PATCH /admin/usuaris/{id}` amb `{ "bloquejat": true | false }`: bloqueja o desbloqueja el compte. L'`id` és el del perfil (`perfils.id`). Torna el compte amb el canvi. Tornar a bloquejar un compte bloquejat no en canvia la data.

Errors: 401 `unauthorized`; 403 `forbidden` (no és admin) o `account_blocked`; 400 `validation_error` (l'`id` no és un UUID o el cos no és vàlid) o `cannot_block_self` (un administrador no es pot bloquejar a si mateix); 404 `usuari_not_found`; 503 sense base de dades.

## Punts des de l'administració (TG-174, HU39)

Rutes de `/admin/punts` per a la web d'administració (TG-175). Van darrere de `requireUser` i `requireAdmin` com la resta de `/admin`, i responen amb `Cache-Control: no-store`. Tipus `PuntAdmin`, `PuntAdminNou` i `PuntAdminCanvis` a `@talaia/shared`.

- `GET /admin/punts`: **tots** els punts per `slug`, també els retirats i els proposats, amb `estat` i `origen`. Són les metadades de la fitxa (`PuntFitxa` sense `index`) més `slug`, `estat`, `origen`, `dataCreacio` i `dataActualitzacio`.
- `GET /admin/punts/{id}`: un punt en qualsevol estat (el formulari d'edició).
- `POST /admin/punts`: crea un punt `OFICIAL` (sense creador). Obligatoris: `slug`, `nom`, `municipi`, `descripcio`, `lat` i `lon`; opcionals: `altitud`, `horitzoObert`, `accessibilitat`, `sqm` i `estat` (`PUBLICAT` per defecte, o `DESACTIVAT`). Respon 201 amb el punt i `Location`. Un `slug` que ja existeix → 409 `slug_already_exists`.
- `PATCH /admin/punts/{id}`: canvia només els camps que s'envien (com a mínim un). L'`slug` no es pot canviar: és la clau del seed i de `/esdeveniments`. `lat` i `lon` van junts.

**Retirar un punt** és `PATCH /admin/punts/{id}` amb `{ "estat": "DESACTIVAT" }`, i `{ "estat": "PUBLICAT" }` el torna a publicar. No hi ha `DELETE`: un punt no s'esborra mai, perquè `index_visibilitat` hi apunta (amb `on delete cascade`) i els favorits i els plans també ho faran. Un punt retirat:

- deixa de sortir a `GET /punts` a la petició següent: el servei descarta el document del mapa (`MapDocumentCache.invalidate()`) en lloc d'esperar els 5 minuts. L'`ETag` canvia, i l'app que tenia el document el torna a baixar com a molt a la propera hora (`Cache-Control`, ADR-0012). Amb més d'una instància de l'API, les altres el regenerarien en 5 minuts com a molt;
- respon 404 `punt_not_found` a `/punts/{id}` i `/punts/{id}/index`, i no surt a `/recomanacions`: aquestes consultes ja filtren `estat = 'PUBLICAT'` a la base de dades i no en guarden cap còpia;
- el worker ja no en calcula l'índex: `listPublicats` només llegeix els `PUBLICAT`. Les files que ja tenia a `index_visibilitat` s'hi queden fins que el worker esborra les hores velles; si es torna a publicar, se'n recalcula l'índex a la propera execució.

**Estats.** Aquestes rutes només passen un punt de `PUBLICAT` a `DESACTIVAT` i al revés. Un punt `PENDENT` o `REBUTJAT` (proposat per la comunitat, HU28) només canvia d'estat a la moderació (HU40, TG-220): un `PATCH` amb `estat` respon 409 `moderation_required`, i així no es pot publicar cap proposta sense moderar-la. Les seves dades sí que es poden corregir. Les regles es comproven dins de la mateixa transacció que el canvi, amb la fila bloquejada (`select … for update`).

El punt de referència de `/esdeveniments` (`centre-observacio-univers`, ADR-0026) no es pot retirar: sense ell publicat, el calendari d'Aprop respondria 503. Es pot editar i moure, però `{ "estat": "DESACTIVAT" }` respon 409 `reference_point_required`.

**Validació** (la mateixa que el catàleg, `data/scripts/punts.ts`, i els `check` de la taula): `slug` en `kebab-case` (minúscules sense accents, xifres i guions); `lat` 40,5–42,9 i `lon` 0,15–3,35 (la caixa de Catalunya amb marge, que també atura `lat` i `lon` intercanviades) i, a més, dins del contorn de Catalunya amb 1,5 km de marge (`isInCatalonia`, el mateix de `/visibilitat`, ADR-0031); `altitud` enter de 0 a 3.200 m; `horitzoObert` una llista no buida de direccions (`N`, `NE`… `NW`) sense repeticions, o `null`; `sqm` de 10 a 23 (es desa amb 2 decimals); textos sense els espais dels extrems, no buits i amb un màxim (`nom` i `municipi` 100, `descripcio` 1.000, `accessibilitat` 300). Per buidar un camp opcional, `null`. Un camp desconegut (`origen`, `horitzo`, `slug` al `PATCH`…) és un 400. `estat` només admet `PUBLICAT` i `DESACTIVAT`. La caixa sola deixaria passar Andorra, la Catalunya Nord, la Franja i mar endins: el contorn ho atura amb un 400.

**Foscor, horitzó, estació i índex d'un punt nou.** Sense `sqm`, el punt té la foscor estimada (`foscorEstimada`, ADR-0020) fins que algú la hi posi, i `horitzo` (el perfil de l'ICGC, ADR-0022) queda `null`. L'estació XEMA (`estacio_xema`) és la més propera al moment, amb la mateixa subconsulta que fa servir el worker cada mes (`estacioXemaMesPropera` de `@talaia/db`); si encara no hi ha cap estació carregada, `null`. L'índex és `null` (marcador gris) fins a la propera execució horària del worker.

**Moure un punt.** Si un `PATCH` mou el punt més de 10 m (`MATEIX_LLOC_M`), el que era del lloc d'abans no es conserva, tot en la mateixa transacció: s'esborra l'índex que el worker n'havia calculat (`index_visibilitat`), de manera que el mapa i la fitxa el mostren sense índex (gris) i no amb el d'un altre lloc fins a la propera hora del worker; `horitzo` torna a `null`; l'estació XEMA passa a ser la més propera al lloc nou, i `sqm` torna a `null` llevat que el `PATCH` en porti un de **diferent** del que hi havia. Així, si la web envia el punt sencer en moure'l, l'`sqm` antic que hi viatja no es conserva com si fos del lloc nou. Per desar el mateix `sqm` al lloc nou (la mateixa cel·la d'1 km), cal un segon `PATCH` sense moure'l. A menys de 10 m és el mateix lloc (l'arrodoniment del formulari): només canvien les coordenades. El document del mapa es descarta com a qualsevol canvi.

**Punts del seed.** Els 32 punts del catàleg inicial surten de `data/punts_observacio.geojson` (ADR-0017). El seed insereix només els slugs que encara no existeixen (`on conflict (slug) do nothing`): si el slug ja hi és, no modifica cap camp, tant si la fila és oficial com comunitària. Per això, tornar a executar `db push --include-seed` no sobreescriu canvis fets des de l'administració, i corregir el GeoJSON no actualitza files d'una base existent. `supabase db reset` esborra la base i torna a carregar els valors del GeoJSON; abans de fer-lo, cal preservar els punts creats o editats des de l'administració i les dades relacionades que s'hagin de conservar. Si es volen incloure punts oficials nous o metadades editades al catàleg inicial després del reset, actualitza el GeoJSON i regenera el seed. No s'ha d'utilitzar `db reset` com a actualització ordinària.

Errors: 401 `unauthorized`; 403 `forbidden` o `account_blocked`; 400 `validation_error`; 404 `punt_not_found`; 409 `slug_already_exists` (`POST`), o `moderation_required` o `reference_point_required` (`PATCH`); 503 `database_unavailable`.

## Moderació (TG-220, HU40)

Rutes de `/admin/moderacio` per a la cua de moderació de la web d'administració (TG-221). Van darrere de `requireUser` i `requireAdmin` com la resta de `/admin` i responen amb `Cache-Control: no-store`. Codi a `src/moderacio/`. Tipus `PuntPendent`, `DecisioModeracioPunt`, `FotoPendent`, `DecisioModeracioFoto` i `FotoModerada` a `@talaia/shared`.

### Punts proposats

- `GET /admin/moderacio/punts`: la cua, és a dir, els punts `COMUNITAT` en estat `PENDENT` (proposats amb `POST /punts`, HU28), del més antic al més nou. Cada element és un `PuntAdmin` amb `creador: { id, nom } | null`; `null` si aquella persona ha eliminat el compte (TG-167).
- `PATCH /admin/moderacio/punts/{id}` amb `{ "estat": "PUBLICAT" | "REBUTJAT" }`: aprova o rebutja la proposta i respon 200 amb el `PuntAdmin`.

**Atomicitat.** El canvi és un sol `update … where id = $1 and estat = 'PENDENT' and origen = 'COMUNITAT' returning …`, sense llegir abans. Si no canvia cap fila, un `select` decideix entre 404 i 409: dos moderadors que decideixen alhora no poden guanyar tots dos, i el segon rep 409 `already_moderated`.

- **Aprovar** (`PUBLICAT`) descarta el document del mapa (`invalidateMapDocument()`, com l'administració de punts): el punt surt a `/punts` a la petició següent, amb l'índex a `null` (gris) fins que el worker el calcula a la propera hora i amb la foscor estimada (`sqm` és `null`). També passa a sortir a la fitxa i a `/recomanacions`.
- **Rebutjar** (`REBUTJAT`) no descarta res, perquè el punt no ha sortit mai a l'app, i no l'esborra. L'índex únic `punts_propostes_pendents_nom_key` només mira els `PENDENT`: el nom torna a quedar lliure i l'usuari pot tornar a proposar un punt amb el mateix nom.

L'estat d'un punt `PENDENT` o `REBUTJAT` no es canvia amb `PATCH /admin/punts/{id}` (409 `moderation_required`): només amb aquesta ruta, i un punt `REBUTJAT` no es pot tornar a moderar. El motiu del rebuig i l'avís a l'usuari no formen part de l'HU40.

Errors: 401 `unauthorized`; 403 `forbidden` o `account_blocked`; 400 `validation_error` (l'`id` no és un UUID, o l'`estat` no és `PUBLICAT` ni `REBUTJAT`, o hi ha camps de més); 404 `punt_not_found`; 409 `already_moderated` (el punt ja s'ha moderat o és `OFICIAL`); 503 `database_unavailable`.

### Fotos dels punts

Les fotos que els usuaris pugen a un punt (`POST /punts/{id}/fotos`, TG-216) queden `PENDENT` a `fotos_punt`, i la galeria (`GET /punts/{id}/fotos`, TG-218) només ensenya les `APROVADA`.

- `GET /admin/moderacio/fotos`: la cua, és a dir, les fotos `PENDENT` **que ja s'han pujat** (el fitxer és al bucket: la mateixa condició `pujada` de `fotosPuntRepository`), de la més antiga a la més nova (índex `fotos_punt_estat_idx`). Cada element és un `FotoPendent`: `{ id, puntId, puntNom, url, creador: { id, nom }, dataCreacio }`. `url` és una URL signada d'1 h del bucket privat `fotos-punts` (ADR-0039), totes en una sola crida; si Storage no les pot signar, la cua surt igual amb `url: null`.
- `PATCH /admin/moderacio/fotos/{id}` amb `{ "estat": "APROVADA" | "REBUTJADA" }`:
  - **`APROVADA`**: un sol `update fotos_punt set estat = 'APROVADA' where id = $1 and estat = 'PENDENT' returning …`. Respon 200 amb `{ id, puntId, estat, dataCreacio }` (`FotoModerada`). La galeria la llegeix de la base de dades a cada petició, així que surt a la petició següent; una app que ja tenia la galeria la pot tenir fins a 5 minuts més (`Cache-Control: public, max-age=300`).
  - **`REBUTJADA`**: dins d'una transacció, `delete from fotos_punt where id = $1 and estat = 'PENDENT' and <pujada> returning path` i, abans del `commit`, `remove([path])` a Storage. Respon **204**. S'esborra en lloc de marcar-la `REBUTJADA` perquè no ocupi per sempre una de les 5 posicions (`ordre`) de l'usuari al punt i perquè no es guardi un fitxer que no es farà servir; l'estat `REBUTJADA` de la taula es queda, però l'API no l'escriu. Primer s'esborra el fitxer i després la fila (el `commit`), el mateix ordre que `DELETE /perfil`. Si Storage falla abans d'esborrar-lo, no es toca res: 503 `storage_unavailable`, rollback, i la foto continua a la cua. Si el fitxer s'ha esborrat però falla la base de dades (o es perd la resposta de Storage), la fila queda `PENDENT` sense fitxer: no surt a la cua ni a la galeria (`pujada`), no compta per al límit de pendents, i `addFoto` l'esborra la propera vegada que aquell usuari pugi una foto al punt (passat el termini de 2 h de la pujada).
  - **Després d'un rebuig, la foto ja no existeix**: un segon `PATCH` respon 404 `photo_not_found`, i no 409. Passa si dos moderadors decideixen alhora i el primer la rebutja, o si es torna a enviar un rebuig després d'un timeout. Un client (la cua de l'admin, TG-221) l'ha de tractar com si el rebuig s'hagués fet bé.
  - **Només es modera una foto que ja s'ha pujat.** L'`update` i el `delete` porten la mateixa condició `pujada` que la cua. Si no, es podria aprovar una foto reservada sense fitxer, i qui l'havia reservada hi podria pujar el que volgués amb el token (2 h) i sortiria a la galeria sense revisar. Una reservada que no s'ha pujat no es modera: passat el termini de 2 h no compta per al límit, i `addFoto` la neteja la propera vegada que aquell usuari pugi una foto al punt.
  - Si no es modera cap fila, un `select` decideix: la fila no existeix → 404 `photo_not_found` (una foto rebutjada ja no existeix); encara és `PENDENT` (no té el fitxer) → 409 `photo_not_uploaded`; ja no és `PENDENT` → 409 `already_moderated`.

Errors de les fotos: 401 `unauthorized`; 403 `forbidden` o `account_blocked`; 400 `validation_error` (l'`id` no és un UUID, o l'`estat` no és `APROVADA` ni `REBUTJADA`, o hi ha camps de més); 404 `photo_not_found`; 409 `photo_not_uploaded` o `already_moderated`; 503 `storage_unavailable` (rebutjar) o `database_unavailable`. Moderar una foto no toca el document del mapa.

## `/perfil/dispositius` (HU17, TG-152, ADR-0028)

Els Expo push tokens dels dispositius de l'usuari (taula `dispositius_push`, tipus `DispositiuPush` a `@talaia/shared`), que el worker fa servir per enviar les alertes. Un perfil pot tenir diversos dispositius; un token només és d'un perfil. Les dues rutes fan servir `requireUser` (ADR-0029): un compte bloquejat rep 403 `account_blocked` i no pot registrar ni treure tokens.

- `PUT /perfil/dispositius` amb `{ "token": "ExponentPushToken[…]", "plataforma": "android" }`: upsert idempotent per `token` → 204. Si el token era d'un altre perfil (una altra persona ha entrat al mateix mòbil), passa al de l'usuari del JWT. Es valida el format del token (`ExponentPushToken[…]` o `ExpoPushToken[…]`) i la plataforma (`ios`, `android`); un camp de més és un 400. 404 `profile_not_found` si encara no s'ha fet el `POST /perfil`.
- `DELETE /perfil/dispositius/{token}` (amb `encodeURIComponent`): l'app la crida en tancar la sessió. Només treu el token si és de l'usuari del JWT i respon 204 també si no hi era.

Prova a mà amb l'API local i un JWT (per exemple, el de l'app):

```bash
curl -i -X PUT localhost:3000/api/v1/perfil/dispositius -H "Authorization: Bearer $JWT" -H 'Content-Type: application/json' -d '{"token":"ExponentPushToken[prova]","plataforma":"android"}'
curl -i -X DELETE "localhost:3000/api/v1/perfil/dispositius/ExponentPushToken%5Bprova%5D" -H "Authorization: Bearer $JWT"
```

## `/alertes` (HU16 · TG-145, HU18/HU19 · TG-147, HU20 · TG-150)

Les alertes de l'usuari autenticat (tipus `Alerta` i `AlertaNova` a `@talaia/shared`, taula `alertes`). Com `/perfil`, passen pel `requireUser` de `routes/index.ts` (JWT de Supabase i compte no bloquejat) i responen amb `Cache-Control: no-store`.

- `POST /alertes`: crea una alerta (201), sempre activa. Com a molt **20 per usuari** (`MAX_ALERTES`), perquè el worker de notificacions (TG-153) les avalua totes cada hora; el comptatge i la inserció es fan en una transacció que bloqueja el perfil, de manera que dues peticions alhora no poden passar el límit. Cos: `{ "objectiu": "pluja_estels", "origen": { "lat": 41.3874, "lon": 2.1686 }, "distanciaMaxKm": 60, "indexMinim": 70, "avisaEnArribar": true, "horaAvis": 18 }`. `objectiu` és un `ObjectiuObservacio` (el selector de «Què vols veure?»), `distanciaMaxKm` un enter d'1 a 200 i `indexMinim` un enter de 0 a 100. Quan s'avisa (TG-146): `avisaEnArribar` (tan bon punt algun punt arriba a l'índex mínim) i `horaAvis` (el mateix dia a aquesta hora local, enter de 0 a 23, si la previsió de la nit hi arriba; `null` si no). Tots dos són obligatoris al cos i almenys un ha d'estar triat (`true` o una hora); si no, 400. La taula ho garanteix amb el `check` `alertes_quan_avisa`. El cos és estricte: un camp de més (per exemple `perfilId`) és un 400.
- `GET /alertes`: les alertes de l'usuari, de la més nova a la més antiga (`[]` si no en té cap).
- `PATCH /alertes/{id}` (TG-147): activa o desactiva l'alerta (`{ "activa": false }`, HU19; una alerta desactivada no notifica) i n'edita les preferències (HU18). Cos `AlertaCanvis`: els mateixos camps que `POST` més `activa`, tots opcionals però almenys un, i estricte. Respon 200 amb l'`Alerta`. La regla de «quan avisa» es comprova amb els valors que quedaran després del canvi: treure l'hora d'una alerta que no avisa en arribar-hi és un 400 `validation_error`. Es fa en una transacció que bloqueja la fila. Un `id` que no és un UUID és un 400; una alerta que no és de l'usuari respon 404 `alert_not_found`, igual que una que no existeix.
- `DELETE /alertes/{id}` (TG-150, HU20): esborra l'alerta i respon 204 sense cos; esborrada, ja no notifica. Un `id` que no és un UUID és un 400; una alerta que no és de l'usuari respon 404 `alert_not_found`, igual que una que no existeix (o que ja s'ha esborrat), de manera que no es pot saber si l'`id` d'un altre existeix. L'esborrat filtra per `id` i perfil a l'SQL (`delete … returning id`).

**Només les de l'usuari:** el perfil surt sempre del JWT (`req.account.perfilId`, que llegeix `requireUser`), mai del cos, i les consultes filtren per ell a l'SQL. Esborrar el compte esborra les alertes (`on delete cascade`).

Errors: JWT absent o invàlid → 401 `unauthorized`; compte bloquejat → 403 `account_blocked`; cos invàlid → 400 `validation_error`; usuari sense perfil (no ha fet `POST /perfil`) → 404 `profile_not_found`; ja en té 20 → 409 `alert_limit_reached`; sense `DATABASE_URL` → 503.

## Afegir una ruta

1. Crea `src/routes/<recurs>.ts` amb el seu `Router`, els esquemes zod (`.meta({ id })` per als que han de sortir a l'OpenAPI) i `registry.registerPath(...)` per a cada ruta.
2. Munta'l a `src/routes/index.ts` (`router.use('/<recurs>', …)`), **abans** de generar el document.
3. Valida l'entrada amb `Schema.parse(...)`: si falla, el handler central respon 400.
4. Tests a `src/__tests__/` amb supertest.

## Errors

Tota resposta d'error té el format `{ error: { code, message } }`:

| Status | `code` | Quan |
|---|---|---|
| 400 | `validation_error` | Un esquema zod rebutja l'entrada |
| 400 | `invalid_json` | El cos no és JSON vàlid |
| 400 | `franja_passada` | `GET /recomanacions` amb una franja horària o un esdeveniment (`esdevenimentId`) que ja ha acabat |
| 400 | `cannot_block_self` | `PATCH /admin/usuaris/{id}`: un administrador es vol bloquejar a si mateix |
| 401 | `unauthorized` | Falta el JWT o no és vàlid |
| 403 | `account_blocked` | El compte està bloquejat (HU41): a qualsevol ruta amb `requireUser`. L'app hi mostra l'avís |
| 403 | `forbidden` | Ruta de `/admin` amb un compte que no és administrador |
| 404 | `not_found` | La ruta no existeix |
| 404 | `usuari_not_found` | `PATCH /admin/usuaris/{id}`: cap perfil amb aquest `id` |
| 404 | `punt_not_found` | `/punts/{id}`, `/punts/{id}/index` i `POST /favorits`: cap punt publicat amb aquest `id`. `/admin/punts/{id}`: cap punt amb aquest `id` |
| 404 | `viewpoint_not_found` | `PATCH` i `DELETE /perfil/miradors/{id}`: l'usuari no té cap mirador amb aquest `id` (tampoc si és d'un altre) |
| 404 | `event_not_found` | `GET /esdeveniments/{id}` i `GET /recomanacions?esdevenimentId=`: cap esdeveniment publicable amb aquest `id` |
| 409 | `slug_already_exists` | `POST /admin/punts`: ja hi ha un punt amb aquest `slug` |
| 409 | `moderation_required` | `PATCH /admin/punts/{id}`: es vol canviar l'estat d'un punt `PENDENT` o `REBUTJAT`, que es fa des de la moderació |
| 409 | `viewpoint_limit_reached` | `POST /perfil/miradors`: l'usuari ja té 50 miradors |
| 409 | `viewpoint_name_taken` | `POST` i `PATCH /perfil/miradors`: l'usuari ja té un mirador amb aquest nom (sense mirar majúscules) |
| 409 | `viewpoint_already_exists` | `POST /perfil/miradors`: l'usuari ja té un mirador a 10 m o menys |
| 409 | `reference_point_required` | `PATCH /admin/punts/{id}`: es vol retirar el punt de referència de `/esdeveniments` (ADR-0026) |
| 404 | `profile_not_found` | `/perfil` (`GET` i `PATCH`), `/favorits` i `/perfil/miradors`: l'usuari encara no ha fet `POST /perfil` |
| 422 | `fora_de_catalunya` | `GET /visibilitat`, `GET /constellacions/visibles` i `POST /perfil/miradors`: la ubicació és fora de Catalunya |
| 422 | `hora_sense_previsio` | `GET /visibilitat`: l'hora no és entre l'hora en curs i 72 hores endavant (o Open-Meteo no l'ha tornat) |
| 429 | `too_many_requests` | `GET /visibilitat`: el client ja ha fet 20 consultes noves aquesta hora. Porta `Retry-After` |
| 503 | `database_unavailable` | No hi ha `DATABASE_URL` o no es pot llegir la base de dades |
| 503 | `meteo_unavailable` | `GET /visibilitat`: Open-Meteo no respon o s'ha arribat al màxim de consultes noves d'aquesta hora |
| 500 | `internal_error` | Error inesperat (es registra al log i no s'envia el detall) |

Per a un error controlat: `throw new ApiError(status, 'codi', 'missatge')`, i un quart paràmetre opcional amb capçaleres (`{ 'Retry-After': '60' }`). Express 5 també captura els errors de les funcions `async`.
# Catàleg de constel·lacions (TG-208)

`GET /api/v1/constellacions` retorna els 88 codis UAI i noms localitzats; el catàleg
inclou constel·lacions no visibles des de Catalunya. `GET /api/v1/constellacions/{codi}`
retorna `codi`, `nom` i `descripcio`, que és `null` quan no hi ha text editorial. Els
codis distingeixen majúscules i minúscules. Les dues rutes accepten `Accept-Language`
(ca/es/en, reserva per camp en català), responen amb `Vary: Accept-Language` i necessiten
`DATABASE_URL`. Un codi desconegut retorna 404; sense base de dades, 503.

El codi UAI permet relacionar la llista amb les constel·lacions visibles de TG-209. La
visibilitat és un càlcul separat. Les fitxes amb catasterisme inclouen `font`, amb el
títol, l'autoria, els enllaços a la font i a la llicència, i els canvis efectuats. Per a
les fitxes sense text, `descripcio` i `font` són `null`.
