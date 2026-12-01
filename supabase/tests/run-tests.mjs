// Kör migrationerna mot en lokal Postgres med Supabase-stubbar och
// verifierar RLS, RPC-regler, triggers och realtidshändelser.
//   cd supabase/tests && npm install && npm test
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = process.argv[2] ?? path.join(HERE, '..', 'migrations');
const DATA_DIR = path.join(os.tmpdir(), 'ros-db-tests');
const pgServer = new EmbeddedPostgres({
  databaseDir: DATA_DIR,
  initdbFlags: ['--encoding=UTF8', '--locale=C.UTF-8'],
  user: 'postgres',
  password: 'postgres',
  port: 54329,
  persistent: false,
});

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, name, extra = '') {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(`${name} ${extra}`);
    console.log(`  ✗ ${name} ${extra}`);
  }
}

async function main() {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  await pgServer.initialise();
  await pgServer.start();
  await pgServer.createDatabase('ros');

  const admin = new pg.Client({ host: 'localhost', port: 54329, user: 'postgres', password: 'postgres', database: 'ros' });
  await admin.connect();

  console.log('• Stubbar och migrationer');
  await admin.query(fs.readFileSync(path.join(HERE, 'supabase_stubs.sql'), 'utf8'));
  const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    try {
      await admin.query(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
      ok(true, `migration ${f}`);
    } catch (e) {
      ok(false, `migration ${f}`, e.message);
      throw e;
    }
  }

  // Hjälpare: kör som inloggad användare i en transaktion.
  async function as(uid, sql, params = [], topic = null) {
    const c = admin;
    await c.query('begin');
    try {
      await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
      if (topic) await c.query(`select set_config('realtime.topic', $1, true)`, [topic]);
      await c.query(uid ? 'set local role authenticated' : 'set local role anon');
      const res = await c.query(sql, params);
      await c.query('commit');
      return res;
    } catch (e) {
      await c.query('rollback');
      throw e;
    }
  }
  async function fails(uid, sql, params = [], topic = null) {
    try {
      await as(uid, sql, params, topic);
      return null;
    } catch (e) {
      return e.message;
    }
  }
  async function newUser(username, display, extra = {}) {
    const r = await admin.query(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
      [`${username}@test.se`, JSON.stringify({ username, display_name: display, ...extra })],
    );
    return r.rows[0].id;
  }

  console.log('• Registrering och profiler');
  const A = await newUser('alice', 'Alice Admin');
  const B = await newUser('bob', 'Bob');
  const C = await newUser('cem', 'Cem');
  const D = await newUser('dilek', 'Dilek');
  const dup = await newUser('bob', 'Bob 2');
  const prof = await admin.query('select username from public.profiles where id = $1', [dup]);
  ok(prof.rows[0].username.startsWith('medlem_'), 'upptaget användarnamn får reservnamn');
  await admin.query(`update public.profiles set role = 'admin' where id = $1`, [A]);

  const anonProfiles = await fails(null, 'select * from public.profiles');
  ok(anonProfiles && anonProfiles.includes('permission denied'), 'anon kan inte läsa profiler');
  const settings = await as(null, 'select public.get_public_settings() as s');
  ok(settings.rows[0].s.require_invite === false, 'anon kan läsa publika inställningar');
  const avail = await as(null, `select public.username_available('bob') a, public.username_available('ny_person') b, public.username_available('X!') c`);
  ok(avail.rows[0].a === false && avail.rows[0].b === true && avail.rows[0].c === false, 'username_available');

  console.log('• Inbjudningskoder');
  await as(A, 'select public.update_app_settings(true, true)');
  const noInvite = await newUser('utan_kod', 'Utan kod').then(() => null).catch((e) => e.message);
  ok(noInvite && noInvite.includes('invalid_invite_code'), 'registrering utan kod nekas när kod krävs');
  const notStaffCode = await fails(B, 'select public.create_invite_code(1, 7, null)');
  ok(notStaffCode && notStaffCode.includes('not_allowed'), 'vanlig medlem kan inte skapa kod');
  const code = (await as(A, 'select public.create_invite_code(2, 7, $1) as c', ['test'])).rows[0].c;
  ok(/^[A-Z2-9]{10}$/.test(code), `kod genererad (${code})`);
  const check = await as(null, 'select public.check_invite_code($1) as ok', [code.toLowerCase()]);
  ok(check.rows[0].ok === true, 'check_invite_code (skiftlägesokänslig)');
  const E = await newUser('emre', 'Emre', { invite_code: code });
  const uses = await admin.query('select uses from public.invite_codes where code = $1', [code]);
  ok(E && uses.rows[0].uses === 1, 'registrering med kod räknar användning');
  await as(A, 'select public.update_app_settings(false, true)');

  console.log('• Privat chatt');
  const conv1 = (await as(A, 'select public.get_or_create_direct($1) as id', [B])).rows[0].id;
  const conv1b = (await as(B, 'select public.get_or_create_direct($1) as id', [A])).rows[0].id;
  ok(conv1 === conv1b, 'samma privata chatt från båda håll');
  const inboxBEmpty = await as(B, 'select * from public.get_inbox()');
  ok(inboxBEmpty.rows.filter((r) => r.conversation_id === conv1).length === 0, 'tom privat chatt visas inte i inkorgen');

  const msgId = '11111111-1111-4111-8111-111111111111';
  const ins = await as(A, `insert into public.messages (id, conversation_id, kind, body) values ($1, $2, 'text', 'Selam!') returning sender_id, created_at`, [msgId, conv1]);
  ok(ins.rows[0].sender_id === A, 'avsändare sätts av servern');
  const forged = await fails(A, `insert into public.messages (conversation_id, kind, body, sender_id) values ($1, 'text', 'fejk', $2)`, [conv1, B]);
  ok(forged && forged.includes('permission denied'), 'klienten kan inte sätta sender_id');
  const sys = await fails(A, `insert into public.messages (conversation_id, kind, body) values ($1, 'system', 'x')`, [conv1]);
  ok(sys && sys.includes('row-level security'), 'klienten kan inte skapa systemmeddelanden');

  const bSees = await as(B, 'select count(*)::int n from public.messages where conversation_id = $1', [conv1]);
  ok(bSees.rows[0].n === 1, 'mottagaren ser meddelandet');
  const cSees = await as(C, 'select count(*)::int n from public.messages where conversation_id = $1', [conv1]);
  ok(cSees.rows[0].n === 0, 'utomstående ser inget');
  const cInsert = await fails(C, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'hej')`, [conv1]);
  ok(cInsert && cInsert.includes('row-level security'), 'utomstående kan inte skriva');
  const cConv = await as(C, 'select * from public.get_conversation($1)', [conv1]);
  ok(cConv.rows.length === 0, 'get_conversation ger inget för utomstående');

  const inboxB = await as(B, 'select * from public.get_inbox()');
  const rowB = inboxB.rows.find((r) => r.conversation_id === conv1);
  ok(rowB && rowB.unread_count === 1 && rowB.other_user_id === A && rowB.last_message_preview === 'Selam!', 'inkorg: oläst, motpart och förhandsvisning');
  await as(B, 'select public.mark_read($1)', [conv1]);
  const inboxB2 = await as(B, 'select unread_count from public.get_inbox() where conversation_id = $1', [conv1]);
  ok(inboxB2.rows[0].unread_count === 0, 'mark_read nollställer olästa');

  const privateCols = await fails(B, 'select muted_until from public.conversation_members');
  ok(privateCols && privateCols.includes('permission denied'), 'andras personliga chattinställningar är dolda');
  await as(B, `update public.conversation_members set muted_until = now() + interval '1 day' where conversation_id = $1 and user_id = $2`, [conv1, B]);
  const muted = await as(B, 'select muted_until from public.get_inbox() where conversation_id = $1', [conv1]);
  ok(muted.rows[0].muted_until !== null, 'tysta chatt via kolumnbehörighet');
  const muteOther = await as(B, `update public.conversation_members set muted_until = now() where conversation_id = $1 and user_id = $2`, [conv1, A]);
  ok(muteOther.rowCount === 0, 'kan inte ändra andras medlemsinställningar');

  console.log('• Realtid');
  const rt = await admin.query(`select topic, event from realtime.messages order by id`);
  ok(rt.rows.some((r) => r.topic === `conversation:${conv1}` && r.event === 'INSERT'), 'INSERT sänds på samtalskanalen');
  ok(rt.rows.some((r) => r.topic === `user:${A}` && r.event === 'inbox') && rt.rows.some((r) => r.topic === `user:${B}` && r.event === 'inbox'), 'inkorgshändelser till båda');
  ok(rt.rows.some((r) => r.topic === `conversation:${conv1}` && r.event === 'read'), 'läskvitto sänds');
  const rtB = await as(B, 'select count(*)::int n from realtime.messages', [], `conversation:${conv1}`);
  ok(rtB.rows[0].n > 0, 'medlem får läsa samtalskanalen');
  const rtC = await as(C, 'select count(*)::int n from realtime.messages', [], `conversation:${conv1}`);
  ok(rtC.rows[0].n === 0, 'utomstående får inte läsa samtalskanalen');
  const rtCUser = await as(C, 'select count(*)::int n from realtime.messages', [], `user:${B}`);
  ok(rtCUser.rows[0].n === 0, 'ingen kan läsa någon annans inkorgskanal');
  const rtSendB = await fails(B, `insert into realtime.messages (topic, extension, event, payload) values ($1, 'broadcast', 'typing', '{}')`, [`conversation:${conv1}`], `conversation:${conv1}`);
  ok(rtSendB === null, 'medlem kan skicka "skriver…"');
  const rtSendC = await fails(C, `insert into realtime.messages (topic, extension, event, payload) values ($1, 'broadcast', 'typing', '{}')`, [`conversation:${conv1}`], `conversation:${conv1}`);
  ok(rtSendC && rtSendC.includes('row-level security'), 'utomstående kan inte skicka i kanalen');

  console.log('• Reaktioner, redigering, radering');
  const r1 = await as(B, `select public.toggle_reaction($1, '❤️') as e`, [msgId]);
  ok(r1.rows[0].e === '❤️', 'reaktion läggs till');
  const r2 = await as(B, `select public.toggle_reaction($1, '🌷') as e`, [msgId]);
  const rc = await admin.query('select emoji from public.message_reactions where message_id = $1', [msgId]);
  ok(r2.rows[0].e === '🌷' && rc.rows.length === 1 && rc.rows[0].emoji === '🌷', 'reaktion byts (en per person)');
  const r3 = await as(B, `select public.toggle_reaction($1, '🌷') as e`, [msgId]);
  ok(r3.rows[0].e === null, 'samma reaktion tas bort');
  const badEmoji = await fails(B, `select public.toggle_reaction($1, 'hej')`, [msgId]);
  ok(badEmoji && badEmoji.includes('invalid_input'), 'text som reaktion nekas');
  const cReact = await fails(C, `select public.toggle_reaction($1, '❤️')`, [msgId]);
  ok(cReact && cReact.includes('not_allowed'), 'utomstående kan inte reagera');

  await as(A, `select public.edit_message($1, 'Selam aleyküm!')`, [msgId]);
  const edited = await admin.query('select body, edited_at from public.messages where id = $1', [msgId]);
  ok(edited.rows[0].body === 'Selam aleyküm!' && edited.rows[0].edited_at, 'avsändaren kan redigera');
  const bEdit = await fails(B, `select public.edit_message($1, 'hack')`, [msgId]);
  ok(bEdit && bEdit.includes('not_allowed'), 'andra kan inte redigera');
  const bDel = await fails(B, 'select public.delete_message($1)', [msgId]);
  ok(bDel && bDel.includes('not_allowed'), 'andra kan inte radera i privat chatt');
  await as(A, 'select public.delete_message($1)', [msgId]);
  const deleted = await admin.query('select body, deleted_at from public.messages where id = $1', [msgId]);
  ok(deleted.rows[0].body === '' && deleted.rows[0].deleted_at, 'radera för alla');
  const prevDeleted = await admin.query('select last_message_kind from public.conversations where id = $1', [conv1]);
  ok(prevDeleted.rows[0].last_message_kind === 'deleted', 'förhandsvisning visar raderat');

  console.log('• Blockering');
  await as(B, 'insert into public.user_blocks (blocked_id) values ($1)', [A]);
  const blockedSend = await fails(A, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'hallå?')`, [conv1]);
  ok(blockedSend && blockedSend.includes('row-level security'), 'blockerad kan inte skriva privat');
  const seeBlocks = await as(A, 'select count(*)::int n from public.user_blocks');
  ok(seeBlocks.rows[0].n === 0, 'man ser inte vem som blockerat en');

  console.log('• Grupper');
  const g = (await as(A, `select public.create_group('Osmanska vänner', $1::uuid[], 'Historia och kultur') as id`, [[B, C]])).rows[0].id;
  const gm = await admin.query('select user_id, role from public.conversation_members where conversation_id = $1 order by role', [g]);
  ok(gm.rows.length === 2 && gm.rows.some((r) => r.user_id === A && r.role === 'admin') && !gm.rows.some((r) => r.user_id === B), 'grupp skapad, den som blockerat skaparen läggs inte till');
  const gc = await admin.query('select member_count, last_message_kind from public.conversations where id = $1', [g]);
  ok(gc.rows[0].member_count === 2 && gc.rows[0].last_message_kind === 'system', 'medlemsantal och systemmeddelande');
  const cRole = await fails(C, `select public.set_member_role($1, $2, 'admin')`, [g, C]);
  ok(cRole && cRole.includes('not_allowed'), 'vanlig medlem kan inte ändra roller');
  const added = await as(A, 'select public.add_group_members($1, $2::uuid[]) as n', [g, [D, E]]);
  ok(added.rows[0].n === 2, 'admin lägger till medlemmar');
  const addedMeta = await admin.query(`select meta from public.messages where conversation_id = $1 and body = 'members_added'`, [g]);
  ok(addedMeta.rows[0].meta.actor_name === 'Alice Admin' && addedMeta.rows[0].meta.target_names.length === 2, 'systemmeddelanden sparar namn');
  await as(A, `select public.update_group($1, 'Osmanska vänner ✦', 'Ny beskrivning', null)`, [g]);
  const titleMsg = await admin.query(`select count(*)::int n from public.messages where conversation_id = $1 and body = 'title_changed'`, [g]);
  ok(titleMsg.rows[0].n === 1, 'namnbyte ger systemmeddelande');
  const badAvatar = await fails(A, `select public.update_group($1, 'X', '', 'groups/fel/bild.jpg')`, [g]);
  ok(badAvatar && badAvatar.includes('invalid_input'), 'gruppbild måste ligga i gruppens mapp');
  await as(A, 'select public.remove_group_member($1, $2)', [g, C]);
  const cAfter = await as(C, 'select count(*)::int n from public.messages where conversation_id = $1', [g]);
  ok(cAfter.rows[0].n === 0, 'borttagen medlem ser inte längre gruppen');
  const lastAdmin = await fails(A, `select public.set_member_role($1, $2, 'member')`, [g, A]);
  ok(lastAdmin && lastAdmin.includes('last_admin'), 'sista admin kan inte degraderas');
  await as(A, 'select public.leave_conversation($1)', [g]);
  const newAdmin = await admin.query(`select count(*)::int n from public.conversation_members where conversation_id = $1 and role = 'admin'`, [g]);
  ok(newAdmin.rows[0].n === 1, 'ny admin utses när sista admin lämnar');
  const groupDelete = await fails(D, 'select public.delete_message(id) from public.messages where conversation_id = $1 and kind = \'system\' limit 1', [g]);
  ok(groupDelete && groupDelete.includes('not_allowed'), 'systemmeddelanden kan inte raderas');

  console.log('• Spamspärr');
  let rateErr = null;
  for (let i = 0; i < 21; i++) {
    const e = await fails(D, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', $2)`, [g, `m${i}`]);
    if (e) { rateErr = e; break; }
  }
  ok(rateErr && rateErr.includes('rate_limited'), 'max 20 meddelanden per 10 sekunder');

  console.log('• Lagring');
  const objOk = await fails(E, `insert into storage.objects (bucket_id, name) values ('chat-media', $1)`, [`${g}/${E}/a.jpg`]);
  ok(objOk === null, 'medlem kan ladda upp i sin mapp');
  const objWrong = await fails(E, `insert into storage.objects (bucket_id, name) values ('chat-media', $1)`, [`${g}/${D}/a.jpg`]);
  ok(objWrong && objWrong.includes('row-level security'), 'kan inte ladda upp i någon annans mapp');
  const objOutsider = await as(C, `select count(*)::int n from storage.objects where bucket_id = 'chat-media'`);
  ok(objOutsider.rows[0].n === 0, 'utomstående kan inte läsa chattbilder');
  const avatarOk = await fails(C, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${C}/me.jpg`]);
  const avatarBad = await fails(C, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${D}/me.jpg`]);
  ok(avatarOk === null && avatarBad, 'profilbild bara i egen mapp');
  const groupAvatar = await fails(C, `insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`groups/${g}/x.jpg`]);
  ok(groupAvatar && groupAvatar.includes('row-level security'), 'icke-admin kan inte byta gruppbild');

  console.log('• Profil och kolumnbehörighet');
  const roleHack = await fails(C, `update public.profiles set role = 'admin' where id = $1`, [C]);
  ok(roleHack && roleHack.includes('permission denied'), 'kan inte göra sig själv till admin');
  await as(C, `update public.profiles set display_name = 'Cem Bey', bio = 'Historienörd' where id = $1`, [C]);
  const cName = await admin.query('select display_name from public.profiles where id = $1', [C]);
  ok(cName.rows[0].display_name === 'Cem Bey', 'uppdatera egen profil');
  const otherProfile = await as(C, `update public.profiles set bio = 'hack' where id = $1`, [D]);
  ok(otherProfile.rowCount === 0, 'kan inte ändra andras profil');
  await as(C, `update public.profiles set show_last_seen = false where id = $1`, [C]);
  await as(C, 'select public.touch_presence()');
  const presence = await as(D, 'select count(*)::int n from public.user_presence where user_id = $1', [C]);
  ok(presence.rows[0].n === 0, 'dold "senast aktiv" respekteras');

  console.log('• Sök');
  const s1 = await as(A, `select username from public.search_members('bo', 10, 0)`);
  ok(s1.rows.length >= 1 && s1.rows[0].username === 'bob', 'sök på användarnamn');
  const s2 = await as(A, `select count(*)::int n from public.search_members('_', 10, 0)`);
  const underscoreUsers = await admin.query(`select count(*)::int n from public.profiles where username like '%\\_%' and id <> $1 and banned_at is null`, [A]);
  ok(s2.rows[0].n === underscoreUsers.rows[0].n, 'understreck tolkas bokstavligt');

  console.log('• Kahvehane');
  const post = (await as(C, `insert into public.posts (body) values ('Topkapı i vinterljus') returning id, author_id`)).rows[0];
  ok(post.author_id === C, 'inlägg publiceras med rätt författare');
  const liked = await as(D, 'select public.toggle_post_like($1) as l', [post.id]);
  ok(liked.rows[0].l === true, 'gilla');
  const feedD = await as(D, 'select like_count, liked_by_me from public.get_feed(null, 10) where id = $1', [post.id]);
  ok(feedD.rows[0].like_count === 1 && feedD.rows[0].liked_by_me === true, 'flödet visar gilla-markering');
  const comment = (await as(D, `insert into public.post_comments (post_id, body) values ($1, 'Vackert!') returning id`, [post.id])).rows[0];
  const cc = await admin.query('select comment_count from public.posts where id = $1', [post.id]);
  ok(cc.rows[0].comment_count === 1, 'kommentarsräknare');
  await as(C, 'select public.delete_comment($1)', [comment.id]);
  const cc2 = await admin.query('select comment_count from public.posts where id = $1', [post.id]);
  ok(cc2.rows[0].comment_count === 0, 'inläggets författare kan radera kommentar');
  const dDelete = await fails(D, 'select public.delete_post($1)', [post.id]);
  ok(dDelete && dDelete.includes('not_allowed'), 'andra kan inte radera inlägg');
  const badImage = await fails(D, `insert into public.posts (body, image_path) values ('x', $1)`, [`${C}/stulen.jpg`]);
  ok(badImage && badImage.includes('row-level security'), 'inlägg kan inte peka på andras bilder');

  console.log('• Rapporter och moderering');
  const rep = await as(D, `select public.submit_report('spam', 'test', null, null, $1, null) as id`, [post.id]);
  ok(!!rep.rows[0].id, 'rapport skickas');
  const repSnap = await admin.query('select target_user_id, snapshot from public.reports where id = $1', [rep.rows[0].id]);
  ok(repSnap.rows[0].target_user_id === C && repSnap.rows[0].snapshot.includes('Topkapı'), 'rapport sparar mål och innehåll');
  const cReports = await as(C, 'select count(*)::int n from public.reports');
  ok(cReports.rows[0].n === 0, 'den rapporterade ser inte rapporten');
  const aReports = await as(A, 'select count(*)::int n from public.reports');
  ok(aReports.rows[0].n === 1, 'admin ser rapporten');
  await as(A, `select public.resolve_report($1, 'resolved')`, [rep.rows[0].id]);
  const stats = await as(A, 'select public.get_admin_stats() s');
  ok(stats.rows[0].s.open_reports === 0 && stats.rows[0].s.members >= 5, 'adminstatistik');
  const memberStats = await fails(D, 'select public.get_admin_stats()');
  ok(memberStats && memberStats.includes('not_allowed'), 'statistik bara för personal');

  await as(A, 'select public.set_user_banned($1, true)', [C]);
  const bannedPost = await fails(C, `insert into public.posts (body) values ('jag är avstängd')`);
  ok(bannedPost && bannedPost.includes('row-level security'), 'avstängd kan inte publicera');
  const bannedDirect = await fails(C, 'select public.get_or_create_direct($1)', [D]);
  ok(bannedDirect && bannedDirect.includes('banned'), 'avstängd kan inte starta chattar');
  const banAdmin = await fails(D, 'select public.set_user_banned($1, true)', [A]);
  ok(banAdmin && banAdmin.includes('not_allowed'), 'medlem kan inte stänga av');

  console.log('• Dölj och återuppta privat chatt');
  const conv2 = (await as(D, 'select public.get_or_create_direct($1) as id', [E])).rows[0].id;
  await admin.query(`delete from public.messages where sender_id = $1 and kind = 'text'`, [D]); // nollställ spamspärren för testet
  await as(D, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'Hej Emre')`, [conv2]);
  await as(E, 'select public.leave_conversation($1)', [conv2]);
  const hidden = await as(E, 'select count(*)::int n from public.get_inbox() where conversation_id = $1', [conv2]);
  ok(hidden.rows[0].n === 0, 'raderad chatt döljs');
  await new Promise((r) => setTimeout(r, 20));
  await as(D, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'Är du där?')`, [conv2]);
  const back = await as(E, 'select unread_count from public.get_inbox() where conversation_id = $1', [conv2]);
  ok(back.rows.length === 1 && back.rows[0].unread_count === 1, 'chatten kommer tillbaka med bara nya meddelanden olästa');

  console.log('• Community: offentliga grupper och kanaler');
  const notStaffCommunity = await fails(B, `select public.create_community_group('Hemlig', '', false, false)`);
  ok(notStaffCommunity && notStaffCommunity.includes('not_allowed'), 'vanlig medlem kan inte skapa community-grupp');
  const swe = (await as(A, `select public.create_community_group('SWE 🇸🇪 Sverige', 'Svenska medlemmar') as id`)).rows[0].id;
  const list1 = await as(B, 'select conversation_id, is_member, member_count, last_message_preview from public.list_community_groups()');
  const sweRow = list1.rows.find((r) => r.conversation_id === swe);
  ok(sweRow && sweRow.is_member === false && sweRow.member_count === 1 && sweRow.last_message_preview === null, 'ser offentlig grupp utan förhandsvisning innan man gått med');
  const privateListed = list1.rows.some((r) => r.conversation_id === g);
  ok(!privateListed, 'privata grupper syns inte i communityn');
  const peek = await as(B, 'select count(*)::int n from public.messages where conversation_id = $1', [swe]);
  ok(peek.rows[0].n === 0, 'kan inte läsa meddelanden innan man gått med');
  await as(B, 'select public.join_community_group($1)', [swe]);
  await as(B, 'select public.join_community_group($1)', [swe]);
  const sweCount = await admin.query('select member_count from public.conversations where id = $1', [swe]);
  ok(sweCount.rows[0].member_count === 2, 'gå med två gånger ger ändå en medlem');
  const joinedMsg = await admin.query(`select meta->>'type' t, meta->>'actor_name' a from public.messages where conversation_id = $1 and kind = 'system' order by created_at desc limit 1`, [swe]);
  ok(joinedMsg.rows[0].t === 'member_joined' && joinedMsg.rows[0].a === 'Bob', 'systemrad när någon går med');
  const bobPost = await fails(B, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'Hej Sverige!')`, [swe]);
  ok(bobPost === null, 'medlem kan skriva i vanlig community-grupp');
  const bannedJoin = await fails(C, 'select public.join_community_group($1)', [swe]);
  ok(bannedJoin && bannedJoin.includes('banned'), 'avstängd medlem kan inte gå med');
  const privateJoin = await fails(E, 'select public.join_community_group($1)', [g]);
  ok(privateJoin && privateJoin.includes('not_found'), 'kan inte gå med i privat grupp');
  const bannedList = await as(C, 'select count(*)::int n from public.list_community_groups()');
  ok(bannedList.rows[0].n === 0, 'avstängd ser inga community-grupper');

  const news = (await as(A, `select public.create_community_group('📣 Announcements', 'Nyheter', true, true) as id`)).rows[0].id;
  const newsMembers = await admin.query(`select count(*)::int n from public.conversation_members where conversation_id = $1`, [news]);
  const activeProfiles = await admin.query(`select count(*)::int n from public.profiles where banned_at is null`);
  ok(newsMembers.rows[0].n === activeProfiles.rows[0].n, 'kanal med auto_join får alla aktiva medlemmar');
  const memberWrites = await fails(B, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'Får jag skriva?')`, [news]);
  ok(memberWrites && memberWrites.includes('row-level security'), 'vanlig medlem kan inte skriva i kanal');
  const adminWrites = await fails(A, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'Välkomna!')`, [news]);
  ok(adminWrites === null, 'administratör kan skriva i kanal');
  const reacts = await fails(B, `select public.toggle_reaction(id, '🌷') from public.messages where conversation_id = $1 and kind = 'text' limit 1`, [news]);
  ok(reacts === null, 'medlem kan reagera i kanal', reacts ?? '');
  const F = await newUser('fatma', 'Fatma');
  const fMember = await admin.query(`select role from public.conversation_members where conversation_id = $1 and user_id = $2`, [news, F]);
  ok(fMember.rows.length === 1 && fMember.rows[0].role === 'member', 'ny medlem går automatiskt med i kanalen');
  const listNews = await as(F, 'select conversation_id, admins_only, is_member from public.list_community_groups()');
  ok(listNews.rows[0].conversation_id === news && listNews.rows[0].admins_only === true && listNews.rows[0].is_member === true, 'kanaler listas först');

  const notStaffSettings = await fails(B, 'select public.update_community_settings($1, false, false, false, 0)', [swe]);
  ok(notStaffSettings && notStaffSettings.includes('not_allowed'), 'vanlig medlem kan inte ändra community-inställningar');
  await as(A, 'select public.update_community_settings($1, true, true, false, 5)', [g]);
  const gSettings = await admin.query('select is_public, admins_only, sort_order from public.conversations where id = $1', [g]);
  ok(gSettings.rows[0].is_public === true && gSettings.rows[0].admins_only === true && gSettings.rows[0].sort_order === 5, 'personal kan göra en grupp offentlig och till kanal');
  await as(A, 'select public.update_community_settings($1, false, false, false, 0)', [g]);
  const directPublic = await fails(A, 'select public.update_community_settings($1, true, false, false, 0)', [conv1]);
  ok(directPublic && directPublic.includes('not_found'), 'privata chattar kan inte bli offentliga');
  const shape = await fails(null, `select 1`).then(() => admin.query(`update public.conversations set is_public = true where id = $1`, [conv1]).then(() => null).catch((e) => e.message));
  ok(shape && shape.includes('conversations_community_shape'), 'databasen tillåter inte offentliga direktchattar');

  console.log('• Startpaket för community (seed_community.sql)');
  const seedSql = fs.readFileSync(path.join(HERE, '..', 'seed_community.sql'), 'utf8');
  const before = (await admin.query('select count(*)::int n from public.conversations where is_public')).rows[0].n;
  await admin.query(seedSql);
  const afterSeed = (await admin.query('select count(*)::int n from public.conversations where is_public')).rows[0].n;
  await admin.query(seedSql);
  const afterTwice = (await admin.query('select count(*)::int n from public.conversations where is_public')).rows[0].n;
  // '📣 Announcements' finns redan från testet ovan och hoppas över, så 24 nya.
  ok(afterSeed - before === 24 && afterTwice === afterSeed, `startpaketet skapar saknade grupper en gång (${afterSeed - before})`);
  const seededNews = await admin.query(`select c.member_count, c.admins_only from public.conversations c where c.title = '📣 Announcements' and c.auto_join`);
  ok(seededNews.rows.length === 1 && seededNews.rows[0].admins_only && seededNews.rows[0].member_count === activeProfiles.rows[0].n + 1, 'startpaketets kanal har alla aktiva medlemmar');

  const sweSystem = await admin.query(
    `select count(*)::int n from public.messages m join public.conversations c on c.id = m.conversation_id
      where c.title = 'SWE 🇸🇪 - Royal Ottoman Society Sweden' and m.kind = 'system'`,
  );
  ok(sweSystem.rows[0].n === 1, 'startpaketets grupper får "group created"');

  console.log('• Startpaket i appen och siffror');
  const packDenied = await fails(B, 'select public.create_community_starter_pack()');
  ok(packDenied && packDenied.includes('not_allowed'), 'vanlig medlem kan inte skapa startpaketet');
  const packAgain = await as(A, 'select public.create_community_starter_pack() as n');
  ok(packAgain.rows[0].n === 0, 'startpaketet skapar inget när allt redan finns');
  const packInternal = await fails(A, 'select public.community_starter_pack_for($1)', [A]);
  ok(packInternal && packInternal.includes('permission denied'), 'den interna startpaket-funktionen är stängd');
  const expected = await admin.query(
    `select (select count(*)::int from public.profiles where banned_at is null) m,
            (select count(*)::int from public.conversations where kind = 'group' and is_public) g`,
  );
  const communityStats = await as(B, 'select * from public.get_community_stats()');
  ok(
    communityStats.rows.length === 1 && communityStats.rows[0].members === expected.rows[0].m && communityStats.rows[0].groups === expected.rows[0].g,
    `get_community_stats (${JSON.stringify(communityStats.rows[0])})`,
  );
  const statsBanned = await as(C, 'select * from public.get_community_stats()');
  ok(statsBanned.rows.length === 0, 'avstängda får inga siffror');
  const statsAnon = await fails(null, 'select * from public.get_community_stats()');
  ok(statsAnon && statsAnon.includes('permission denied'), 'anon kan inte läsa siffrorna');

  console.log('• Bibliotek');
  const starterArticles = await as(B, 'select count(*)::int n from public.articles');
  ok(starterArticles.rows[0].n === 7, `medlemmar ser startartiklarna (${starterArticles.rows[0].n})`);
  const anonArticles = await fails(null, 'select * from public.articles');
  ok(anonArticles && anonArticles.includes('permission denied'), 'anon kan inte läsa artiklar');
  const memberWrite = await fails(B, `insert into public.articles (title, body) values ('Min artikel', 'Text')`);
  ok(memberWrite && memberWrite.includes('row-level security'), 'vanlig medlem kan inte skriva artiklar');
  const article = (
    await as(A, `insert into public.articles (title, summary, body, category) values ('Ottoman calligraphy', 'Kort', 'Om kalligrafi', 'culture') returning id, author_id`)
  ).rows[0];
  ok(article.author_id === A, 'admin skriver en artikel och står som författare');
  const forgedAuthor = await fails(A, `insert into public.articles (title, body, author_id) values ('Fejk', 'x', $1)`, [B]);
  ok(forgedAuthor && forgedAuthor.includes('permission denied'), 'författaren går inte att förfalska');
  const badCategory = await fails(A, `insert into public.articles (title, body, category) values ('Fel kategori', 'x', 'gossip')`);
  ok(badCategory && badCategory.includes('articles_category_check'), 'okänd kategori nekas');
  const memberEdit = await as(B, `update public.articles set title = 'Hackad' where id = $1 returning id`, [article.id]);
  ok(memberEdit.rows.length === 0, 'vanlig medlem kan inte ändra artiklar');
  await as(A, 'update public.articles set published = false where id = $1', [article.id]);
  const hiddenForMember = await as(B, 'select count(*)::int n from public.articles where id = $1', [article.id]);
  const visibleForStaff = await as(A, 'select count(*)::int n from public.articles where id = $1', [article.id]);
  ok(hiddenForMember.rows[0].n === 0 && visibleForStaff.rows[0].n === 1, 'utkast syns bara för personalen');
  const bannedArticles = await as(C, 'select count(*)::int n from public.articles');
  ok(bannedArticles.rows[0].n === 0, 'avstängda ser inga artiklar');
  const memberDelete = await as(B, 'delete from public.articles where id = $1 returning id', [article.id]);
  ok(memberDelete.rows.length === 0, 'vanlig medlem kan inte radera artiklar');
  const staffDelete = await as(A, 'delete from public.articles where id = $1 returning id', [article.id]);
  ok(staffDelete.rows.length === 1, 'admin raderar artikeln');

  console.log('• AI-chattar');
  const chatB1 = (await admin.query(`insert into public.ai_conversations (user_id, title, updated_at) values ($1, 'Vem var Sinan?', now() - interval '1 hour') returning id`, [B])).rows[0].id;
  const chatB2 = (await admin.query(`insert into public.ai_conversations (user_id, title) values ($1, '') returning id`, [B])).rows[0].id;
  await admin.query(
    `insert into public.ai_messages (conversation_id, user_id, role, content, created_at) values
       ($1, $2, 'user', 'Vem var Sinan?', now() - interval '61 minutes'),
       ($1, $2, 'assistant', 'En **arkitekt** under 1500-talet.', now() - interval '60 minutes')`,
    [chatB1, B],
  );
  const imageMsg = await admin
    .query(`insert into public.ai_messages (conversation_id, user_id, role, content, image_path) values ($1, $2, 'user', '', $3)`, [chatB2, B, `${B}/bild.jpg`])
    .then(() => null)
    .catch((e) => e.message);
  ok(imageMsg === null, 'en fråga med bild får sakna text');
  const emptyMsg = await admin
    .query(`insert into public.ai_messages (conversation_id, user_id, role, content) values ($1, $2, 'user', '')`, [chatB2, B])
    .then(() => null)
    .catch((e) => e.message);
  ok(emptyMsg && emptyMsg.includes('ai_messages_content_length'), 'utan bild måste frågan ha text');
  const foreignImage = await admin
    .query(`insert into public.ai_messages (conversation_id, user_id, role, content, image_path) values ($1, $2, 'user', 'x', $3)`, [chatB2, B, `${E}/bild.jpg`])
    .then(() => null)
    .catch((e) => e.message);
  ok(foreignImage && foreignImage.includes('ai_messages_image_path_check'), 'bilden måste ligga i avsändarens mapp');
  await admin.query(`insert into public.ai_messages (conversation_id, user_id, role, content) values ($1, $2, 'assistant', 'Det är Süleymaniye-moskén.')`, [chatB2, B]);

  const listB = await as(B, 'select * from public.list_ai_conversations()');
  ok(listB.rows.length === 2 && listB.rows[0].id === chatB2, 'medlemmen ser sina chattar, senaste först');
  ok(listB.rows[0].has_image === true && listB.rows[1].has_image === false, 'listan visar vilka chattar som har bild');
  ok(listB.rows[1].preview.startsWith('En **arkitekt**') && listB.rows[1].preview_role === 'assistant', 'listan visar senaste meddelandet');
  const listE = await as(E, 'select * from public.list_ai_conversations()');
  ok(listE.rows.length === 0, 'andra ser inte chattarna i listan');
  const otherChats = await as(E, 'select count(*)::int n from public.ai_conversations');
  const otherMsgs = await as(E, 'select count(*)::int n from public.ai_messages');
  ok(otherChats.rows[0].n === 0 && otherMsgs.rows[0].n === 0, 'andra kan inte läsa chattar eller meddelanden');
  const ownMsgs = await as(B, 'select count(*)::int n from public.ai_messages where conversation_id = $1', [chatB1]);
  ok(ownMsgs.rows[0].n === 2, 'medlemmen läser sin chatt');
  const forgedAi = await fails(B, `insert into public.ai_messages (conversation_id, user_id, role, content) values ($1, $2, 'assistant', 'Fejksvar')`, [chatB1, B]);
  ok(forgedAi && forgedAi.includes('permission denied'), 'klienten kan inte skriva AI-svar själv');
  const forgedChat = await fails(B, `insert into public.ai_conversations (user_id, title) values ($1, 'x')`, [B]);
  ok(forgedChat && forgedChat.includes('permission denied'), 'klienten kan inte skapa chattar själv');
  const renameChat = await fails(B, `update public.ai_conversations set title = 'x' where id = $1`, [chatB1]);
  ok(renameChat && renameChat.includes('permission denied'), 'klienten kan inte ändra chattar');
  const otherDelete = await as(E, 'delete from public.ai_conversations returning id');
  ok(otherDelete.rows.length === 0, 'andra kan inte radera chattarna');
  const ownDelete = await as(B, 'delete from public.ai_conversations where id = $1 returning id', [chatB1]);
  const cascade = await admin.query('select count(*)::int n from public.ai_messages where conversation_id = $1', [chatB1]);
  ok(ownDelete.rows.length === 1 && cascade.rows[0].n === 0, 'medlemmen raderar en chatt med alla meddelanden');
  const anonAi = await fails(null, 'select * from public.ai_messages');
  const anonChats = await fails(null, 'select * from public.ai_conversations');
  const anonList = await fails(null, 'select * from public.list_ai_conversations()');
  ok(
    [anonAi, anonChats, anonList].every((e) => e && e.includes('permission denied')),
    'anon kan inte läsa AI-chattar',
  );

  console.log('• Bilder till AI:n');
  const aiUpload = await fails(B, `insert into storage.objects (bucket_id, name) values ('ai-media', $1)`, [`${B}/fraga.jpg`]);
  ok(aiUpload === null, 'medlemmen laddar upp i sin egen mapp');
  const aiUploadOther = await fails(B, `insert into storage.objects (bucket_id, name) values ('ai-media', $1)`, [`${E}/fraga.jpg`]);
  ok(aiUploadOther && aiUploadOther.includes('row-level security'), 'inte i någon annans mapp');
  const aiUploadBanned = await fails(C, `insert into storage.objects (bucket_id, name) values ('ai-media', $1)`, [`${C}/fraga.jpg`]);
  ok(aiUploadBanned && aiUploadBanned.includes('row-level security'), 'avstängd kan inte ladda upp bilder');
  const aiRead = await as(B, `select count(*)::int n from storage.objects where bucket_id = 'ai-media'`);
  const aiReadOther = await as(E, `select count(*)::int n from storage.objects where bucket_id = 'ai-media'`);
  ok(aiRead.rows[0].n === 1 && aiReadOther.rows[0].n === 0, 'bara ägaren ser bilderna');
  const aiDeleteOther = await as(E, `delete from storage.objects where bucket_id = 'ai-media' returning name`);
  ok(aiDeleteOther.rows.length === 0, 'andra kan inte radera bilderna');
  const aiDelete = await as(B, `delete from storage.objects where bucket_id = 'ai-media' returning name`);
  ok(aiDelete.rows.length === 1, 'ägaren raderar sina bilder');
  const aiBucket = await admin.query(`select public from storage.buckets where id = 'ai-media'`);
  ok(aiBucket.rows[0]?.public === false, 'ai-media är privat');

  console.log('• Uppdateringen går att köra igen');
  for (const f of ['20261201090000_community.sql', '20261201190000_library_ai.sql', '20261201210000_ai_chats.sql']) {
    const again = await admin.query(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')).then(() => null).catch((e) => e.message);
    ok(again === null, `${f} körs en gång till utan fel`, again ?? '');
  }
  const articlesAfterRerun = await admin.query('select count(*)::int n from public.articles');
  ok(articlesAfterRerun.rows[0].n === 7, 'inga dubbletter av startartiklarna');

  console.log('• Push-tokens');
  await as(D, `select public.register_push_token('ExponentPushToken[abcdefghij]', 'ios')`);
  await as(E, `select public.register_push_token('ExponentPushToken[abcdefghij]', 'ios')`);
  const tok = await admin.query(`select user_id from public.push_tokens`);
  ok(tok.rows.length === 1 && tok.rows[0].user_id === E, 'token flyttas till senaste kontot');
  const tokSee = await as(D, 'select count(*)::int n from public.push_tokens');
  ok(tokSee.rows[0].n === 0, 'ser bara egna tokens');

  console.log('• Push-mottagare');
  const pm = (await as(D, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'Push-test') returning id`, [conv2])).rows[0].id;
  const svc = async (sql, params) => {
    await admin.query('begin');
    try {
      await admin.query('set local role service_role');
      const r = await admin.query(sql, params);
      await admin.query('commit');
      return r;
    } catch (e) { await admin.query('rollback'); throw e; }
  };
  const targets = await svc('select * from public.get_push_targets($1)', [pm]);
  ok(targets.rows.length === 1 && targets.rows[0].user_id === E && targets.rows[0].sender_name === 'Dilek', 'push går till mottagaren, inte avsändaren');
  await as(E, `update public.conversation_members set muted_until = now() + interval '1 hour' where conversation_id = $1 and user_id = $2`, [conv2, E]);
  const mutedTargets = await svc('select * from public.get_push_targets($1)', [pm]);
  ok(mutedTargets.rows.length === 0, 'tystad chatt ger ingen push');
  const pushAuth = await fails(E, 'select * from public.get_push_targets($1)', [pm]);
  ok(pushAuth && pushAuth.includes('permission denied'), 'klienter kan inte anropa get_push_targets');

  console.log('• Kontoradering (kaskad)');
  await admin.query('delete from auth.users where id = $1', [D]);
  const orphan = await admin.query('select count(*)::int n from public.messages where sender_id is null and kind = \'text\'');
  ok(orphan.rows[0].n > 0, 'meddelanden finns kvar som "raderat konto"');
  const eInbox = await as(E, 'select other_user_id from public.get_inbox() where conversation_id = $1', [conv2]);
  ok(eInbox.rows.length === 1 && eInbox.rows[0].other_user_id === null, 'motparten visas som raderat konto');
  const eSend = await fails(E, `insert into public.messages (conversation_id, kind, body) values ($1, 'text', 'hallå')`, [conv2]);
  ok(eSend && eSend.includes('row-level security'), 'kan inte skriva till raderat konto');

  await admin.end();
  await pgServer.stop();

  console.log(`\n${passed} godkända, ${failed} misslyckade`);
  if (failed) {
    console.log(failures.join('\n'));
    process.exit(1);
  }
}

main().catch(async (e) => {
  console.error(e);
  try { await pgServer.stop(); } catch {}
  process.exit(1);
});
