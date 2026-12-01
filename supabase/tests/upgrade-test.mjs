// Simulerar en databas som sattes upp med första versionen (setup.sql före
// Community) och har data, och kör sedan update.sql ovanpå – två gånger.
//   cd supabase/tests && node upgrade-test.mjs
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = path.join(HERE, '..', 'migrations');
const DATA_DIR = path.join(os.tmpdir(), 'ros-db-upgrade-test');
const server = new EmbeddedPostgres({ databaseDir: DATA_DIR, initdbFlags: ['--encoding=UTF8', '--locale=C.UTF-8'], user: 'postgres', password: 'postgres', port: 54330, persistent: false });

let failed = 0;
const ok = (cond, name, extra = '') => {
  console.log(`  ${cond ? '✓' : '✗'} ${name} ${cond ? '' : extra}`);
  if (!cond) failed++;
};

fs.rmSync(DATA_DIR, { recursive: true, force: true });
await server.initialise();
await server.start();
await server.createDatabase('ros');
const db = new pg.Client({ host: 'localhost', port: 54330, user: 'postgres', password: 'postgres', database: 'ros' });
await db.connect();

try {
  await db.query(fs.readFileSync(path.join(HERE, 'supabase_stubs.sql'), 'utf8'));
  const v1 = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql') && f < '20261201090000').sort();
  for (const f of v1) await db.query(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  console.log(`• Första versionen (${v1.length} migrationer) med data`);

  const as = async (uid, sql, params = []) => {
    await db.query('begin');
    try {
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
      await db.query('set local role authenticated');
      const res = await db.query(sql, params);
      await db.query('commit');
      return res;
    } catch (e) {
      await db.query('rollback');
      throw e;
    }
  };
  const user = async (name) =>
    (await db.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [`${name}@x.se`, JSON.stringify({ username: name, display_name: name })])).rows[0].id;
  const admin = await user('abdifatah');
  const member = await user('mehmet');
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [admin]);
  const ros = (await as(admin, `select public.create_group('ROS', array[$1]::uuid[], '') as id`, [member])).rows[0].id;
  await as(admin, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'hej')`, [ros]);

  console.log('• update.sql två gånger');
  const update = fs.readFileSync(path.join(HERE, '..', 'update.sql'), 'utf8');
  await db.query(update);
  await db.query(update);
  ok(true, 'update.sql körs två gånger utan fel');

  const groups = await as(member, 'select * from public.list_community_groups()');
  ok(groups.rows.length === 0, 'den gamla gruppen "ROS" förblir privat');
  const inbox = await as(member, 'select title, last_message_preview from public.get_inbox()');
  ok(inbox.rows.some((r) => r.title === 'ROS' && r.last_message_preview === 'hej'), 'befintliga chattar finns kvar');
  const articles = await as(member, 'select count(*)::int n from public.articles');
  ok(articles.rows[0].n === 7, 'startartiklarna finns');
  const created = (await as(admin, 'select public.create_community_starter_pack() as n')).rows[0].n;
  ok(created === 25, `admin skapar startgrupperna i appen (${created})`);
  const visible = await as(member, 'select count(*)::int n, count(*) filter (where is_member)::int joined from public.list_community_groups()');
  ok(visible.rows[0].n === 25 && visible.rows[0].joined === 1, `medlemmen ser 25 grupper och är med i kanalen (${JSON.stringify(visible.rows[0])})`);
  const newcomer = await user('ayse');
  const auto = await as(newcomer, 'select count(*)::int n from public.list_community_groups() where is_member');
  ok(auto.rows[0].n === 1, 'nya medlemmar hamnar automatiskt i kanalen');
  const seed = fs.readFileSync(path.join(HERE, '..', 'seed_community.sql'), 'utf8');
  await db.query(seed);
  const after = await as(member, 'select count(*)::int n from public.list_community_groups()');
  ok(after.rows[0].n === 25, 'seed_community.sql efteråt skapar inga dubbletter');
} catch (e) {
  failed++;
  console.error('  ✗', e.message);
} finally {
  await db.end();
  await server.stop();
}
console.log(failed === 0 ? 'Uppgraderingen fungerar' : `${failed} fel`);
process.exit(failed === 0 ? 0 : 1);
