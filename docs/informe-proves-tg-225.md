# TG-225 · Informe de proves i cobertura del Sprint 3

**Informe del 14/12/2026.** La release 1.0.0 es va fusionar a `stable` a través de la [PR #299](https://github.com/pes2627q1-22-gei-upc/talaia/pull/299), commit `99ccf9ebcb68efe039fbdbcae2485ed324bf5da3`. Les dades automàtiques corresponen a aquest commit. Les proves manuals i les mesures de requisits no funcionals (RNF) tenen les versions i dates indicades a cada apartat; els pendents no es consideren superats.

## Proves automàtiques i integració contínua

La [CI de stable](https://github.com/pes2627q1-22-gei-upc/talaia/actions/runs/49279730683), executada el 14/12 sobre el commit indicat, ha acabat correctament: **lint, typecheck i tests** en verd. La CI inclou l'app mòbil, l'admin, l'API, el worker, els paquets de base de dades i índex, i proves de scripts. Prepara una base PostgreSQL aïllada per a les proves d'integració de l'API.

Resultats dels logs de la CI: app **2.039/2.039**, administració **133/133**, API **1.741/1.741**, worker **241/241**, `packages/db` **8/8** i `packages/index` **198/198**. També passen els tests dels scripts de dades (65), Supabase (13), sprint master (19), RNF (7) i preparació de cobertura (4). Aquests tests de scripts no substitueixen les mesures dels RNF ni els tests de base de dades que no executa la CI.

La CI mostra dos avisos: un de lint a `apps/mobile/src/core/i18n/index.ts` sobre un membre exportat per `i18next` i un altre que indica que s'ha omès una verificació de signatura GPG. No han fet fallar els checks; cal revisar-ne el detall abans d'atribuir-los cap impacte.

## Cobertura

Percentatges dels informes HTML dels tres artefactes descarregats de la CI del commit de merge. Són les dades dels informes d’aquesta execució; no són la cobertura de codi nou de SonarCloud.

| Mòdul | Línies | Branques | Funcions | Sentències |
| --- | ---: | ---: | ---: | ---: |
| App mòbil | 96,16 % | 89,41 % | 91,87 % | 95,08 % |
| Administració | 91,25 % | 86,96 % | 91,30 % | 88,77 % |
| API | 97,80 % | 92,70 % | 98,04 % | 97,30 % |
| Worker | 87,18 % | 79,13 % | 90,51 % | 87,11 % |
| `packages/db` | 70,96 % | 0 % | 47,05 % | 66,66 % |
| `packages/index` | 99,16 % | 87,12 % | 69,71 % | 98,72 % |

Cal revisar les branques de `packages/db` i les funcions de `packages/db` i `packages/index` per identificar els casos no coberts. Un percentatge baix és una indicació per investigar, no una prova d'un defecte. A l'app, Jest només recull els fitxers carregats pels tests; per tant, la xifra de l'informe local no representa necessàriament tots els fitxers de producció. Els altres mòduls tenen un abast de recollida diferent. Els informes permeten examinar-ne el detall per fitxer; els artefactes de CI es conserven set dies. Vegeu [CI i SonarCloud al commit analitzat](https://github.com/pes2627q1-22-gei-upc/talaia/blob/99ccf9ebcb68efe039fbdbcae2485ed324bf5da3/docs/ci.md).

## SonarCloud

El log de la CI del commit `99ccf9eb` confirma **Quality Gate Passed** a l'anàlisi de `stable`. El percentatge concret de cobertura de codi nou d'aquesta anàlisi no figura al log consultat. A la [PR #299](https://sonarcloud.io/dashboard?id=pes2627q1-22-gei-upc_talaia&pullRequest=299), l'anàlisi anterior al merge indicava 94,2 % de cobertura de codi nou i Quality Gate Passed; és una anàlisi de PR, no una xifra atribuïble automàticament a `stable`.

Com a evidència anterior, la mesura documentada de l'11/12 a `a4a3860` indica **Quality Gate Passed i 92,8 % de cobertura de codi nou**; el fitxer de resultats registra el llindar del 80 %. Aquesta dada correspon a aquella anàlisi, no a la CI de stable. Font: [mesura RNF](https://github.com/pes2627q1-22-gei-upc/talaia/blob/0bbcf0a2718c201dd1cc2243c26b16d79756de0b/docs/rnf.md) i [resultat del gate](https://github.com/pes2627q1-22-gei-upc/talaia/blob/0bbcf0a2718c201dd1cc2243c26b16d79756de0b/docs/rnf/sonar-2026-12-11-gate.json). Cal comprovar al tauler la xifra i els mòduls importats de l'anàlisi final.

## Proves manuals i regressió

El [registre TG-287](https://github.com/pes2627q1-22-gei-upc/talaia/blob/0bbcf0a2718c201dd1cc2243c26b16d79756de0b/docs/testing-ui-inventari.md) documenta proves del 13/12 en iPhone amb Expo Go i API local. Hi consten resultats correctes per als casos provats del mapa, miradors, proposta de punts, observacions, entrades a «Apunta al cel» i regressió d'Explora, calendari, plans i xat, alertes i perfil. També es documenten proves de moderació a la web d'administració de producció.

En un emulador Android x86_64 amb Windows, l'APK preview `0b13f72e` contra producció 0.3.0 es va instal·lar i va obrir sessió, Mapa, Calendari i Explora. No es van poder provar contra aquella versió l'edició i eliminació d'observacions, «On veure-la» i els miradors; el registre preveu repetir-los amb l'APK 1.0.0. Aquest resultat no acredita una prova en un Android físic.

El mateix registre assenyala dues fallades observades: la llista de constel·lacions no carregava sense ubicació i el títol «Constel·lació» es partia amb text gran. **Estat actual i correcció no verificats** en aquest informe: cal contrastar-los amb les correccions i tornar a provar-los. L'inventari conté altres limitacions per pantalla, incloses comprovacions de dispositiu, text ampliat i accessibilitat; no s'han de donar per completades globalment.

## Requisits no funcionals

Resum de les mesures i pendents registrats a [TG-224](https://github.com/pes2627q1-22-gei-upc/talaia/blob/0bbcf0a2718c201dd1cc2243c26b16d79756de0b/docs/rnf.md), principalment de l'11/12; RNF04 i RNF08 inclouen dades del 12/12. No s'han repetit en aquesta elaboració.

| Requisit | Resultat documentat i límit |
| --- | --- |
| RNF01 · Mapa | Pendent de mesura p95 en 4G amb iPhone i Android. |
| RNF02 · API | `/punts` compleix en les tandes registrades; `/recomanacions` dona p95 de 898 i 922 ms, per sobre dels 500 ms. Correcció al codi pendent de mesurar desplegada; `/esdeveniments` sense mesurar. |
| RNF03 · Qualitat | Gate Passed i 92,8 % de codi nou a l'anàlisi de l'11/12; no és una mesura del commit final. |
| RNF04 · Disponibilitat | No es pot afirmar el 99 % sense dades suficients; el monitor necessita configuració i mostres. |
| RNF05 · Accessibilitat | Comprovacions automàtiques i mides calculades del codi documentades; revisió amb VoiceOver i TalkBack al dispositiu pendent. |
| RNF06 · Privadesa | 82 comprovacions de RLS i eliminació de compte superades en Supabase local; no és una prova de la base de producció. |
| RNF07 · Idiomes | Claus de l'app i 34 punts revisats en ca/es/en; els punts nous de la comunitat poden arribar en un sol idioma. |
| RNF08 · Frescor | El 12/12 l'historial mostrava 13 intervals fora del límit. Correcció al codi pendent de comprovació després del desplegament. |

## Pendents abans de la conclusió final

1. Consultar el detall de SonarCloud de `stable` i registrar el percentatge de codi nou i els mòduls importats.
2. Verificar el desplegament i el funcionament de la versió final amb les evidències de l’equip.
3. Recollir la resta de registres de testing final de l'equip i confirmar l'estat i la verificació de les dues fallades de TG-287.
4. Completar les comprovacions manuals pendents, especialment l'APK final, accessibilitat i dispositius, i repetir les mesures RNF que ho requereixen.
5. Revisar els avisos de CI i els fitxers amb cobertura baixa; registrar les conclusions i les incidències segons el procés de l'equip.

## Conclusió

La CI del commit de merge de la release passa i hi ha evidència de cobertura i de proves manuals en diferents entorns. La validació completa de la release continua limitada pels pendents manuals, de desplegament i de RNF detallats més amunt. Aquest informe recull els resultats disponibles i no afirma que aquestes comprovacions pendents hagin passat.
