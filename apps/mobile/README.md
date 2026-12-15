# @talaia/mobile

App mòbil de Talaia: React Native + TypeScript amb **Expo SDK 58** i **Expo Router**, arquitectura **MVVM**.

## Arrencar

```bash
nvm use                      # Node 22 (des de l'arrel)
npm install                  # des de l'arrel: instal·la tots els workspaces
npm run mobile               # = expo start, des de l'arrel
```

Variables: copia `apps/mobile/.env.example` a `apps/mobile/.env` (Expo no llegeix el `.env` de l'arrel). Al mòbil, l'adreça de l'API ha de ser la IP de l'ordinador: [docs/onboarding.md](../../docs/onboarding.md#4-engega-lapi-i-lapp).

Tota l'app es prova amb **Expo Go**, mapa inclòs. El mapa és MapLibre GL JS en una DOM component (`src/features/map/NightMap.tsx`, ADR-0015) i el seu estil nocturn és a `src/features/map/style/nightStyle.ts`. `metro.transformer.js` dona el *worker* de MapLibre 6 com a text, i `src/core/map/maplibreWorker.ts` el carrega: no els treguis.

| Ordre | Què fa |
|---|---|
| `npm run typecheck -w apps/mobile` | TypeScript strict |
| `npm test -w apps/mobile` | Jest (`jest-expo`) |
| `npm run lint -w apps/mobile` | ESLint amb la configuració de l'arrel (`eslint.config.mjs`) |

> Per afegir dependències amb codi natiu: `npx expo install <paquet>` dins d'`apps/mobile` (tria la versió compatible amb l'SDK).

## Estructura

```
src/
  app/                  Rutes d'Expo Router. Fitxers prims: només importen la pantalla de la feature.
    _layout.tsx         Proveïdors globals + Stack arrel
    (tabs)/             Pestanyes natives: Mapa (index), Calendari, Perfil
    punt/[id].tsx       Fitxa d'un punt d'observació
    benvinguda.tsx      Benvinguda i accés (modal)
  features/<feature>/   Una carpeta per funcionalitat, amb les tres capes MVVM
    XxxScreen.tsx       View: només pinta i crida accions del ViewModel
    useXxxViewModel.ts  ViewModel: estat, textos traduïts, accions
    xxxRepository.ts    Model/Repository: dades remotes (TanStack Query + core/api)
    __tests__/
  core/
    api/                httpClient (únic accés HTTP, errors { error: { code, message } }) i queryClient
    config/env.ts       Variables EXPO_PUBLIC_*
    i18n/               i18next: ca (per defecte), es, en; claus tipades
    providers/          AppProviders (SafeArea, React Query, i18n)
    theme/tokens.ts     Tokens del design system (colors, espaiats, radis, mides)
    theme/theme.tsx     Tema actual (normal o vermell): ThemeProvider, useTheme, makeStyles
  features/nightMode/   Qui decideix el tema: interruptor i activació automàtica a prop d'un pla (TG-240)
  shared/ui/            Components de presentació reutilitzables
  test-utils/           Ajudes per als tests (createQueryWrapper)
```

Els tipus de domini (`PuntObservacio`, `Esdeveniment`, `IndexVisibilitat`…) no es defineixen a l'app: vénen de [`@talaia/shared`](../../packages/shared/README.md), sempre amb `import type`.

## Fitxa del punt (TG-93)

`features/point/pointRepository.ts` consumeix `GET /api/v1/punts/{id}` amb el contracte compartit `PuntFitxa`. Mostra les dades del punt, l'índex actual, les properes hores i l'SQM si estan disponibles; els valors absents no es substitueixen per zero. L'SQM es classifica amb els [llindars de qualitat del cel nocturn de la Generalitat](https://mediambient.gencat.cat/web/.content/home/ambits_dactuacio/atmosfera/contaminacio_luminica/Avaluacio_de_la_qualitat_del_cel_de_nit/campanya-2024.pdf) i s'explica com a valor de referència del lloc, no com a previsió de la nit. Les hores UTC es presenten en `Europe/Madrid`. La millor finestra és una agrupació de presentació de les hores consecutives de la franja màxima, no un camp de l'API. El refresc es programa després de la publicació horària del worker (minut 5 UTC). Un 400 o 404 mostra el punt com a inexistent; els errors de xarxa permeten reintentar. Les dades fictícies només són als tests de `features/point/__fixtures__`.

El mapa de situació és estàtic i mostra l'atribució. En prémer «Com arribar», la fitxa demana la ubicació i consulta `GET /api/v1/punts/{id}/rutes` (TG-135). Mostra les alternatives de Mobilicat en una vista separada, amb modes, temps, distància, sortida, arribada i transbordaments. Sota l'ordenació, «Hora de sortida: Ara» obre una vista de tria de dia i hora amb calendari i rodes lliscants; en aquesta vista s'amaguen les alternatives i «Obrir a Maps». En aplicar l'hora, l'app torna a consultar l'API amb `sortida` i mostra de nou les alternatives. «Obrir a Maps» obre Apple Maps a iOS o Google Maps a Android amb les coordenades del punt. Si no hi ha rutes, falla el servei o falta la ubicació, obre Maps directament. La fitxa continua visible en tots els casos. El desglossament dels factors de l'índex correspon a TG-105. Proves específiques: `npm test -w apps/mobile -- --runInBand src/features/point`.

## Sessió (TG-83)

`AppProviders` munta un únic `AuthProvider`. `useAuthViewModel` exposa l'usuari
(identificador i correu), l'estat de restauració, els errors traduïts i les accions
`restore` i `signOut`. Els tokens queden dins del client de Supabase, accessible
als repositories mitjançant `core/auth/supabase.ts`.

El client restaura i renova la sessió amb Supabase Auth. A iOS i Android, desa
la sessió completa a Expo SecureStore; els errors del magatzem es propaguen,
incloent-hi el rebuig de valors massa grans. Al web només es desa en memòria:
recarregar la previsualització tanca la sessió. La renovació automàtica nativa
s'activa amb l'app en primer pla i s'atura quan passa a segon pla.

El perfil ofereix el logout quan hi ha sessió. Es fa servir `scope: 'local'`
per tancar la sessió d'aquest dispositiu. Si falla sense eliminar la sessió,
es mostra un error i es pot reintentar. Si Supabase ja ha notificat `SIGNED_OUT`,
es respecta el tancament local encara que falli la revocació remota. Els canvis
d'usuari i el logout buiden la memòria cau de React Query.

Configura `EXPO_PUBLIC_SUPABASE_URL` i `EXPO_PUBLIC_SUPABASE_ANON_KEY` al `.env`
de l'app. Sense aquestes variables, l'app continua en mode anònim. Mai no hi
posis la clau `service_role`.

## Inici de sessió (TG-249)

Sense sessió no s'entra a l'app: `(tabs)/_layout.tsx` redirigeix a `/benvinguda`
(`useSessionGate`), i en tancar la sessió s'hi torna. Si la sessió hi és però no
s'ha pogut recuperar (sense cobertura i amb el token caducat), no s'envia a la
benvinguda: `RestoreErrorScreen` deixa tornar-ho a provar, i quan torna la xarxa el
SDK la renova sol. Si l'API respon 403 `account_blocked` (compte bloquejat, TG-177),
el client HTTP (`core/api/accountBlocked.ts`) ho apunta i la porta mostra
`AccountBlockedScreen` fins que es tanca la sessió o, amb «Torna-ho a comprovar», fins que
l'API diu que ja no està bloquejat (TG-179). Amb `EXPO_PUBLIC_CONTACT_EMAIL` (valor al gestor de
contrasenyes, P20) l'avís ofereix escriure a l'equip; en recuperar una sessió es
fa un `POST /perfil` perquè ho sàpiga sense esperar cap altra crida. Sense les variables de Supabase la porta queda oberta, per poder
provar l'app en local sense compte.

Tots els mètodes són a `features/auth/authRepository.ts`, amb el client únic de
`core/auth/supabase.ts` (flux PKCE amb S256: `core/auth/webCrypto.ts` hi posa el
`crypto` d'`expo-crypto`, que React Native no porta). `signInAndEnsureProfile` (`signIn.ts`) hi
afegeix `POST /api/v1/perfil` (TG-84) després de cada login; si el perfil falla,
tanca la sessió i la vista ho diu, perquè no quedi cap compte a mitges.

- **Google:** `signInWithOAuth` amb `skipBrowserRedirect` → `openAuthSessionAsync`
  → `exchangeCodeForSession`. La redirecció és `Linking.createURL('auth/callback')`
  (a Expo Go, `exp://…/--/auth/callback`, permesa a `supabase/config.toml`).
  A Android l'enllaç també arriba a Expo Router: `app/+native-intent.tsx` el
  deixa a la benvinguda.
- **Apple (només iOS, ADR-0016):** als builds natius, `expo-apple-authentication` amb un
  nonce (Apple en rep el hash) i `signInWithIdToken`. Apple només dona el nom el primer cop
  i no el posa al token: va al cos de `POST /perfil` (`{ nom }`). **Expo Go no porta el
  mòdul natiu**: allà va pel navegador, com Google (Services ID `cat.talaia.web`). El
  secret d'aquest flux caduca cada 6 mesos: `supabase/scripts/apple-secret.mjs`. Als
  builds natius, el botó oficial (`AppleAuthenticationButton`, el que revisa l'App Store);
  a Expo Go, un de propi amb el logotip i el text de les pautes d'Apple.
- **Correu:** `/benvinguda-correu` (`signInWithOtp`). El correu pot portar un codi de 6
  xifres (`verifyOtp`) o un enllaç, i l'app accepta tots dos:
  - **Codi:** cal una plantilla amb `{{ .Token }}`. En local ja la té
    (`supabase/templates/codi-acces.html`); al núvol, Supabase no deixa editar les
    plantilles sense SMTP propi (P21).
  - **Enllaç:** la plantilla per defecte. Torna a `…/--/auth/correu?code=…` (ruta
    `app/auth/correu.tsx`), on l'app canvia el `code` PKCE per la sessió. Només
    funciona al mateix mòbil on s'ha demanat.
  - Sense SMTP propi, el núvol envia com a molt **2 correus per hora** a tot el
    projecte i només a adreces de l'equip; a la resta, `emailNotAllowed`.
- **Errors:** `SignInFailure.reason` (`network`, `invalidCode`, `rateLimited`…),
  traduïts a `auth.errors.*`. Cancel·lar no mostra cap missatge.

### Provar el login a Expo Go

- El mòbil ha d'estar a la mateixa wifi que l'ordinador (no amb dades mòbils).
- Supabase **rebutja qualsevol adreça de tornada amb una IP com a host** (`exp://192.168.…`)
  i envia el navegador a la *Site URL* (`talaia://`). Per això `npm run mobile`
  (`scripts/start.mjs`) arrenca Expo amb un nom de [nip.io](https://nip.io) que resol a la
  IP de la wifi, p. ex. `exp://192-168-1-50.nip.io:8081`, que `exp://**` ja permet. No cal
  fer res més; per forçar-ne un altre, `REACT_NATIVE_PACKAGER_HOSTNAME=… npm run mobile`.
- Obre l'app amb el QR o amb *Enter URL manually* (`exp://<ip-amb-guions>.nip.io:8081`), no
  des de la llista *Development servers* d'Expo Go, que l'obre per IP i el login torna a fallar.
- L'adreça de tornada la construeix `core/config/appUrl.ts`: a Expo Go, `exp://<host>/--/…`
  (`Linking.createURL` hi tornava `talaia://`, perquè Expo Go 58 es presenta com a `bare`); als
  builds natius, `talaia://…`.
- `EXPO_PUBLIC_API_URL` no cal: si no hi és, l'app fa servir el mateix host de Metro
  (`core/config/env.ts`), on també corre l'API.

### Abans de publicar l'app

- Treure `exp://**` de les adreces de redirecció (`supabase/config.toml` i el núvol).
- Els comptes d'Apple creats des d'Expo Go no són els de l'app real (`cat.talaia.app`):
  els de proves no es poden reaprofitar.
- El correu del codi surt per un Gmail de l'equip (P21, ~500 correus/dia): amb domini, passar a
  Resend canviant les constants `SMTP` de `supabase/scripts/configura-correu.mjs` i tornant a
  executar `npm run supabase:correu` (`docs/onboarding.md` → secció 5).

### Contracte amb les tasques que consumeixen la sessió

- Els repositories fan servir `apiGet` o `apiPost` de `core/api/httpClient`.
  El client consulta `getSession()` abans de cada petició i hi afegeix el token
  vigent com a `Authorization: Bearer …`. Sense sessió, no envia autorització.
  Els errors de restauració/renovació es propaguen abans de fer la petició.
  Es conserven les capçaleres addicionals i el senyal de cancel·lació, però no
  una autorització antiga proporcionada pel caller. Es rebutgen URLs d'altres orígens.
- TG-84 espera aquest format Bearer. El contracte confirmat pel sprint master
  és `POST /api/v1/perfil`, idempotent: el futur flux de login cridarà
  `apiPost('/perfil')` després d'autenticar-se. La crida i la gestió dels
  seus errors corresponen a la nova tasca de login; TG-83 deixa preparat el transport.
- TG-85 pot provar la sessió mitjançant `AuthProvider` sota `QueryClientProvider`;
  les proves existents simulen el repository i no necessiten credencials.
- Les consultes de dades privades han d'esperar que `loading` sigui `false` i
  `isAuthenticated` sigui `true`, i incloure l'identificador d'usuari a la clau
  de React Query. Un canvi de compte buida la memòria cau; renovar el mateix
  compte no la buida.

Validació pendent en dispositiu (Expo Go, iOS i Android): iniciar sessió,
tancar i reobrir l'app, passar-la a segon pla i tornar-hi després de caducar el
token, fer logout des del perfil i verificar que no es restaura en reobrir.
Les proves unitàries cobreixen restauració, canvis de compte, errors,
restauracions obsoletes i persistència amb el magatzem simulat.

Referències: [Supabase Auth per React Native](https://supabase.com/docs/guides/auth/quickstarts/react-native)
i [Expo SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/).

## Notificacions push (TG-152, ADR-0028)

`src/features/notifications`: `pushRepository` (permís, canal d'Android `alertes`, Expo push token amb el `projectId` d'EAS d'`app.json` i registre a l'API) i `usePushRegistration`, que `PushRegistrationProvider` (a `AppProviders`) executa amb sessió:

- En obrir l'app amb sessió, i cada cop que torna a primer pla, mira el permís. **No el demana**: el diàleg el demana la pantalla d'alertes en crear-ne una (`usePushPermission().requestPermission()`, TG-148).
- Amb permís, obté el token i el desa amb `PUT /api/v1/perfil/dispositius`. Si el sistema el canvia (`addPushTokenListener`), el torna a desar.
- En tancar la sessió, `AuthProvider` fa el `DELETE /perfil/dispositius/{token}` abans del `signOut` (com a molt 3 s: sense xarxa, el logout continua).
- `usePushPermission().permission` és `granted`, `denied`, `undetermined` (no demanat), `unavailable` (el dispositiu no pot tenir token) o `null` (sense sessió o encara no s'ha mirat). Sense permís, la pantalla d'alertes ho indica i ofereix obrir la configuració (HU17, criteri 4).
- Tot falla en silenci: sense token (Expo Go, simulador, sense xarxa, sense perfil), `registered` queda a `false` i l'app funciona igual.
- **En tocar una notificació d'una alerta** (TG-154), `useOpenNotifiedPoint` (a `(tabs)/_layout.tsx`) obre `/punt/[id]` amb el `data.puntId` de la push, també si l'app estava tancada (`getLastNotificationResponse`). Només amb sessió (`useSessionGate` a `signedIn`): sense sessió o amb el compte bloquejat no s'obre res. Amb l'app oberta, la notificació també es mostra (`setNotificationHandler`).

### Com provar-ho

- **Expo Go** (Android i iOS): no rep push des de l'SDK 53, i l'app no demana res. La pantalla d'alertes (Perfil → Alertes) diu que el dispositiu no pot rebre notificacions; la resta funciona igual. Un simulador fa el mateix.
- **Development build d'Android** (`expo-dev-client`, perfil `development` d'`eas.json`, APK de distribució interna): és l'entorn de proves de les push. Cal que el projecte d'EAS tingui les credencials de FCM V1 (`eas credentials`, mai al repo).

  ```bash
  cd apps/mobile && npx eas-cli@latest build --profile development --platform android
  npm run mobile -- --dev-client   # des de l'arrel, amb l'APK instal·lat
  ```

  Inicia la sessió i dona el permís (de moment, a la configuració d'Android, fins que la TG-148 el demani): en tornar a l'app, el token surt a `dispositius_push`. Per enviar-li una notificació sense el worker, l'eina d'Expo: <https://expo.dev/notifications>. Amb `{"puntId": "<uuid d'un punt publicat>"}` al camp *Data*, en tocar-la s'obre la fitxa del punt.
- **iOS**: com Android, amb un build `development` *ad hoc* (`--platform ios`) i els dispositius registrats al compte d'Apple, només si l'equip el necessita.

### Build de prova (APK, TG-222)

El perfil `preview` d'`eas.json` fa un APK autònom (sense Metro ni `expo-dev-client`) per instal·lar en qualsevol Android o a l'emulador. EAS compila al núvol i no puja `apps/mobile/.env` (és ignorat): les `EXPO_PUBLIC_*` (API de la VM, Supabase i correu de contacte) surten de l'entorn `preview` d'EAS (`"environment": "preview"`), no del repo.

La màquina gratuïta d'EAS (4 vCPU, 16 GB) es queda sense memòria si Gradle compila alhora el C++ de Skia, Reanimated i expo-modules-core, i el build cau amb «Gradle build daemon disappeared» o `Killed`. Per això el perfil compila només dues arquitectures de les quatre (`ORG_GRADLE_PROJECT_reactNativeArchitectures=arm64-v8a,x86_64`): `arm64-v8a` per als mòbils i l'emulador d'un Mac amb Apple Silicon, i `x86_64` per a l'emulador de Windows i Linux ([docs/executar-app.md](../../docs/executar-app.md)). A més, el hook `eas-build-post-install` (`scripts/eas-gradle.mjs`) limita Gradle a dos workers.

```bash
cd apps/mobile
npx eas-cli env:list preview                         # comprova que hi són les quatre EXPO_PUBLIC_*
npx eas-cli build -p android --profile preview       # torna l'enllaç i el QR de l'APK
```

Per instal·lar-lo, obre l'enllaç al mòbil o, a l'emulador, `adb install <fitxer>.apk`. L'inici de sessió torna a `talaia://auth/callback`, que ja és a la llista de redirects de Supabase.

`npm run mobile` continua obrint Expo Go (`--go`): amb `expo-dev-client` instal·lat, `expo start` obriria el development build.

## Regles

- **MVVM:** cap pantalla ni ViewModel crida `fetch`; només els Repository, a través de `core/api`.
- **i18n:** cap text a les pantalles; tot via `t('…')`. Una clau nova va als tres fitxers de `core/i18n/locales/` (hi ha un test que ho comprova).
- **Tokens:** cap color, mida ni espaiat a mà; tot de `core/theme/tokens.ts`. Els colors canvien amb el mode nit (ADR-0032): es llegeixen amb `useTheme()` i els estils es fan amb `const useStyles = makeStyles(({ colors }) => ({ … }))` (`core/theme/theme.tsx`), no amb `StyleSheet.create` i `colors` en carregar el mòdul.
- Rutes en català (`/punt/[id]`, `/calendari`) i identificadors de codi en anglès.

## Mòdul de referència: `features/apiStatus`

L'indicador d'estat de l'API (a la pantalla de Perfil) és el patró que cal copiar. Fa el camí sencer fins a l'API real:

```
ApiStatusCard.tsx  →  useApiStatusViewModel.ts  →  apiStatusRepository.ts  →  core/api/httpClient  →  GET /api/v1/health
     View                  ViewModel                   Model/Repository           únic accés HTTP
```

| Capa | Fitxer | Què hi va | Què no hi va |
|---|---|---|---|
| View | `ApiStatusCard.tsx` | JSX, estils amb tokens, `onPress={vm.accio}` | `t()`, `useQuery`, decisions |
| ViewModel | `useApiStatusViewModel.ts` | L'estat que pinta la View (`loading`/`ok`/`error`), textos amb `t()`, accions (`retry`) | `fetch`, rutes de l'API, colors |
| Repository | `apiStatusRepository.ts` | La ruta de l'API, el tipus de `@talaia/shared`, `useQuery` i les seves claus | Textos, estat de pantalla |
| Tests | `__tests__/` | Repository i ViewModel amb `apiGet` simulat i `createQueryWrapper()` | Crides reals a l'API |

## Afegir una pantalla nova

Per a una feature `xxx` (identificadors en anglès) amb ruta `/ruta-en-catala`:

1. **Tipus.** Si la resposta és un tipus de domini, és (o s'afegeix) a `packages/shared`: `import type { Esdeveniment } from '@talaia/shared'`.
2. **Repository** `src/features/xxx/xxxRepository.ts`: `fetchXxx()` crida `apiGet<T>('/recurs')` i `useXxxQuery()` l'embolica amb `useQuery` i una clau pròpia (`['recurs', filtres]`). És l'únic fitxer de la feature que coneix l'API.
3. **ViewModel** `useXxxViewModel.ts`: crida el hook del Repository i retorna el que la View pinta: textos ja traduïts, dades ja formatades, l'estat (`loading`/`ok`/`error`) i les accions.
4. **View** `XxxScreen.tsx`: `const vm = useXxxViewModel();` i només JSX. Esquelet amb `Screen` i els components base de `shared/ui` (`AppText`, `Button`, `Card`, `Chip`, `IndexIndicator`…; taula a `docs/design-system.md`); mides i espaiats de `core/theme/tokens`, i colors de `useTheme()` o `makeStyles()`.
5. **Ruta** a `src/app/` (o a `src/app/(tabs)/` si és una pestanya): un fitxer prim que només retorna `<XxxScreen />`. Amb paràmetres, mira `src/app/punt/[id].tsx`.
6. **Textos**: les claus noves als tres fitxers de `core/i18n/locales/` (ca, es, en). Són tipades: una clau inexistent no compila, i un test comprova que els tres idiomes tenen les mateixes.
7. **Tests** a `src/features/xxx/__tests__/`: copia els d'`apiStatus`. Només se simula `apiGet` (`jest.mock('@/core/api/httpClient', …)`) i el proveïdor de consultes és `createQueryWrapper()`.
8. Abans de la PR, des de l'arrel: `npm run lint && npm run typecheck && npm test`.

### Idioma de l’app i del contingut (TG-163)

Al perfil es pot triar català, castellà o anglès. El canvi és immediat i es desa
localment amb AsyncStorage (`talaia:idioma`), també després de tancar la sessió.
En arrencar, l’app recupera aquesta preferència abans de muntar els proveïdors de
sessió i les pantalles; sense preferència vàlida, fa servir l’idioma del dispositiu
si és compatible, o català.

El client HTTP afegeix `Accept-Language` a totes les peticions; conserva una
capçalera explícita del repositori. Les consultes de punts, mapa, recomanacions i
calendari tenen memòria cau separada per idioma. El detall d’un esdeveniment només
reutilitza les dades del calendari en la mateixa llengua. Les traduccions editorials
i el fallback de contingut al català corresponen a l’API (TG-164).

Comprovació manual a Expo Go (pendent de fer en dispositiu):

1. Obrir el perfil i triar cadascun dels tres idiomes: comprovar els textos, el botó
   seleccionat i que els tres selectors siguin visibles, sense solapaments ni retalls.
2. Obrir mapa, fitxa d’un punt, recomanacions i calendari; canviar d’idioma i tornar-hi.
   Comprovar els textos amb un contingut que tingui traducció i la capçalera de petició.
3. Tancar completament l’app i tornar-la a obrir: comprovar que conserva l’idioma.
4. Repetir amb mida de lletra ampliada i pantalla estreta: comprovar que els selectors
   salten de línia i continuen accessibles.

Les proves automàtiques del perfil cobreixen els botons, la selecció i els textos
en ca/es/en. `httpClient.test.ts` cobreix la capçalera, i `localizedQueries.test.tsx`
comprova que canviar d’idioma renova les dades i que tornar-hi reutilitza només la
memòria cau corresponent. Aquestes proves no substitueixen la inspecció visual al dispositiu.

### «On veure-ho» des del calendari (TG-141)

La fitxa de l’esdeveniment ofereix «On veure-ho». En prémer-lo, obté la ubicació
actual i obre `/calendari/recomanacions` dins de la mateixa pila: «Enrere» torna a
la fitxa. Es reutilitza el rànquing del mapa, considerant tots els punts publicats
sense tall fix de distància. Els permisos denegats i els errors d’ubicació es mostren a la fitxa i es
poden reintentar; si el permís està bloquejat, el botó obre la configuració.

La consulta envia `esdevenimentId` (el codi de l’esdeveniment) i l’origen, sense
`data`, `desDe` ni `finsA`: l’API resol la nit i la finestra horària (TG-140).
El nom i la data de la ruta són context de presentació; en arribar la resposta,
la nit mostrada és la que ha resolt l’API. Amb `avis: 'sense_previsio'`, es mostra
«Rànquing de millors punts», l’avís de manca de previsió i els punts per distància, sense
destacar-ne cap com el millor per observar. Textos en ca/es/en.

Amb previsió, l’API prioritza el nivell de qualitat ras/jus/tap i, dins de
cada nivell, combina índex i proximitat: resta un punt per cada 30 km, fins a 10
punts, només per ordenar. Per exemple, un 100 a 150 km passa davant d’un 95 a 20 km. La pantalla mostra l’índex, la distància en línia
recta i el temps aproximat en cotxe. El nom i la nit de l’esdeveniment es mantenen
visibles. Es consideren tots els candidats abans de retornar els 20 primers
(`limit` de l’API). Arrossegant la nansa cap avall es plega el rànquing;
cap amunt es recupera sense perdre la cerca. No hi ha cap botó visible per
amagar-lo. La nansa manté una acció accessible equivalent per a VoiceOver/TalkBack.

Proves i comprovacions pendents: [registre de TG-141](../../docs/proves-tg-141.md).

### Calendari del mòbil (TG-158)

«Pla d’observació» inclou «Afegeix-lo al meu calendari», desactivat inicialment.
En activar-lo es demana permís i es pot triar entre els calendaris modificables,
amb el nom del calendari i del compte. Si es tria un calendari de Google amb
sincronització activada al sistema, l’esdeveniment també apareix a Google Calendar.

Primer es desa el pla (`POST /plans`), després es crea l’esdeveniment i es vincula
amb `PUT /plans/{id}/calendari`. Conté el punt, el fenomen si s’ha triat, les notes,
la sortida i el final de la franja; sense final explícit, acaba al migdia de
després de la nit, igual que a l’API. Un error de calendari conserva el pla i
ofereix reintent o continuar. Si només falla el PUT, el reintent reutilitza l’id
natiu mentre la pantalla continua oberta. No hi ha sincronització contínua.

Quan el calendari no està disponible, l’opció queda desactivada i el pla es pot
desar igualment. Textos i permisos en ca/es/en. La prova real dels permisos,
del desament al calendari i de la sincronització de Google queda pendent al mòbil.
