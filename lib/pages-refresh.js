// Work done after an accepted ↻ refresh (server.js handlePagesRefresh): the newest portfolio, fresh Claude usage, the Grok usage webhook,
// then bin/pages.sh publish. No cooldown or token check here; the caller owns those and the busy flag/lock.
// The webhook URL and key are never logged, only the HTTP status.
//
// Token-lean (v1.1, David 2026-12-01): a reading that is still fresh is reused, so a press spends nothing it does not need.
//  - Claude: one Haiku ping through bin/claude-run.sh gives the account-wide 5 h / 7 day % (Claude Code's own rate-limit reading,
//    so it includes DPro). Skipped while data/claude_ratelimit.json is younger than AC_CLAUDE_FRESH_MIN (10). The model is the
//    `haiku` alias, so a retired model id cannot break it again. Each ping leaves data/claude_ping_last.json (counts, no values).
//  - Grok: the only accurate % is Grok's own usage report, read by routine r12 (the webhook). bot0's heartbeat already saves one
//    every 3 h to ~/usage/snapshots.jsonl, so the webhook rings only when the newest reading is older than AC_GROK_FRESH_MIN (60).
//  - Time left until each reset never needs a model: the viewer computes it from the fixed weekly resets (RESETS in config.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

function readSecret(root, name) {
  try { return fs.readFileSync(path.join(root, '.secret', name), 'utf8').trim(); } catch { return ''; }
}

// Runs a child with stdout discarded; resolves with a short failure reason, or '' on success. Never rejects.
function runStep(cmd, args, root, timeoutMs) {
  return new Promise(resolve => {
    let err = '', done = false;
    const finish = why => { if (!done) { done = true; resolve(why); } };
    let cp;
    try { cp = spawn(cmd, args, { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], timeout: timeoutMs, env: process.env }); }
    catch (e) { return finish(e.message); }
    cp.stderr.on('data', d => { if (err.length < 300) err += d; });
    cp.on('error', e => finish(e.message));
    cp.on('exit', (code, sig) => finish(code === 0 ? '' : `${sig ? 'signal ' + sig : 'exit ' + code}${err.trim() ? ': ' + err.trim().split('\n').pop().slice(0, 200) : ''}`));
  });
}

const MIN = 60e3;
const freshMin = (name, def) => { const r = process.env[name], v = Number(r); return r != null && r !== '' && isFinite(v) && v >= 0 ? v : def; };
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const ageMin = ms => (ms ? Math.round((Date.now() - ms) / MIN) : null);

// minutes since the last Claude rate-limit reading, or null when there is none
function claudeAge(root) {
  const j = readJSON(path.join(root, 'data', 'claude_ratelimit.json')), t = j ? Date.parse(j.ts) : NaN;
  return isFinite(t) ? ageMin(t) : null;
}

// minutes since the newest Grok usage reading the city already has, or null. A reading is written to ~/usage/snapshots.jsonl
// (bot0's heartbeat, r12's chart.py) or data/usage_split.json (r12), so the newer of the two files' times is the reading's time.
// File times only: no parsing, and no dependency on the server code.
function grokAge(root) {
  let t = 0;
  for (const f of [path.join(os.homedir(), 'usage', 'snapshots.jsonl'), path.join(root, 'data', 'usage_split.json')]) {
    try { t = Math.max(t, fs.statSync(f).mtimeMs); } catch {}
  }
  return t ? ageMin(t) : null;
}

async function refreshClaude(root, log) {
  const fresh = freshMin('AC_CLAUDE_FRESH_MIN', 10), age = claudeAge(root);
  if (age != null && age < fresh) log(`pages-refresh: claude reading is ${age} min old, no ping`);
  else {
    try { fs.unlinkSync(path.join(root, 'data', 'claude_ping_last.json')); } catch {}
    const why = await runStep('bash', [path.join(root, 'bin', 'claude-run.sh'), '-p', 'Reply with OK only.', '--model', 'haiku', '--max-turns', '1'], root, 120e3);
    const sum = readJSON(path.join(root, 'data', 'claude_ping_last.json')) || {};
    const seen = `rate events ${sum.events | 0}, with % ${sum.with_pct | 0}${sum.status ? ', status ' + sum.status : ''}`;
    if (why) log(`pages-refresh: claude ping failed: ${why} (${seen})`);
    else log(`pages-refresh: claude ping ok (${seen})${sum.with_pct ? '' : '; no % came back, the bar keeps the last reading'}`);
  }
  const why2 = await runStep(process.execPath, [path.join(root, 'bin', 'claude-usage.js')], root, 120e3);
  log(why2 ? `pages-refresh: claude usage failed: ${why2}` : 'pages-refresh: claude usage refreshed');
}

function postUsageWebhook(root, log) {
  const fresh = freshMin('AC_GROK_FRESH_MIN', 60), age = grokAge(root);
  if (age != null && age < fresh) { log(`pages-refresh: grok reading is ${age} min old, usage webhook not rung`); return Promise.resolve(); }
  const url = readSecret(root, 'usage-webhook-url');
  const key = readSecret(root, 'usage-webhook-key');
  if (!url || !key) { log('pages-refresh: usage webhook not configured'); return Promise.resolve(); }
  const header = readSecret(root, 'usage-webhook-header');
  return new Promise(resolve => {
    let done = false;
    const finish = msg => { if (!done) { done = true; log(`pages-refresh: usage webhook ${msg}`); resolve(); } };
    let u;
    try { u = new URL(url); } catch { return finish('failed: bad url'); }
    const body = JSON.stringify({ source: 'agent-city-refresh', ts: new Date().toISOString() });
    const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) };
    if (header) headers[header] = key; else headers.Authorization = 'Bearer ' + key;
    const mod = u.protocol === 'http:' ? require('http') : require('https');
    let req;
    try { req = mod.request(u, { method: 'POST', headers, timeout: 15e3 }); }
    catch (e) { return finish(`failed: ${e.code || 'request error'}`); }
    req.on('response', res => { res.resume(); finish(`status ${res.statusCode}`); });
    req.on('timeout', () => { req.destroy(); finish('failed: timeout'); });
    req.on('error', e => finish(`failed: ${e.code || 'network error'}`)); // code only: messages can carry the host
    req.end(body);
  });
}

// Claude ping + usage and the Grok usage webhook, in parallel, no publish. Never rejects. No cooldown here:
// the server path has its own; the live ↻ path (bin/pages-pull.sh refresh_requested) runs it on every press.
async function runUsageRefreshJobs({ root, log = () => {} }) {
  try { await Promise.all([refreshClaude(root, log), postUsageWebhook(root, log)]); }
  catch (e) { log(`pages-refresh: pre-publish error: ${e.message}`); }
}

// Resolves when the publish child exits. Never rejects.
async function runPagesRefreshJobs({ root, log = () => {} }) {
  // the newest portfolio snapshot (local files only); its output carries values, so only the step result is logged
  const why = await runStep('python3', ['/workspace/david-stack/write_agent_city.py'], root, 60e3);
  log(why ? 'pages-refresh: portfolio refresh failed' : 'pages-refresh: portfolio refreshed');
  await runUsageRefreshJobs({ root, log });
  await new Promise(resolve => {
    let cp;
    try { cp = spawn('bash', [path.join(root, 'bin', 'pages.sh'), 'publish'], { cwd: root, stdio: 'ignore', detached: true, env: process.env }); }
    catch (e) { log(`pages-refresh: publish failed: ${e.message}`); return resolve(); }
    cp.on('exit', code => { if (code) log(`pages-refresh: publish exit ${code}`); resolve(); });
    cp.on('error', e => { log(`pages-refresh: publish failed: ${e.message}`); resolve(); });
    cp.unref();
  });
}

module.exports = { runPagesRefreshJobs, runUsageRefreshJobs };

// CLI for refresh_requested: node lib/pages-refresh.js --usage-only [root]. Prints one log line per step on stdout
// (never the webhook URL or key), always exits 0. The publish stays with bin/pages.sh tick.
if (require.main === module) {
  const args = process.argv.slice(2);
  if (!args.includes('--usage-only')) { console.error('usage: node lib/pages-refresh.js --usage-only [root]'); process.exit(2); }
  const root = path.resolve(args.find(a => !a.startsWith('--')) || path.join(__dirname, '..'));
  runUsageRefreshJobs({ root, log: line => console.log(line) }).finally(() => process.exit(0));
}
