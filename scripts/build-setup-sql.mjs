// Slår ihop alla migrationer till supabase/setup.sql så att hela
// databasen kan sättas upp med en enda inklistring i Supabase SQL Editor.
//   node scripts/build-setup-sql.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');
const output = path.join(root, 'supabase', 'setup.sql');

const files = fs
  .readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .sort();

const header = [
  '-- =====================================================================',
  '-- Royal Ottoman Society · komplett databas',
  '-- GENERERAD FIL – ändra i supabase/migrations och kör',
  '--   node scripts/build-setup-sql.mjs',
  '-- Klistra in allt i Supabase → SQL Editor → Run (en gång, på ett tomt projekt).',
  '-- =====================================================================',
  '',
].join('\n');

const body = files
  .map((file) => `\n-- >>> ${file}\n${fs.readFileSync(path.join(migrationsDir, file), 'utf8').trim()}\n`)
  .join('\n');

fs.writeFileSync(output, `${header}${body}`);
console.log(`Skrev ${path.relative(root, output)} (${files.length} migrationer)`);
