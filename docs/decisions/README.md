# Registre de decisions (ADR)

Cada decisió tècnica rellevant es registra aquí perquè ningú (persona o agent) l'hagi de reobrir sense motiu. Per canviar-ne una, s'afegeix una ADR nova que la substitueix; no s'esborra l'antiga.

Format: **Context → Decisió → Conseqüències**. Estat: `Acceptada`, `Proposada`, `Substituïda per ADR-xxxx`.

| ADR | Decisió | Estat |
|---|---|---|
| [0001](0001-app-react-native-expo.md) | App mòbil amb React Native + TypeScript + Expo, patró MVVM | Acceptada |
| [0002](0002-api-node-express.md) | API i worker propis amb Node.js + TypeScript + Express | Acceptada |
| [0003](0003-supabase.md) | Supabase (PostgreSQL + PostGIS, Auth, Storage) a la UE | Acceptada |
| [0004](0004-index-precalculat.md) | Índex de visibilitat precalculat cada hora | Acceptada |
| [0005](0005-mapa-icgc-maplibre.md) | Mapa amb MapLibre i tessel·les de l'ICGC; rutes via Mobilicat + deep link | Acceptada (el motor: 0015) |
| [0006](0006-infra-vm-docker.md) | Una VM amb Docker Compose + Nginx + Let's Encrypt | Acceptada |
| [0007](0007-git-snapshot-stable-prod.md) | Branques snapshot / stable / prod amb PR obligatòria | Substituïda per 0009 |
| [0008](0008-monorepo.md) | Monorepo amb apps/, services/, packages/shared | Acceptada |
| [0009](0009-gitflow.md) | Gitflow amb snapshot (develop) / stable (main) / prod, i Conventional Commits 1.0.0 | Acceptada |
| [0010](0010-eines-app.md) | npm workspaces, Expo Router, TanStack Query, Jest, Node 22 i eines de qualitat (ESLint, Prettier, commitlint) | Acceptada (tests de l'admin: 0034) |
| [0011](0011-validacio-openapi-zod.md) | Validació amb zod i OpenAPI generat amb zod-to-openapi a l'API | Acceptada |
| [0012](0012-punts-mapa-geojson.md) | Els punts del mapa se serveixen com un sol GeoJSON en memòria cau (`ETag`), no amb consultes per bbox | Acceptada |
| [0013](0013-acces-bd-kysely.md) | Accés a la base de dades amb Kysely (`@talaia/db`) sobre migracions SQL de Supabase; RLS activat sense polítiques | Acceptada |
| [0014](0014-identificador-app-expo-go.md) | Identificador `cat.talaia.app` (P22) i Expo Go per provar en dispositius | Acceptada |
| [0015](0015-mapa-dom-component.md) | Mapa amb MapLibre GL JS en una DOM component d'Expo: Expo Go i terreny 3D | Acceptada |
| [0016](0016-sign-in-with-apple-ios.md) | «Continua amb Apple» només a iOS (P15) | Acceptada |
| [0017](0017-cataleg-inicial-punts.md) | Catàleg inicial de 32 punts d'observació en un GeoJSON versionat (`data/`) que genera el seed SQL (P13) | Acceptada |
| [0018](0018-formula-index-v1.md) | Fórmula de l'índex v1: els núvols i el Sol multipliquen, la foscor i la Lluna es ponderen; franges 0–39 / 40–69 / 70–100 (P12) | Acceptada |
| [0019](0019-allotjament-i-desplegament.md) | VM de la FIB (nattech, ports 8080–8089), HTTPS amb DuckDNS + Let's Encrypt DNS-01 i deploy de `stable` amb un runner self-hosted (P16, P17) | Acceptada (el deploy: 0021) |
| [0020](0020-foscor-sqm-geotiff.md) | Foscor del cel per punt: la malla WFS del mapa de contaminació lumínica de la Generalitat es rasteritza a GeoTIFF amb geotiff.js i omple la columna `sqm` de `punts_observacio` (P10) | Acceptada |
| [0021](0021-deploy-per-pull-des-de-la-vm.md) | Deploy de `stable` per pull: un cron de la VM cada 5 minuts, sense runner de GitHub | Acceptada |
| [0022](0022-perfil-horitzo-icgc.md) | Perfil d'horitzó per punt: el model de 5 m de l'ICGC pel WCS, a tres resolucions, omple la columna `horitzo` de `punts_observacio` (360 alçades aparents) | Acceptada |
| [0023](0023-validacio-jwt-jwks.md) | Validació del JWT a l'API amb el JWKS de Supabase i `jose`: 401 només si el token és dolent, 503 si Supabase no respon (P6) | Acceptada |
| [0024](0024-planificacio-worker-node-cron.md) | El worker recalcula l'índex en arrencar i cada hora amb node-cron dins del contenidor; cada execució queda a `execucions_worker`, que l'API fa servir com a versió del mapa (P9) | Acceptada |
| [0025](0025-observacions-xema.md) | Observacions de la XEMA de Meteocat: les lectures d'ahir de l'estació més propera a cada punt, un cop al dia (unes 190 consultes al mes) | Acceptada |
| [0026](0026-contracte-esdeveniments-aprop.md) | Contracte del calendari amb Aprop: sis tipus, dies civils de Catalunya, ubicació general i accés amb API key o JWT (P14) | Acceptada (substituïda en part per 0046) |
| [0027](0027-index-per-objectiu.md) | Índex per objectiu: `100 × núvols × condició × qualitat`, amb un perfil per objectiu (posta, Lluna, pluja d'estels, eclipsi, Via Làctia…); el del cel estrellat és la v1 | Acceptada |
| [0028](0028-notificacions-push.md) | Notificacions push amb Expo Push Service: tokens a `dispositius_push` via l'API, el worker envia després de cada recàlcul (una per alerta i nit), `data: { puntId }` obre la fitxa; development build d'EAS per provar-les a Android | Acceptada |
| [0029](0029-rol-admin-i-bloqueig.md) | Rol d'administrador i bloqueig de comptes a `perfils`, llegits a cada petició autenticada: 403 `account_blocked` i `requireAdmin` | Acceptada |
| [0030](0030-web-administracio-vite-react.md) | Web d'administració separada amb Vite + React + TypeScript, compilada com a fitxers estàtics per a Nginx (P11) | Acceptada |
| [0031](0031-visibilitat-ubicacio-al-moment.md) | Índex d'una ubicació qualsevol de Catalunya calculat al moment a l'API (`GET /visibilitat`): previsió per cel·la de 0,01° en memòria cau LRU fins al minut 5 de l'hora següent (i la caducada si Open-Meteo falla), SQM d'un punt del catàleg a 1 km o menys (mesurat només a la mateixa cel·la), límit oficial de l'ICGC amb 1,5 km de marge, i 20 consultes noves per client i 250 en total per hora; el càlcul (Open-Meteo, astronomia i fórmula) es comparteix amb el worker a `@talaia/index` | Acceptada |
| [0032](0032-mode-nit-vermell.md) | Mode nit vermell sobre negre: paleta `vermell` dels tokens amb `ThemeProvider` i `makeStyles`, filtre CSS al contenidor del mapa i brillantor baixa amb `expo-brightness` (HU45) | Acceptada |
| [0033](0033-avaluacio-alertes-worker.md) | Avaluació de les alertes al worker després de cada recàlcul: una sola consulta, una decisió pura (índex ≥ mínim a les hores que queden de la nit, segons quan avisa cada alerta i sense comptes bloquejats; desempat per índex, distància i hora) i com a molt una notificació per alerta i nit a `notificacions_alertes`, que envia la TG-154 | Acceptada |
| [0034](0034-tests-admin-vitest.md) | Tests de la web d'administració amb Vitest, jsdom i Testing Library, amb Supabase i l'API simulats; cobertura LCOV a SonarCloud (excepció a P7 de l'ADR-0010) | Acceptada |
| [0035](0035-avis-deploy.md) | Avís per correu des del Gmail de l'equip quan el deploy de la VM falla (un per fallada) i quan es recupera, amb `curl` a l'SMTP | Acceptada |
| [0036](0036-calendari-natiu-plans.md) | Calendari natiu dels plans amb `expo-calendar` 58 i `CalendarNext`; cal una build nativa per provar aquesta funció | Acceptada |
| [0037](0037-barra-pestanyes-propia.md) | Barra de pestanyes pròpia (`Tabs` d'Expo Router i `TabBar`) en lloc de la nativa, que des d'iOS 26 no es pot posar en vermell en mode nit; substitueix en part l'ADR-0010 (P2) | Acceptada |
| [0038](0038-index-v2-lluna-humitat.md) | Índex v2: la Lluna amagada pel relleu (perfil d'horitzó, ADR-0022) fa la meitat de llum i la humitat corregida amb la XEMA fa pitjor el cel a partir del 85 % (TG-184) | Acceptada |
| [0039](0039-acces-storage.md) | Accés a Supabase Storage: bucket privat sense polítiques i URL signades per l'API amb la `service_role` (pujada i lectura d'1 h); fotos dels registres d'observació (TG-200) i, després, dels punts (TG-216) | Acceptada |
| [0040](0040-vista-ar-expo-go.md) | Vista del cel en realitat augmentada a Expo Go (HU46): càmera amb `expo-camera`, orientació amb `DeviceMotion` i el rumb d'`expo-location`, posicions amb `astronomy-engine` a l'app i superposició amb vistes de React Native; sense ARKit ni ARCore, i fons negre sense permís de càmera | Proposada |
| [0041](0041-index-per-fenomen.md) | Índex per fenomen (HU47): la fórmula de l'ADR-0027 (`100 × N × C × Q`) sobre la v2, amb la Lluna amagada i la humitat als objectius de nit; el cel estrellat és la v2 sense canvis, la posta i la sortida són dos objectius i `lluna` queda fora (TG-272) | Acceptada |
| [0042](0042-traduccio-contingut-mobilicat.md) | Contingut extern de Mobilicat sense traducció automàtica | Substituïda en part per 0045 |
| [0043](0043-navegacio-app.md) | Navegació de l'app en quatre pestanyes amb una feina cadascuna (Explora, Mapa, Calendari, Perfil), unes regles comunes (un sol botó enrere, barra inferior a totes les pantalles de consulta, enrere que diu on torna, cap atzucac, el context passa a la pantalla següent) i un sol nom per concepte; on entra cada funcionalitat del Sprint 3 a `docs/navegacio.md` (troballa 28) | Acceptada |
| [0044](0044-xat-pla-consultes-periodiques.md) | Xat d'un pla (HU50): codi d'invitació, participants i missatges a la BD; l'app demana els missatges nous a l'API cada 5 s amb un cursor, sense Supabase Realtime ni WebSockets. Només el creador i els participants hi entren (404 per a la resta) | Acceptada |
| [0045](0045-avisos-rutes-mobilicat.md) | Efectes dels avisos de Mobilicat per tram, amb etiquetes locals i sense traducció automàtica | Acceptada |
| [0046](0046-ubicacio-recomanada-aprop.md) | Ubicació recomanada a Aprop segons els índexs disponibles, amb reserva a Àger | Acceptada |

Decisions encara obertes: [pendents.md](pendents.md).
