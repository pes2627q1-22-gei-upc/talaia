import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { resolve } from 'node:path';
import process from 'node:process';

const root = fileURLToPath(new URL('../..', import.meta.url));
const dataset = JSON.parse(
  readFileSync(resolve(root, 'data/astronomia/constellacions.json'), 'utf8'),
);
const codes = new Set();
for (const item of dataset) {
  if (!/^[A-Za-z]{3}$/.test(item.codi) || codes.has(item.codi))
    throw new Error('Codi invàlid o duplicat');
  codes.add(item.codi);
  if (!item.nomLlati?.trim() || !item.textos?.ca?.nom?.trim())
    throw new Error(`Falten dades: ${item.codi}`);
  for (const [language, text] of Object.entries(item.textos)) {
    if (!['ca', 'es', 'en'].includes(language) || !text.nom?.trim())
      throw new Error(`Idioma invàlid: ${item.codi}`);
    if (text.descripcio !== undefined) {
      if (
        !text.descripcio.trim() ||
        !text.font ||
        !['titol', 'autoria', 'url', 'llicencia', 'urlLlicencia', 'canvis'].every(
          (key) => typeof text.font[key] === 'string' && text.font[key].trim(),
        )
      ) {
        throw new Error(`Text o atribució incomplets: ${item.codi}/${language}`);
      }
    } else if (text.font !== undefined)
      throw new Error(`Font sense text: ${item.codi}/${language}`);
  }
}
if (codes.size !== 88) throw new Error('El catàleg ha de contenir 88 codis');
const quote = (value) => `'${value.replaceAll("'", "''")}'`;
const values = dataset
  .map(
    ({ codi, nomLlati, textos }) =>
      `  (${quote(codi)}, ${quote(nomLlati)}, ${quote(JSON.stringify(textos))}::jsonb)`,
  )
  .join(',\n');
const insert = `insert into public.constellacions (codi, nom_llati, textos) values\n${values}\non conflict (codi) do nothing;\n`;
const marker = '-- Dades inicials generades a partir de data/astronomia/constellacions.json.\n';
const migration = resolve(root, 'supabase/migrations/20261203081938_crea_constellacions.sql');
const seed = resolve(root, 'supabase/seeds/04_constellacions.sql');
const schema = readFileSync(migration, 'utf8').split(marker)[0];
const outputs = [
  [migration, schema + marker + insert],
  [seed, `-- Generat per data/scripts/build-seed-constellacions.mjs; no editar.\n${insert}`],
];
for (const [path, content] of outputs) {
  if (process.argv.includes('--check')) {
    if (readFileSync(path, 'utf8') !== content) throw new Error(`Fitxer desactualitzat: ${path}`);
  } else writeFileSync(path, content);
}
