# ADR-0039: Accés a Supabase Storage amb URL signades per l'API

**Estat:** Acceptada · **Data:** 2026-11-29 · TG-200 · Complementa l'[ADR-0013](0013-acces-bd-kysely.md)

## Context

La HU21 (TG-200) demana desar fins a 5 fotos per registre d'observació en un bucket **privat**: només les veu qui les ha pujat. La TG-216 (fotos dels punts, pendents de moderació) fa servir el mateix mecanisme. Fins ara cap part del producte feia servir Supabase Storage.

Les dades de l'usuari passen totes per l'API, amb el `requireUser` comú (JWT vàlid i compte no bloquejat, ADR-0029), i les taules tenen RLS sense polítiques (ADR-0013). Les fotos no poden passar pel cos de les peticions de l'API (mides de fins a 5 MB, la VM té poca memòria), així que el fitxer ha d'anar directament del mòbil a Storage.

Opcions:

- **A. URL signades per l'API.** El bucket no té cap política. L'API, amb la clau `service_role`, genera una URL de pujada (`createSignedUploadUrl`) per a cada foto que l'usuari ha declarat, i URL de lectura d'1 h quan l'usuari llegeix els seus registres, totes en una sola crida (`createSignedUrls`, en lot).
- **B. Polítiques RLS a `storage.objects`.** L'app puja directament amb el JWT de l'usuari, i una política `(storage.foldername(name))[1] = auth.uid()::text` limita cada carpeta al seu propietari.

## Decisió

Opció **A**, acordada per l'equip.

- **Bucket `observacions`** creat a la migració (`storage.buckets`): `public = false`, 5 MB per fitxer i només `image/jpeg`, `image/png`, `image/webp` i `image/heic`. Sense polítiques a `storage.objects`: amb la clau anònima o amb el JWT d'un usuari no s'hi pot llegir ni escriure res.
- **Camí dels objectes:** `<perfil_id>/<registre_id>/<foto_id>.<ext>`. L'extensió surt del tipus que declara l'app (`image/jpeg` → `jpg`…), que l'API valida amb la mateixa llista que el bucket. El perfil surt sempre del JWT.
- **Pujada:** l'API **signa primer** la pujada de cada foto i **després desa** el registre i les files de `fotos_registre` (amb la seva posició, `ordre` 0–4), i retorna `{ fotoId, path, token }`. Signar un camí no crea cap objecte: si Storage falla, és un 503 i no queda res desat que un reintent trobaria duplicat. Per afegir una foto a un registre que ja existeix, l'API comprova abans que el registre sigui de l'usuari (404 sense cridar Storage), i després signa i desa. L'app puja el fitxer amb `uploadToSignedUrl(path, token, fitxer)`. La URL de pujada val 2 h (la durada fixa de Supabase).
- **Lectura:** l'API retorna URL signades d'1 h, totes les d'una resposta amb una sola crida a `createSignedUrls`. Una foto declarada però encara no pujada surt amb `url: null`; si té més de 2 h (la URL de pujada ja ha caducat), l'API n'esborra la fila perquè no ocupi una de les 5 posicions.
- **Clau:** `SUPABASE_SERVICE_ROLE_KEY`, només a l'API (`.env` de la VM i secrets de GitHub). Sense ella, o si Storage falla, crear un registre amb fotos, afegir-n'hi i eliminar un compte amb fotos responen 503 `storage_unavailable`, com `DATABASE_URL` amb la base de dades. Les lectures no en depenen: responen igualment amb les URL a `null` i l'error queda al log.
- **Al codi**, Storage és darrere de `StorageGateway` (`signedUploadUrls`, `signedUrls`, `remove`): els tests no toquen Supabase.
- **Eliminar el compte** (TG-167): l'API esborra primer els objectes de l'usuari i després el compte. Si Storage falla, respon 503 i no s'esborra res; l'usuari ho pot tornar a provar.

## Conseqüències

- Hi ha un sol punt de control dels permisos: el `requireUser` de l'API. Un compte bloquejat no pot pujar ni llegir fotos, cosa que l'opció B no garantia.
- L'app no parla mai amb Storage sense una URL que li hagi donat l'API, i no necessita cap política nova per provar-ho.
- La clau `service_role` salta totes les RLS del projecte: és el secret més sensible de l'API. No pot sortir mai de l'API ni anar a l'app o a la web d'administració.
- Una URL de lectura signada la pot fer servir qualsevol que la tingui durant 1 h. És acceptable per a fotos personals que només es reben amb el JWT del propietari.
- **Punt esborrat de debò:** `registres_observacio.punt_id` és `on delete cascade`, com els plans. Avui cap ruta esborra punts (retirar-los és una baixa lògica), però si se n'esborra un a mà, els registres desapareixen i les seves fotos queden al bucket sense cap fila que hi apunti. No es decideix aquí: és a la decisió pendent P23 ([pendents.md](pendents.md)).
- **Una pujada signada continua valent després d'eliminar el compte.** El token de pujada dura 2 h i Supabase no el pot revocar: si l'usuari elimina el compte amb una pujada pendent, encara hi pot pujar el fitxer, que queda al bucket sense cap fila que hi apunti. És un risc acceptat i petit: només el pot aprofitar el mateix usuari, durant 2 h com a molt, amb un fitxer de 5 MB com a molt per foto declarada.
- La TG-216 (fotos dels punts, pendents de moderació) hi fa servir el mateix patró amb un bucket propi, `fotos-punts`, també **privat**: amb `public = true`, una foto encara pendent la podria veure qualsevol que en tingués l'enllaç. La galeria de la fitxa (TG-218) donarà URL signades de les fotos aprovades.
