// File created: 2026-11-19T10:50:00-05:00 (EST)
// Purpose: 3-strikes scanner watchdog for the decouvertquatrieme.online zone.
//
// Cloudflare cannot "ban after N attempts, permanently" on its own: a custom
// rule has no memory, and a rate-limiting rule on Free/Pro only blocks for a
// fixed short window (Free: 10s). So this script does the counting and writes
// offenders into an account IP List that never expires. Enforcement is one
// static WAF custom rule, which the `setup` command creates:
//
//     (ip.src in $duo_scanner_ips and not cf.client.bot)  ->  Block
//
// Strikes are requests counted per client IP over a window. An IP is banned when
// it requests at least MIN_DISTINCT distinct paths, or MIN_TOTAL requests in
// total (brute force on one path). Status is deliberately NOT part of the
// signal: on a wildcard host the origin answers 200 with the same page for
// every path, so a scanner can probe 88 paths and be "successful" 85 times.
// Path diversity is what catches it. Verified bots pass through the rule
// regardless of the list, and an allow list covers you, her, and anything else.
//
// Usage (CF_* keys are read from .env, so no export is needed):
//   node scripts/scanner-watchdog.mjs sweep --apply
//   node scripts/scanner-watchdog.mjs replay <log.csv>      # offline, no token
//   node scripts/scanner-watchdog.mjs list | bans
//   node scripts/scanner-watchdog.mjs add 1.2.3.4 --apply
//   node scripts/scanner-watchdog.mjs remove 1.2.3.4 --apply
//   node scripts/scanner-watchdog.mjs allow 1.2.3.4 --apply
//   node scripts/scanner-watchdog.mjs allow-me --apply
//   node scripts/scanner-watchdog.mjs setup [--apply]
//
// Without --apply, write commands print what they would do. `replay` needs no
// token at all and is the way to tune thresholds against real logs before
// trusting it.
//
// Run it from cron every 5 minutes, e.g.:
//   */5 * * * * cd /srv/duo2 && /usr/bin/node scripts/scanner-watchdog.mjs sweep --apply >> data/watchdog.log 2>&1
//
// CF_API_TOKEN needs: Account Filter Lists:Edit, Zone WAF:Edit, Zone Analytics:Read.
// WATCHDOG_WINDOW_MIN overrides the 15 minute look-back (useful when replaying
// or after an outage).

// Known gap: decouvert-quatrieme.pages.dev is a different zone, so the rule
// cannot touch it. Give the Pages project a custom domain under this zone for
// the list to cover it too.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const API = 'https://api.cloudflare.com/client/v4';
const GQL = 'https://api.cloudflare.com/client/v4/graphql';

// --- tuning ----------------------------------------------------------------

const STATE = resolve(process.cwd(), 'data/watchdog-state.json');

const WINDOW_MIN = Number(process.env.WATCHDOG_WINDOW_MIN ?? 15); // look-back window for one sweep
const MIN_DISTINCT = 3; // distinct host+path requests that trip a ban
const MIN_TOTAL = 10; // ...or this many hits on a single path
const LIST_LIMIT = 9500; // stop short of the 10,000 item cap
const RULE_NAME = 'Watchdog: banned scanner IPs';
const LIST_NAME = 'duo_scanner_ips';
const LIST_KIND = 'ip';

// Real traffic that should never accumulate strikes. duo2 is included: a person
// hitting three distinct 404s inside 15 minutes on their own chat app is a bot.
// (Expired sessions return 401, which is not a strike either way.)
const DEFAULT_EXCLUDED_HOSTS = [
  'decouvertquatrieme.online',
  'www.decouvertquatrieme.online',
];

// --- env / api -------------------------------------------------------------

// Read CF_* from .env when present, so cron needs no wrapper script.
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^(CF_[A-Z_]+)=(\S+)/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const env = (k) => process.env[k]?.trim();
const ACCOUNT = env('CF_ACCOUNT_ID');
const ZONE = env('CF_ZONE_ID');
const TOKEN = env('CF_API_TOKEN');
const APPLY = process.argv.includes('--apply');

function need(...keys) {
  const missing = keys.filter((k) => !env(k));
  if (missing.length) {
    fail(`missing env: ${missing.join(', ')}`);
  }
}

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

async function cf(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    fail(`${init.method ?? 'GET'} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  }
  if (!json.success) {
    fail(`${init.method ?? 'GET'} ${path} -> ${json.errors?.map((e) => e.message).join('; ')}`);
  }
  return json.result;
}

async function gql(query, variables) {
  const res = await fetch(GQL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors?.length) fail(`graphql: ${json.errors.map((e) => e.message).join('; ')}`);
  return json.data;
}

// --- state / helpers -------------------------------------------------------

function loadState() {
  if (!existsSync(STATE)) {
    return { banned: {}, allowed: [], listId: null, ruleId: null };
  }
  return JSON.parse(readFileSync(STATE, 'utf8'));
}

function saveState(state) {
  mkdirSync(dirname(STATE), { recursive: true });
  writeFileSync(STATE, `${JSON.stringify(state, null, 2)}\n`);
}

// IPv6 collapses to its /64 so a single subscriber rotating addresses still
// gets one ban instead of thousands.
function normalize(ip) {
  const clean = ip.trim();
  if (!clean.includes(':')) return clean;
  const groups = clean.split(':');
  return `${groups.slice(0, 4).join(':')}::/64`;
}

function allowMatch(net, ip) {
  if (net === ip) return true;
  if (!net.includes('/')) return false;
  if (net.endsWith('::/64')) return ip.startsWith(net.slice(0, -5).replace(/:$/, ''));
  return false;
}

// --- classification (shared by sweep and replay) ---------------------------

/** @param {{ip:string,host:string,path:string}} rows */
function classify(rows, allowed) {
  const seen = new Map();
  for (const r of rows) {
    const ip = normalize(r.ip);
    if (allowed.some((net) => allowMatch(net, ip))) continue;
    if (!seen.has(ip)) seen.set(ip, { distinct: new Set(), total: 0, hosts: new Set() });
    const rec = seen.get(ip);
    rec.distinct.add(`${r.host}${r.path}`);
    rec.total += 1;
    rec.hosts.add(r.host);
  }

  const verdicts = [];
  for (const [ip, rec] of seen) {
    const tripped = rec.distinct.size >= MIN_DISTINCT || rec.total >= MIN_TOTAL;
    if (!tripped) continue;
    verdicts.push({
      ip,
      distinct: rec.distinct.size,
      total: rec.total,
      hosts: [...rec.hosts].slice(0, 3),
    });
  }
  return verdicts.sort((a, b) => b.total - a.total);
}

function report(verdicts) {
  for (const v of verdicts) {
    console.log(
      `  ${v.ip.padEnd(24)} ${String(v.total).padStart(4)} hits  ${String(v.distinct).padStart(3)} paths  ${v.hosts.join(' ')}`,
    );
  }
}

// --- commands --------------------------------------------------------------

async function sweep() {
  need('CF_API_TOKEN', 'CF_ZONE_ID', 'CF_ACCOUNT_ID');
  const state = loadState();
  if (!state.listId) fail('no list yet — run setup first');
  const until = new Date();
  const since = new Date(until.getTime() - WINDOW_MIN * 60_000);

  const data = await gql(
    `query($zone:String!,$since:Time!,$until:Time!,$hosts:[String!]){
      viewer{zones(filter:{zoneTag:$zone}){
        httpRequestsAdaptiveGroups(
          limit:10000
          filter:{datetime_geq:$since,datetime_leq:$until,
                  clientRequestHTTPHost_notin:$hosts}
        ){ count dimensions{clientIP clientRequestHTTPHost clientRequestPath} }
      }}
    }`,
    { zone: ZONE, since: since.toISOString(), until: until.toISOString(), hosts: DEFAULT_EXCLUDED_HOSTS },
  );

  const groups = data.viewer.zones[0]?.httpRequestsAdaptiveGroups ?? [];
  const rows = groups.flatMap((g) =>
    Array.from({ length: g.count }, () => ({
      ip: g.dimensions.clientIP,
      host: g.dimensions.clientRequestHTTPHost,
      path: g.dimensions.clientRequestPath,
    })),
  );

  const verdicts = classify(rows, state.allowed);
  const fresh = verdicts.filter((v) => !state.banned[v.ip]);

  console.log(`${rows.length} strike requests, ${verdicts.length} offenders, ${fresh.length} new`);

  if (!fresh.length) return;
  if (!APPLY) return report(fresh), console.log('(dry run — pass --apply to ban)');

  const items = [];
  for (const v of fresh) {
    if (Object.keys(state.banned).length + items.length >= LIST_LIMIT) {
      console.log('! list near capacity, stopped early');
      break;
    }
    items.push({
      ip: v.ip,
      comment: `${v.total} hits / ${v.distinct} paths in ${WINDOW_MIN}m [${v.hosts.join(' ')}]`.slice(0, 120),
    });
  }
  if (!items.length) return;

  // The append endpoint takes a bare array; the delete endpoint wants {items:[{id}]}.
  await cf(`/accounts/${ACCOUNT}/rules/lists/${state.listId}/items`, { method: 'POST', body: items });

  for (const it of items) state.banned[it.ip] = { at: new Date().toISOString(), why: it.comment };
  saveState(state);
  report(fresh);
  console.log(`banned ${items.length}`);
}

function replay(file) {
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const head = lines.shift().split(',').map((h) => h.trim());
  const at = {
    ip: head.indexOf('clientIP'),
    host: head.indexOf('clientRequestHTTPHost'),
    path: head.indexOf('clientRequestPath'),
  };
  if (Object.values(at).some((i) => i < 0)) fail('csv is missing required columns');

  const state = loadState();
  const rows = lines
    .map((l) => l.split(','))
    .filter((c) => !DEFAULT_EXCLUDED_HOSTS.includes(c[at.host]))
    .map((c) => ({ ip: c[at.ip], host: c[at.host], path: c[at.path] }));

  const verdicts = classify(rows, state.allowed);
  console.log(`${rows.length} strike rows -> ${verdicts.length} would be banned:`);
  report(verdicts);
}

async function ensureSetup() {
  need('CF_API_TOKEN', 'CF_ZONE_ID', 'CF_ACCOUNT_ID');
  const state = loadState();

  // 1. the list
  if (!state.listId) {
    const lists = await cf(`/accounts/${ACCOUNT}/rules/lists`);
    const found = lists.find((l) => l.name === LIST_NAME);
    if (found) state.listId = found.id;
    else if (APPLY) {
      const created = await cf(`/accounts/${ACCOUNT}/rules/lists`, {
        method: 'POST',
        body: { name: LIST_NAME, kind: LIST_KIND, description: 'Scanner IPs banned by scanner-watchdog' },
      });
      state.listId = created.id;
    } else {
      console.log(`would create list ${LIST_NAME}`);
    }
    saveState(state);
  }
  if (state.listId) console.log(`list: ${LIST_NAME} (${state.listId})`);

  // 2. the rule
  const phase = 'http_request_firewall_custom';
  const rs = await cf(`/zones/${ZONE}/rulesets/phases/${phase}/entrypoint`).catch(() => null);
  const rules = rs?.rules ?? [];
  const existing = rules.find((r) => r.description?.startsWith('Watchdog:'));

  const wanted = {
    action: 'block',
    description: RULE_NAME,
    enabled: true,
    expression: `(ip.src in $${LIST_NAME} and not cf.client.bot)`,
  };

  if (existing) {
    console.log(`rule already present (${existing.id}), expression: ${existing.expression}`);
    state.ruleId = existing.id;
    saveState(state);
    return;
  }
  if (!state.listId) {
    console.log('cannot write the rule until the list exists');
    return;
  }
  if (!APPLY) return console.log(`would add custom rule: ${wanted.expression} -> block`);

  // Keep the existing rules (and their ids) intact — only ours is added, at the
  // top, so a ban beats the /api probe challenge. Read-only fields are dropped.
  const strip = ({ version, last_updated, ref, ...rest }) => rest;
  const next = [{ ...wanted, position: { index: 1 } }, ...rules.map(strip)];
  const out = await cf(`/zones/${ZONE}/rulesets/phases/${phase}/entrypoint`, {
    method: 'PUT',
    body: { rules: next },
  });
  state.ruleId = out.rules?.find((r) => r.description === RULE_NAME)?.id ?? null;
  saveState(state);
  console.log('rule installed');
}

async function bannedItems() {
  need('CF_API_TOKEN', 'CF_ACCOUNT_ID');
  const state = loadState();
  if (!state.listId) return [];
  // The items endpoint rejects per_page > 100 and needs a cursor to page.
  const all = [];
  let cursor = '';
  for (;;) {
    const q = cursor ? `?per_page=100&cursor=${encodeURIComponent(cursor)}` : '?per_page=100';
    const res = await cf(`/accounts/${ACCOUNT}/rules/lists/${state.listId}/items${q}`);
    const page = Array.isArray(res) ? res : (res.items ?? []);
    all.push(...page);
    cursor = res?.result_info?.cursors?.after ?? res?.result_info?.cursor ?? '';
    if (!cursor || !page.length) break;
  }
  return all;
}

async function add(raw) {
  need('CF_API_TOKEN', 'CF_ACCOUNT_ID');
  const state = loadState();
  const ip = normalize(raw);
  if (!state.listId) fail('no list yet — run setup first');
  if (state.banned[ip]) return console.log(`${ip} already banned`);
  if (!APPLY) return console.log(`would ban ${ip}`);

  await cf(`/accounts/${ACCOUNT}/rules/lists/${state.listId}/items`, {
    method: 'POST',
    body: [{ ip, comment: 'manual' }],
  });
  state.banned[ip] = { at: new Date().toISOString(), why: 'manual' };
  saveState(state);
  console.log(`banned ${ip}`);
}

async function remove(raw) {
  need('CF_API_TOKEN', 'CF_ACCOUNT_ID');
  const state = loadState();
  const ip = normalize(raw);
  if (!state.listId) fail('no list yet');
  if (!APPLY) return console.log(`would unban ${ip}`);

  const items = await bannedItems();
  const match = items.filter((i) => i.ip === ip || i.ip === `${ip}/64`);
  if (match.length) {
    await cf(`/accounts/${ACCOUNT}/rules/lists/${state.listId}/items`, {
      method: 'DELETE',
      body: { items: match.map((i) => ({ id: i.id })) },
    });
  }
  delete state.banned[ip];
  state.allowed = state.allowed.filter((a) => a !== ip);
  saveState(state);
  console.log(`unbanned ${ip} (${match.length} list items removed)`);
}

function allow(raw) {
  const state = loadState();
  const ip = normalize(raw);
  if (!state.allowed.includes(ip)) state.allowed.push(ip);
  saveState(state);
  console.log(`allowlisted ${ip} — remove any ban with: remove ${ip}`);
}

async function allowMe() {
  const r = await fetch('https://one.one.one.one/cdn-cgi/trace');
  const ip = (await r.text()).match(/^ip=(.+)$/m)?.[1];
  if (!ip) fail('could not detect your IP');
  allow(ip);
}

// --- main ------------------------------------------------------------------

const [cmd, arg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));

try {
  switch (cmd) {
    case 'sweep': await sweep(); break;
    case 'replay': arg ? replay(arg) : fail('replay needs a csv path'); break;
    case 'setup': await ensureSetup(); break;
    case 'add': arg ? await add(arg) : fail('add needs an ip'); break;
    case 'remove': arg ? await remove(arg) : fail('remove needs an ip'); break;
    case 'allow': arg ? allow(arg) : fail('allow needs an ip'); break;
    case 'allow-me': await allowMe(); break;
    case 'bans': {
      const state = loadState();
      const entries = Object.entries(state.banned);
      entries.forEach(([ip, m]) => console.log(`${ip.padEnd(24)} ${m.at}  ${m.why}`));
      console.log(`${entries.length} banned, allowlist: ${state.allowed.join(' ') || '(empty)'}`);
      break;
    }
    case 'list': {
      const items = await bannedItems();
      items.forEach((i) => console.log(`${i.ip.padEnd(24)} ${i.comment ?? ''}`));
      console.log(`${items.length} items in list`);
      break;
    }
    default:
      console.log('commands: sweep | replay <csv> | setup | add | remove | allow | allow-me | bans | list');
  }
} catch (err) {
  fail(err.message);
}
