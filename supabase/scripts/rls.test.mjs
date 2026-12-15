/**
 * RNF06 (TG-224): cada taula de les migracions té el RLS activat i cap migració no obre una porta a
 * PostgREST. Les dades personals només surten per l'API, que les filtra pel propietari (ADR-0013).
 * Només llegeix l'SQL: els permisos reals els prova `npx supabase test db` (`supabase/tests/`).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';

/** Sense comentaris ni cometes, en minúscules i amb un sol espai: l'SQL s'escriu de moltes maneres. */
const normalitza = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, '')
    .replace(/"/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();

const noms = (sql, patro) => [...sql.matchAll(patro)].map((m) => m[1]);

/** Els problemes de privadesa d'un conjunt de migracions, o una llista buida. */
function problemes(text) {
  const sql = normalitza(text);
  const ambRls = new Set(
    noms(sql, /alter table (?:if exists )?(?:only )?(?:public\.)?(\w+) enable row level security/g),
  );
  const trobats = [];
  // Cap mena de taula en queda fora (unlogged, if not exists…). El cos arriba fins al `;`.
  for (const [, taula, cos] of sql.matchAll(
    /create (?:unlogged )?table (?:if not exists )?(?:public\.)?(\w+) ?([^;]*)/g,
  )) {
    if (!ambRls.has(taula)) trobats.push(`${taula}: sense RLS`);
    if (/\bperfil_id uuid/.test(cos) && !/references (?:public\.)?perfils\b/.test(cos)) {
      trobats.push(`${taula}: perfil_id sense clau forana a perfils`);
    }
  }
  if (/disable row level security/.test(sql)) trobats.push('desactiva el RLS');
  if (/create policy/.test(sql)) trobats.push('crea una política');
  if (/\bgrant [^;]* to [^;]*\b(anon|authenticated|public)\b/.test(sql)) {
    trobats.push('dona permisos a anon, authenticated o public');
  }
  for (const [, accio] of sql.matchAll(/references (?:public\.)?perfils\b([^,;]*)/g)) {
    if (!/on delete (cascade|set null)/.test(accio)) trobats.push('perfils sense `on delete`');
  }
  // Només `creador_id` pot quedar a null: els punts de la comunitat es queden al catàleg (TG-167).
  const anullades = [...sql.matchAll(/references (?:public\.)?perfils\b[^,;]*on delete set null/g)];
  const creadors = [
    ...sql.matchAll(
      /\bcreador_id\)? (?:uuid [^,;]*)?references (?:public\.)?perfils\b[^,;]*on delete set null/g,
    ),
  ];
  if (anullades.length !== creadors.length) trobats.push('perfils amb `on delete set null`');
  return trobats;
}

test('les migracions no deixen cap dada personal a l’abast d’un altre usuari', () => {
  const dir = new URL('../migrations/', import.meta.url);
  const sql = readdirSync(dir)
    .filter((fitxer) => fitxer.endsWith('.sql'))
    .sort()
    .map((fitxer) => readFileSync(new URL(fitxer, dir), 'utf8'))
    .join('\n');
  assert.match(sql, /create table/i);
  assert.deepEqual(problemes(sql), []);
});

const RLS = 'alter table public.x enable row level security;';
for (const [cas, sql] of [
  ['una taula amb cometes sense RLS', 'create table "public"."x" (id int);'],
  ['una taula unlogged sense RLS', 'create unlogged table x (id int);'],
  ['el RLS només en un comentari', `create table x (id int); /* ${RLS} */ -- ${RLS}`],
  [
    'el RLS desactivat',
    `create table x (id int); ${RLS} alter table x disable row level security;`,
  ],
  ['una política', `create table x (id int); ${RLS} create policy p on x using (true);`],
  ['un permís', `create table x (id int); ${RLS} grant select on x to anon;`],
  ['perfil_id sense clau forana', `create table x (perfil_id uuid not null); ${RLS}`],
  ['una clau sense on delete', `create table x (perfil_id uuid references perfils(id)); ${RLS}`],
  [
    'un set null sense (id)',
    `create table x (perfil_id uuid references public.perfils on delete set null); ${RLS}`,
  ],
  [
    'un set null en una altra línia',
    `create table x (perfil_id uuid,\n foreign key (perfil_id)\n references public.perfils (id)\n on delete set null); ${RLS}`,
  ],
]) {
  test(`detecta ${cas}`, () => assert.notDeepEqual(problemes(sql), []));
}
