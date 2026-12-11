/**
 * RNF06 (TG-224): cada taula de les migracions té el RLS activat i cap migració no obre una porta a
 * PostgREST. Les dades personals només surten per l'API, que les filtra pel propietari (ADR-0013).
 * Només llegeix l'SQL: els permisos reals els prova `npx supabase test db` (`supabase/tests/`).
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { URL } from 'node:url';

const dir = new URL('../migrations/', import.meta.url);
const sql = readdirSync(dir)
  .filter((fitxer) => fitxer.endsWith('.sql'))
  .sort()
  .map((fitxer) => readFileSync(new URL(fitxer, dir), 'utf8').replace(/--.*$/gm, ''))
  .join('\n');
const noms = (patro) => [...sql.matchAll(patro)].map((m) => m[1].toLowerCase());

const taules = noms(/create table (?:if not exists )?(?:public\.)?(\w+)/gi);

test('cada taula té el RLS activat', () => {
  const ambRls = new Set(
    noms(/alter table (?:only )?(?:public\.)?(\w+)\s+enable row level security/gi),
  );
  assert.ok(taules.length > 0);
  assert.deepEqual(
    taules.filter((taula) => !ambRls.has(taula)),
    [],
  );
});

test('cap migració desactiva el RLS, crea polítiques ni dona permisos a anon o authenticated', () => {
  assert.doesNotMatch(sql, /disable row level security/i);
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(sql, /grant\b[^;]*\bto\b[^;]*\b(anon|authenticated|public)\b/i);
});

test("esborrar el perfil esborra les files de l'usuari", () => {
  const referencies = [
    ...sql.matchAll(/(\w+)\)? (?:uuid[^,;]*?)?references (?:public\.)?perfils\s*\(id\)([^,;]*)/gi),
  ].map(([, columna, accio]) => [columna, accio.trim().toLowerCase()]);
  assert.ok(referencies.length > 0);
  for (const [columna, accio] of referencies) {
    // Els punts de la comunitat es queden al catàleg sense creador (TG-167).
    const esperat = columna === 'creador_id' ? /on delete set null/ : /on delete cascade/;
    assert.match(accio, esperat, columna);
  }
});
