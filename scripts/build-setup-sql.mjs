// Slår ihop migrationerna till två filer för Supabase SQL Editor:
//   supabase/setup.sql   hela databasen, för ett nytt (tomt) projekt
//   supabase/update.sql  allt som tillkommit efter första versionen, för en
//                        databas som redan är igång (går att köra flera gånger)
//   node scripts/build-setup-sql.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');

// Migrationer från och med denna ingår i update.sql. De är skrivna så att
// de tål att köras flera gånger.
const FIRST_UPDATE = '20261201090000';

const files = fs
  .readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .sort();

function build(list, title, instructions) {
  const header = [
    '-- =====================================================================',
    `-- Royal Ottoman Society · ${title}`,
    '-- GENERERAD FIL – ändra i supabase/migrations och kör',
    '--   node scripts/build-setup-sql.mjs',
    ...instructions.map((line) => `-- ${line}`),
    '-- =====================================================================',
    '',
  ].join('\n');
  const body = list
    .map((file) => `\n-- >>> ${file}\n${fs.readFileSync(path.join(migrationsDir, file), 'utf8').trim()}\n`)
    .join('\n');
  return `${header}${body}`;
}

const outputs = [
  {
    file: path.join(root, 'supabase', 'setup.sql'),
    list: files,
    content: build(files, 'komplett databas', ['Klistra in allt i Supabase → SQL Editor → Run (en gång, på ett tomt projekt).']),
  },
  {
    file: path.join(root, 'supabase', 'update.sql'),
    list: files.filter((file) => file >= FIRST_UPDATE),
    content: build(
      files.filter((file) => file >= FIRST_UPDATE),
      'uppdatering (Community, bibliotek och AI)',
      [
        'För en databas som redan är igång (setup.sql kördes tidigare).',
        'Klistra in allt i Supabase → SQL Editor → Run. Säker att köra flera gånger.',
      ],
    ),
  },
];

for (const output of outputs) {
  fs.writeFileSync(output.file, output.content);
  console.log(`Skrev ${path.relative(root, output.file)} (${output.list.length} migrationer)`);
}
