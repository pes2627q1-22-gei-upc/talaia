# Web d'administració

Client estàtic React + Vite (ADR-0030). Fa servir el mateix Supabase Auth que l'app mòbil, però **l'API** decideix qui és administrador a cada petició (`perfils.rol`, ADR-0029). La web només mostra la zona administrativa després de rebre 204 de `GET /api/v1/admin/me`.

## Desenvolupament

1. Fes servir Node 22 i `npm install` a l'arrel.
2. Copia `.env.example` a `.env.local` dins d'aquesta carpeta. Posa-hi l'URL i la clau pública del **mateix projecte** Supabase que a `apps/mobile/.env` (`EXPO_PUBLIC_SUPABASE_URL` i `EXPO_PUBLIC_SUPABASE_ANON_KEY`). No hi posis la clau de servei.
3. Arrenca l'API (`npm run api`, amb `DATABASE_URL` i `SUPABASE_URL` del mateix projecte Supabase) i la web (`npm run admin`). Vite reenvia `/api/v1` a `http://127.0.0.1:3000`, evitant CORS local.
4. La web viu a `/admin/` (`base` de Vite), també en local: `http://localhost:5173/admin/`. Per a Google, afegeix aquesta URL a les URL de redirecció permeses de Supabase Auth.
5. El compte ha de tenir un perfil amb `rol = 'admin'` (vegeu `services/api/README.md`). El correu fa servir el codi de sis xifres; Google torna a la mateixa pàgina amb PKCE. L'entrada per correu no crea comptes nous des de la web administrativa.

L'API es consulta per ruta relativa `/api/v1`: en local la reenvia Vite, i a la VM, Nginx, que serveix la web al mateix origen. L'espai administratiu té seccions per gestionar punts i consultar, bloquejar o desbloquejar usuaris. La llista d'usuaris es pot filtrar per nom, correu i estat; un administrador no pot bloquejar el seu propi compte. Per compilar: `npm run build --workspace apps/admin`.

La secció **Calendari d’esdeveniments astronòmics** permet cercar i filtrar ocurrències, crear-les i editar-les amb fenòmens i procedències existents, i retirar-les o tornar-les a publicar. Una retirada conserva els plans vinculats. Les hores s'introdueixen en hora de Catalunya (`Europe/Madrid`); la precisió indica si es coneix el dia, l'hora, el minut o el segon. Els canvis poden trigar a aparèixer en clients amb memòria cau. No es creen fenòmens ni fonts des de la web. Contracte i limitacions: `services/api/README.md` → «Administració del calendari».

La secció **Moderació** mostra les cues de punts proposats i fotografies pendents. El moderador pot consultar els detalls i confirmar-ne l'aprovació o el rebuig. No es pot aprovar una fotografia fins que es mostra; si no es carrega, es pot actualitzar la cua. Rebutjar una fotografia n'elimina el fitxer i la fila; rebutjar un punt conserva la proposta. Els clients amb la galeria en memòria cau poden trigar fins a cinc minuts a mostrar una foto aprovada. Contracte i errors: `services/api/README.md` → «Moderació».

En editar, si un canvi de procedència o de fenomen canvia la convenció dels camps amb precisió de dia, es conserven els dies mostrats ajustant-ne els límits horaris. Abans de desar-los, el formulari demana confirmació perquè això pot afectar el calendari públic. Les hores precises que no s'han editat es conserven.

## Desplegament

A la VM, la web se serveix a `https://<PUBLIC_HOST>:<PUBLIC_PORT>/admin/` (TG-176). No cal fer res a mà: `deploy/nginx/Dockerfile` la compila dins de la imatge de Nginx a cada deploy de `stable`, amb `SUPABASE_URL` i `SUPABASE_ANON_KEY` de `/opt/talaia/.env` com a `VITE_*`. Detalls (rutes, cache, CSP, redirect de Google i primer administrador): [docs/desplegament.md](../../docs/desplegament.md) → «Web d'administració».

## Tests

`npm run test --workspace apps/admin` (Vitest, ADR-0034). Els tests fan servir Testing Library sobre jsdom i cobreixen l'autenticació, la navegació i la gestió de punts i usuaris, inclosos els estats de càrrega i error. Supabase Auth i l'API se simulen (`src/__tests__/support/fakeAuth.ts`); no cal `.env.local` ni cap servei. Amb `-- --coverage` es genera `coverage/lcov.info`, que la CI envia a SonarCloud. La revisió visual en un navegador és independent d'aquests tests.
