# Com executar Talaia

Guia per provar la release final de Talaia sense compilar res: un APK d'Android que es connecta al servidor de l'equip. Funciona en un mòbil Android i a l'emulador d'Android Studio a Windows, macOS o Linux.

## Què cal

- L'APK de Talaia, a la [release v1.0.0](https://github.com/pes2627q1-22-gei-upc/talaia/releases/tag/v1.0.0) (a *Assets*). El mateix fitxer serveix per al mòbil i per a l'emulador (porta les arquitectures `arm64-v8a` i `x86_64`).
- El compte de la demo (vegeu «Iniciar la sessió») o un compte propi de Google o de correu.
- Connexió a internet. L'app parla amb l'API de l'equip (`https://talaia-pes.duckdns.org:40500/api/v1`) i amb Supabase, i no cal configurar res.

## Opció A: en un mòbil Android

1. Obre la [release v1.0.0](https://github.com/pes2627q1-22-gei-upc/talaia/releases/tag/v1.0.0) des del mòbil i baixa l'APK d'*Assets*.
2. En obrir el fitxer, Android demana permís per instal·lar apps d'aquesta font (el navegador o el gestor de fitxers). Dona'l i instal·la.
3. Obre **Talaia**.

Android 7 (API 24) o posterior. Si Play Protect avisa que no coneix l'app, tria «Instal·la igualment»: és un build de prova signat per l'equip, no publicat a Google Play.

## Opció B: a l'emulador d'Android (Windows)

1. Instal·la [Android Studio](https://developer.android.com/studio). La primera vegada que l'obris, deixa que instal·li l'SDK amb les opcions per defecte.
2. Comprova que l'acceleració per maquinari està activada (sense, l'emulador va molt lent o no arrenca): a Windows, *Activa o desactiva les característiques del Windows* → **Windows Hypervisor Platform** marcat, i reinicia. També cal la virtualització activada a la BIOS.
3. A Android Studio, **More Actions → Virtual Device Manager → Create Virtual Device**:
   - Telèfon: **Pixel 8** (o qualsevol altre).
   - Imatge del sistema: una de les recomanades, **x86_64**, amb **Google Play** o **Google APIs** (porta el navegador Chrome, que fa falta per iniciar la sessió amb Google). API 34 o posterior.
   - **Finish** i engega l'emulador amb el botó ▶.
4. Instal·la l'APK: **arrossega el fitxer `.apk` damunt de la finestra de l'emulador**. També es pot fer des d'una terminal:

   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install talaia.apk
   ```

5. **Posa la ubicació a Catalunya.** L'emulador és per defecte a Califòrnia, i Talaia recomana llocs de Catalunya a prop teu. Al menú **⋯ (Extended controls) → Location**, cerca, per exemple, «Barcelona» o «Montsec», **Set Location** i torna a obrir l'app.
6. Obre **Talaia** des del calaix d'aplicacions.

## Iniciar la sessió

La primera pantalla és la benvinguda.

**Compte de la demo:** les credencials són a la descripció de la [release v1.0.0](https://github.com/pes2627q1-22-gei-upc/talaia/releases/tag/v1.0.0).

També es pot entrar amb un compte propi. Hi ha dues maneres d'entrar a Android:

- **Continua amb Google**: s'obre el navegador, tries el compte i tornes a l'app.
- **Continua amb el correu**: escrius l'adreça i reps un codi de 6 xifres (o un enllaç). Si no arriba en un minut, mira la carpeta de correu brossa.

(«Continua amb Apple» només surt a iPhone.)

Després de la sessió, l'app fa tres preguntes de benvinguda (què t'agrada mirar, la ubicació i els avisos). Es poden saltar amb «Salta».

## Què provar

- **Explora**: «Què vols veure?» i el millor lloc d'aquesta nit a prop teu.
- **Mapa**: el mapa nocturn 3D amb l'índex de visibilitat (0–100) de cada punt. Toca un punt per obrir-ne la fitxa, amb el desglossament hora a hora, o toca qualsevol altre lloc i «Calcula l'índex aquí».
- **Calendari**: pluges d'estels, eclipsis, fases de la Lluna, amb «On veure-ho».
- **Perfil**: plans (amb xat i codi per unir-s'hi), alertes, favorits, miradors i observacions amb trofeus. L'idioma (català, castellà, anglès) i el mode nit són a Perfil.

## Limitacions conegudes

- **Emulador**: «Apunta al cel» fa servir la càmera, la brúixola i l'acceleròmetre, que l'emulador no té de debò; es prova en un mòbil. Les notificacions de les alertes també es veuen millor en un mòbil.
- L'índex de visibilitat es recalcula cada hora al servidor. De dia, el mapa ensenya els punts en gris amb un avís: és el comportament esperat.
- La web d'administració (`https://talaia-pes.duckdns.org:40500/admin/`) només deixa entrar comptes amb rol d'administrador. Si la voleu provar, demaneu a l'equip que doni aquest rol al vostre compte.

## Problemes freqüents

| Què passa | Què fer |
|---|---|
| «App not installed» a l'emulador | L'emulador ha de ser **x86_64** (o arm64 en un Mac amb Apple Silicon). Una imatge x86 de 32 bits no l'instal·la. |
| El login amb Google no torna a l'app | Fes servir una imatge amb Google Play o Google APIs (amb Chrome), o entra amb el correu. |
| No surt cap recomanació a prop | La ubicació de l'emulador és fora de Catalunya: canvia-la al pas 5. |
| L'app diu que no pot connectar | Comprova que l'emulador té internet (obre una web al Chrome de l'emulador). |

Per executar l'app des del codi font (Expo Go, entorn de desenvolupament), vegeu la [guia d'onboarding](onboarding.md).
