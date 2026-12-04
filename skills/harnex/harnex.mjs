#!/usr/bin/env node
// Small helpers harnex skills run instead of shell one-liners, so each step is
// one plain command that works in sandboxes and on macOS, Linux and Windows.
// Node only, no dependencies.
//
//   node harnex.mjs stamp [--reset] <label>   append "<label> <time>" to .git/harnex-timings.log
//   node harnex.mjs timings                   print the `Timings:` line and the metrics JSON from that log
//   node harnex.mjs record '<json>'           append one metrics line (adds ts) to ~/.harnex/metrics.jsonl
//   node harnex.mjs key <PR web URL>          12-character hash of the URL (pr_key)
//   node harnex.mjs base <ref> <dir>          check out <ref> into a new <dir>, no worktree (red check)
//   node harnex.mjs clean <dir>               remove a <dir> that base created
//   node harnex.mjs untracked save|new        save the untracked files now | list the ones added since
//   node harnex.mjs coverage <ids> <line>     check a `Coverage:` line walked every journey id (J1,J2); exit 1 on gaps
//   node harnex.mjs acceptance freeze <ids> <files...>  lock the acceptance tests written before the code (AC1,AC2)
//   node harnex.mjs acceptance check          exit 1 when a frozen test changed or went missing, or an AC lost its test
//   node harnex.mjs acceptance clear          drop an earlier run's freeze (run start)
//   node harnex.mjs note <iid> <project> <file>  post <file> as a non-resolvable GitLab MR note (glab has no body-file flag)
//
// record never fails the caller: metrics are passive.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const MARKER = '.harnex-base';
const p = (n) => String(Math.abs(n)).padStart(2, '0');
const date = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
const time = (d) => `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
// 2026-10-25T00:12:34+0200: the same format scripts/metrics.py writes.
function timestamp(d = new Date()) {
  const off = -d.getTimezoneOffset();
  return `${date(d)}T${time(d)}${off >= 0 ? '+' : '-'}${p(Math.trunc(off / 60))}${p(off % 60)}`;
}

function stamp(args) {
  const reset = args[0] === '--reset';
  const label = (reset ? args.slice(1) : args).join(' ');
  if (!label) throw new Error('stamp needs a label');
  const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim();
  const log = path.join(gitDir, 'harnex-timings.log');
  const d = new Date();
  const line = `${label} ${date(d)} ${time(d)}\n`;
  if (reset) fs.writeFileSync(log, line);
  else if (!fs.existsSync(log)) {
    // A stamp run from another repo (after a `cd`) would start a stray file
    // there and leave this run's file without its end.
    throw new Error(`no run started in ${path.dirname(gitDir)}: stamp from the target repo, after \`stamp --reset run start\``);
  } else fs.appendFileSync(log, line);
}

// Durations from the stamps, so no one does clock arithmetic by hand. A phase
// stamped start and end more than once is summed; `wait` is reported apart;
// a stamp with neither word (`plan patch`) is a count. A start with no end is
// listed as open and adds no time. Line 1 is the report's `Timings:` line,
// line 2 the same numbers as JSON for the metrics record.
function timings() {
  const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim();
  const log = path.join(gitDir, 'harnex-timings.log');
  if (!fs.existsSync(log)) throw new Error('no timings file: `stamp --reset run start` was never run');
  const secs = new Map();
  const open = new Map();
  const counts = {};
  let first = null;
  let last = null;
  let runStart = null;
  let runEnd = null;
  for (const line of fs.readFileSync(log, 'utf8').split('\n')) {
    const m = /^(.+) (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)$/.exec(line.trim());
    if (!m) continue;
    const at = new Date(`${m[2]}T${m[3]}`).getTime();
    first ??= at;
    last = at;
    const edge = /^(.+) (start|end)$/.exec(m[1]);
    if (!edge) counts[m[1]] = (counts[m[1]] ?? 0) + 1;
    else if (edge[1] === 'run') edge[2] === 'start' ? (runStart = at) : (runEnd = at);
    else if (edge[2] === 'start') {
      if (!secs.has(edge[1])) secs.set(edge[1], 0);
      open.set(edge[1], at);
    } else if (open.has(edge[1])) {
      secs.set(edge[1], secs.get(edge[1]) + (at - open.get(edge[1])) / 1000);
      open.delete(edge[1]);
    }
  }
  if (first === null) throw new Error('the timings file has no stamps');
  // No `run end`: the total runs to the last stamp, and the run is listed as open.
  if (runStart !== null && runEnd === null) open.set('run', runStart);
  const mins = (s) => Math.round(s / 6) / 10;
  const show = (s) => (s > 0 && s < 30 ? '<1m' : `${Math.round(s / 60)}m`);
  const total = ((runEnd ?? last) - (runStart ?? first)) / 1000;
  const waits = secs.get('wait') ?? 0;
  const phases = [...secs].filter(([name]) => name !== 'wait');
  const parts = phases.map(([name, s]) => `${name} ${show(s)}`);
  parts.push(`waits ${show(waits)}`, `total ${show(total)}`);
  for (const [name, n] of Object.entries(counts)) parts.push(`${name} ${n}`);
  if (open.size) parts.push(`open: ${[...open.keys()].join(', ')}`);
  console.log(`Timings: ${parts.join(', ')}`);
  console.log(JSON.stringify({
    minutes: { ...Object.fromEntries(phases.map(([name, s]) => [name, mins(s)])), total: mins(total) },
    waits_min: mins(waits),
    patches: counts['plan patch'] ?? 0,
    refines: counts['plan refine'] ?? 0,
    open: [...open.keys()],
  }));
}

function record(json) {
  try {
    const entry = { ts: timestamp(), ...JSON.parse(json) };
    const log = process.env.HARNEX_METRICS || path.join(os.homedir(), '.harnex', 'metrics.jsonl');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.appendFileSync(log, `${JSON.stringify(entry)}\n`);
  } catch {
    // Passive: a metrics line that cannot be written is skipped.
  }
}

const key = (url) => crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);

// Checks <ref> out through a throwaway index, so the red check still runs where
// `git worktree` is unavailable or denied. Unlike `git archive`, it ignores
// export-ignore, so <dir> has every file a checkout has.
function base([ref, dir]) {
  if (!ref || !dir) throw new Error('base needs <ref> <dir>');
  if (fs.existsSync(dir)) throw new Error(`${dir} already exists`);
  const index = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'harnex-index-')), 'index');
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, MARKER), `${ref}\n`);
    execFileSync('git', ['read-tree', ref], { env, stdio: ['ignore', 'ignore', 'inherit'] });
    execFileSync('git', ['checkout-index', '-a', '-f', `--prefix=${path.resolve(dir)}/`], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  } finally {
    fs.rmSync(path.dirname(index), { recursive: true, force: true });
  }
}

function clean([dir]) {
  if (!dir || !fs.existsSync(path.join(dir, MARKER))) throw new Error(`${dir} was not created by base`);
  fs.rmSync(dir, { recursive: true, force: true });
}

// Untracked, not ignored files: the run-start baseline, so Completion removes
// only the artifacts this run created, never the developer's own files.
function untracked([mode]) {
  const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  // Claude Code's agent worktrees are its own scratch, not this run's artifacts.
  const list = () => execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: top, encoding: 'utf8' })
    .split('\n').filter((f) => f && !f.startsWith('.claude/worktrees/'));
  const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim();
  const saved = path.join(gitDir, 'harnex-untracked.txt');
  if (mode === 'save') return fs.writeFileSync(saved, list().join('\n'));
  if (mode !== 'new') throw new Error('untracked needs save or new');
  if (!fs.existsSync(saved)) throw new Error('no baseline: run `untracked save` at run start');
  const before = new Set(fs.readFileSync(saved, 'utf8').split('\n'));
  for (const f of list()) if (!before.has(f)) console.log(f);
  // One baseline per run: a later run that skips `save` fails instead of
  // reading this run's list and flagging the developer's newer files.
  fs.rmSync(saved);
}

// A gate agent's `Coverage: J1=walked J2=blocked(reason) J3=partial(reason)` line
// against the plan's journey ids. Only a bare `walked` counts. A missing id,
// blocked, skipped, partial, or `walked` carrying a reason (even `walked (x)` or
// an unterminated `walked(`) is a gap, and so is any agent-added `J<n>+` id that
// is not walked. A status glued to more text (`walked-partial`) is no entry. A
// reason is skipped to its matching parenthesis (nested ones included, an
// unterminated one runs to the end), so its text never reads as an entry. An id
// seen twice stays a gap unless every occurrence is walked. Prints one line per gap.
function coverage([ids, ...line]) {
  if (!ids || !line.length) throw new Error('coverage needs <ids> <coverage line>');
  const want = new Set(ids.split(',').map((id) => id.trim().toUpperCase()).filter(Boolean));
  if (!want.size) throw new Error('coverage needs at least one journey id');
  const text = line.join(' ');
  const re = /\b(J\d+\+?)\s*=\s*(walked|partial|blocked|skipped)(?![\w\-/:])/gi;
  const seen = new Map();
  for (let m; (m = re.exec(text));) {
    let i = re.lastIndex;
    while (/\s/.test(text[i] ?? '')) i++;
    const reason = text[i] === '(';
    if (reason) {
      for (let depth = 0; i < text.length; i++) {
        if (text[i] === '(') depth++;
        else if (text[i] === ')' && --depth === 0) { i++; break; }
      }
      re.lastIndex = i;
    }
    const id = m[1].toUpperCase();
    const word = m[2].toLowerCase();
    const status = reason && word === 'walked' ? 'partial' : word;
    if (!seen.has(id) || seen.get(id) === 'walked') seen.set(id, status);
  }
  for (const id of seen.keys()) if (id.endsWith('+')) want.add(id);
  const gaps = [...want].filter((id) => seen.get(id) !== 'walked');
  for (const id of gaps) console.log(`${id} ${seen.get(id) ?? 'missing'}`);
  if (gaps.length) process.exitCode = 1;
}

// The acceptance tests are written from the plan before any code and frozen, so
// no one can later rewrite them to fit what was built. `freeze` needs every AC
// id to appear in at least one given file, any case, not inside a longer
// word or number (`AC3`, `test_ac3_rejects`; never `AC30` or `PAC3`),
// then stores each file's SHA-256 in .git/harnex-acceptance.json. `check`
// prints `<file> changed`, `<file> missing` and `AC<n> missing` lines and exits 1
// on any. Paths are kept relative to the repo top, and the file sits in the
// common git dir, so check runs from anywhere in the repo or any of its worktrees
// (a WP or explore worktree holds the same tests at the same paths). `clear`
// drops an earlier run's freeze, so its files are never checked against this run.
function acceptance([mode, ids, ...files]) {
  const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim();
  const saved = path.join(path.resolve(common), 'harnex-acceptance.json');
  if (mode === 'clear') return fs.rmSync(saved, { force: true });
  const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(top, f))).digest('hex');
  const missingIds = (want, present) => {
    const texts = present.map((f) => fs.readFileSync(path.join(top, f), 'utf8'));
    return want.filter((id) => !texts.some((t) => new RegExp(`(?<![A-Za-z0-9])${id}(?![0-9])`, 'i').test(t)));
  };
  if (mode === 'freeze') {
    const want = (ids ?? '').split(',').map((id) => id.trim().toUpperCase()).filter(Boolean);
    if (!want.length || !files.length) throw new Error('acceptance freeze needs <AC1,AC2,...> <test files...>');
    const bad = want.filter((id) => !/^AC\d+$/.test(id));
    if (bad.length) throw new Error(`not an acceptance id: ${bad.join(', ')}`);
    const rel = files.map((f) => path.relative(top, path.resolve(f)).split(path.sep).join('/'));
    for (const f of rel) {
      if (f.startsWith('../') || path.isAbsolute(f)) throw new Error(`${f} is outside the repo`);
      if (!fs.statSync(path.join(top, f), { throwIfNoEntry: false })?.isFile()) throw new Error(`${f} not found`);
    }
    const gaps = missingIds(want, rel);
    for (const id of gaps) console.log(`${id} missing`);
    if (gaps.length) return void (process.exitCode = 1);
    fs.writeFileSync(saved, `${JSON.stringify({ ids: want, files: Object.fromEntries(rel.map((f) => [f, hash(f)])) }, null, 2)}\n`);
    return console.log(`frozen ${rel.length} file(s), ${want.length} criteria`);
  }
  if (mode !== 'check') throw new Error('acceptance needs freeze, check or clear');
  if (!fs.existsSync(saved)) throw new Error('nothing frozen: run `acceptance freeze` once the acceptance tests fail on the unchanged code');
  const frozen = JSON.parse(fs.readFileSync(saved, 'utf8'));
  const gaps = [];
  const present = [];
  for (const [f, sum] of Object.entries(frozen.files)) {
    if (!fs.existsSync(path.join(top, f))) gaps.push(`${f} missing`);
    else {
      present.push(f);
      if (hash(f) !== sum) gaps.push(`${f} changed`);
    }
  }
  for (const id of missingIds(frozen.ids, present)) gaps.push(`${id} missing`);
  for (const g of gaps) console.log(g);
  if (gaps.length) process.exitCode = 1;
  else console.log(`acceptance: ${frozen.ids.length} criteria, ${present.length} file(s) unchanged`);
}

// glab takes the note body only as an argument, so a skill would need command substitution on the file.
function note([iid, project, file]) {
  if (!iid || !project || !file) throw new Error('note needs <iid> <project> <file>');
  const body = fs.readFileSync(file, 'utf8');
  // One argv entry: kept under Linux's 128 KB per-argument limit (macOS allows more).
  if (Buffer.byteLength(body) > 100000) throw new Error(`${file} is too large for glab -m; give the body to the developer instead`);
  try {
    execFileSync('glab', ['mr', 'note', 'create', iid, '-R', project, '--resolvable=false', '-m', body], { stdio: 'inherit' });
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'glab not found; give the body to the developer instead' : `glab failed (${e.status != null ? `exit ${e.status}` : (e.signal ?? e.code)}); give the body to the developer instead`);
  }
}

const [cmd, ...args] = process.argv.slice(2);
try {
  if (cmd === 'stamp') stamp(args);
  else if (cmd === 'timings') timings();
  else if (cmd === 'record') record(args.join(' '));
  else if (cmd === 'key' && args[0]) console.log(key(args[0]));
  else if (cmd === 'base') base(args);
  else if (cmd === 'clean') clean(args);
  else if (cmd === 'untracked') untracked(args);
  else if (cmd === 'coverage') coverage(args);
  else if (cmd === 'acceptance') acceptance(args);
  else if (cmd === 'note') note(args);
  else {
    console.error('usage: harnex.mjs stamp [--reset] <label> | timings | record <json> | key <url> | base <ref> <dir> | clean <dir> | untracked save|new | coverage <ids> <line> | acceptance freeze <ids> <files...> | acceptance check | acceptance clear | note <iid> <project> <file>');
    process.exitCode = 2;
  }
} catch (e) {
  console.error(`harnex.mjs ${cmd}: ${e.message}`);
  process.exitCode = 1;
}
