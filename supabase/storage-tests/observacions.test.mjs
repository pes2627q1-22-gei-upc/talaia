// TG-202 (HU21): el servei de Storage del Supabase local rebutja les pujades al bucket `observacions`
// que l'API no ha autoritzat (ADR-0039): un token de pujada signat per a un camí no serveix per a la
// carpeta d'un altre perfil, i el bucket no accepta fitxers de més de 5 MB ni tipus que no siguin
// les imatges permeses. Els permisos de la base de dades són a `supabase/tests/storage_observacions.test.sql`.
//
// Només en local, fora de la CI: `npm run test:storage` amb `SUPABASE_URL` i
// `SUPABASE_SERVICE_ROLE_KEY` de `npx supabase status` (SUPABASE_ANON_KEY, opcional).
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { after, describe, test } from 'node:test';
import { URL } from 'node:url';

const BUCKET = 'observacions';
const MAX_BYTES = 5 * 1024 * 1024;

const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
// Les pujades amb token no porten la clau `service_role`: com l'app, només la clau pública.
const publicKey = process.env.SUPABASE_ANON_KEY ?? serviceRoleKey;

const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((name) => !process.env[name]);
const skip = missing.length ? `saltat: falten variables (${missing.join(', ')})` : false;
if (skip) {
  console.warn(`\n⚠ test:storage ${skip}. No s'ha provat res contra Storage.\n`);
}

const storage = (path) => `${supabaseUrl}/storage/v1${path}`;
const serviceHeaders = () => ({
  apikey: serviceRoleKey,
  Authorization: `Bearer ${serviceRoleKey}`,
});

/** Tots els camins que el test pot haver creat, per esborrar-los encara que un test falli. */
const created = new Set();

/** El que faria l'API: un token de pujada per a un camí (`createSignedUploadUrl`). */
async function signUpload(path) {
  const res = await fetch(storage(`/object/upload/sign/${BUCKET}/${path}`), {
    method: 'POST',
    headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
    body: '{}',
  });
  const text = await res.text();
  assert.ok(res.ok, `no s'ha pogut signar ${path}: ${res.status} ${text}`);
  const { url } = JSON.parse(text);
  const token = new URL(url, supabaseUrl).searchParams.get('token');
  assert.ok(token, `la resposta de ${path} no porta token`);
  return token;
}

/**
 * El que faria l'app: `uploadToSignedUrl(path, token, fitxer)`. Retorna l'estat HTTP i el
 * `statusCode` del cos (segons la versió, Storage respon 400 amb `statusCode: 413` dins), o
 * l'error de xarxa si el servidor talla la connexió abans de llegir tot el cos.
 */
async function uploadWithToken(path, token, body, contentType) {
  created.add(path);
  try {
    const res = await fetch(storage(`/object/upload/sign/${BUCKET}/${path}?token=${token}`), {
      method: 'PUT',
      headers: { apikey: publicKey, 'Content-Type': contentType, 'x-upsert': 'false' },
      body,
    });
    const text = await res.text();
    let bodyStatus;
    try {
      bodyStatus = JSON.parse(text).statusCode;
    } catch {
      bodyStatus = undefined;
    }
    return { ok: res.ok, status: res.status, bodyStatus, text };
  } catch (error) {
    return {
      ok: false,
      status: 'xarxa',
      bodyStatus: undefined,
      text: String(error.cause ?? error),
    };
  }
}

/** Noms dels objectes d'una carpeta, llegits amb la `service_role`. */
async function listFolder(folder) {
  const res = await fetch(storage(`/object/list/${BUCKET}`), {
    method: 'POST',
    headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: folder, limit: 100 }),
  });
  assert.ok(res.ok, `no s'ha pogut llistar ${folder}: ${res.status}`);
  return (await res.json()).map((object) => object.name);
}

async function exists(path) {
  const slash = path.lastIndexOf('/');
  return (await listFolder(path.slice(0, slash))).includes(path.slice(slash + 1));
}

function assertRejected(t, result, what) {
  t.diagnostic(`${what}: HTTP ${result.status}, statusCode ${result.bodyStatus ?? '-'}`);
  assert.equal(result.ok, false, `${what} s'ha acceptat: ${result.status} ${result.text}`);
}

/** Una JPEG mínima: Storage no mira el contingut, però que sigui una imatge de debò. */
const JPEG = Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffc0000b080001000101011100ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffda0008010100003f00fbd3ffd9',
  'hex',
);

describe('bucket observacions (Storage local)', { skip }, () => {
  // Cada execució fa servir perfils nous: no es trepitja amb dades d'altres proves.
  const perfilA = randomUUID();
  const perfilB = randomUUID();
  const fotoPath = (perfil, ext = 'jpg') => `${perfil}/${randomUUID()}/${randomUUID()}.${ext}`;

  after(async () => {
    if (created.size === 0) return;
    const res = await fetch(storage(`/object/${BUCKET}`), {
      method: 'DELETE',
      headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [...created] }),
    });
    if (!res.ok) console.warn(`No s'han pogut esborrar les fotos de prova: ${res.status}`);
  });

  test('control: una JPEG petita amb el seu token entra', async (t) => {
    const path = fotoPath(perfilA);
    const result = await uploadWithToken(path, await signUpload(path), JPEG, 'image/jpeg');
    t.diagnostic(`HTTP ${result.status}`);
    assert.equal(result.ok, true, `la pujada vàlida ha fallat: ${result.status} ${result.text}`);
    assert.equal(await exists(path), true);
  });

  test("el token d'una foto d'A no serveix per pujar a la carpeta de B", async (t) => {
    const pathA = fotoPath(perfilA);
    const token = await signUpload(pathA);
    created.add(pathA);
    // Mateix registre i foto, però a la carpeta de B.
    const pathB = `${perfilB}/${pathA.slice(perfilA.length + 1)}`;

    const result = await uploadWithToken(pathB, token, JPEG, 'image/jpeg');

    assertRejected(t, result, 'la pujada a la carpeta de B');
    assert.deepEqual(await listFolder(perfilB), [], 'la carpeta de B ha de continuar buida');
    assert.equal(await exists(pathA), false, 'tampoc no ha de quedar res al camí signat');
  });

  test('una foto de més de 5 MB es rebutja', async (t) => {
    const path = fotoPath(perfilA);
    const big = Buffer.alloc(MAX_BYTES + 1, 0);
    JPEG.copy(big);

    const result = await uploadWithToken(path, await signUpload(path), big, 'image/jpeg');

    assertRejected(t, result, 'la foto de 5 MB + 1 byte');
    assert.equal(await exists(path), false, 'la foto massa gran no ha de quedar al bucket');
  });

  for (const [contentType, ext] of [
    ['text/plain', 'txt'],
    ['image/gif', 'gif'],
    ['application/pdf', 'pdf'],
    ['image/svg+xml', 'svg'],
  ]) {
    test(`un fitxer ${contentType} es rebutja`, async (t) => {
      const path = fotoPath(perfilA, ext);
      const result = await uploadWithToken(path, await signUpload(path), JPEG, contentType);

      assertRejected(t, result, `el fitxer ${contentType}`);
      assert.equal(await exists(path), false, `el fitxer ${contentType} no ha de quedar al bucket`);
    });
  }
});
