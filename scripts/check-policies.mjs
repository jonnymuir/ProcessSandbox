// Enforces the size budgets (see STANDARDS.md in jonnymuir/engineering-standards, "Simplicity").
//
//   node scripts/check-policies.mjs            fail if a file or C# method grew past its budget or baseline, or a new
//                                              `as unknown as` cast appeared (a cast that hides a model mismatch)
//   node scripts/check-policies.mjs --update   lower the baseline to today's sizes (never raises it or adds paths)
//
// Budgets: C# file 400 lines, C# method 60 lines; TypeScript/JavaScript file 500 lines. Anything already over is
// recorded in .policy/size-baseline.json at its current size and may only shrink.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const baselinePath = join(root, '.policy', 'size-baseline.json');
const FILE_BUDGET = { '.cs': 400, '.ts': 500, '.tsx': 500, '.js': 500, '.mjs': 500 };
const METHOD_BUDGET = 60;
const KINDS = ['files', 'methods', 'casts'];
const SKIP_DIRS = new Set(['node_modules', 'bin', 'obj', 'generated', 'storybook-static', 'test-results', '.git', 'dist', 'fixtures', 'tests', 'lib', 'wwwroot']);
const SKIP_FILE = /\.(test|stories|spec)\.(ts|tsx)$|\.d\.ts$/;
const MEMBER_START = /^(\s{4,12})(public|private|protected|internal)\b[^;=]*\([^;]*$/;
const TYPE_DECLARATION = /\b(class|record|struct|interface|enum)\b/;
const MEMBER_SEARCH_LIMIT = 2000;

const budgetFor = (path) => FILE_BUDGET[path.slice(path.lastIndexOf('.'))];
const isSkippedDir = (part) => SKIP_DIRS.has(part) || part.endsWith('Tests');

function isMeasured(file) {
  const parts = file.split('/');
  const name = parts.at(-1);
  return !parts.some(isSkippedDir) && !SKIP_FILE.test(name) && budgetFor(name) !== undefined;
}

// Tracked files only, so build output and runtime state (generated models, caches) are never measured.
function measuredFiles(dir) {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0');
  return files.filter((file) => file !== '' && isMeasured(file)).map((file) => join(dir, file));
}

/** The indent of a line that starts a C# member (an indented modifier line with an open parameter list), or null. */
function memberIndent(line) {
  const match = MEMBER_START.exec(line);
  return match && !TYPE_DECLARATION.test(line) ? match[1] : null;
}

/** A member ends at its closing brace, or at the `;` of an expression body, both at the member's own indent. */
function endsMember(line, indent) {
  const atIndent = line.startsWith(indent) && !line.startsWith(`${indent} `);
  return line === `${indent}}` || (atIndent && /;\s*$/.test(line));
}

function memberEnd(lines, start, indent) {
  const limit = Math.min(lines.length, start + MEMBER_SEARCH_LIMIT);
  for (let i = start + 1; i < limit; i++) {
    if (endsMember(lines[i], indent)) return i;
  }
  return -1;
}

/** Longest C# member in lines, judged by formatted-code structure: a member starts at an indented modifier line and ends at the matching closing brace. */
function longestCSharpMethod(lines) {
  let longest = 0;
  lines.forEach((line, start) => {
    const indent = memberIndent(line);
    const end = indent === null ? -1 : memberEnd(lines, start, indent);
    if (end > 0) longest = Math.max(longest, end - start + 1);
  });
  return longest;
}

const lineCount = (lines) => (lines.at(-1) === '' ? lines.length - 1 : lines.length);
const castCount = (path, lines) => (/\.tsx?$/.test(path) ? lines.filter((line) => line.includes('as unknown as')).length : 0);
const methodLength = (path, lines) => (path.endsWith('.cs') ? longestCSharpMethod(lines) : 0);

function recordIfOver(sizes, path, size, budget) {
  if (size > budget) sizes[path] = size;
}

function measure() {
  const actual = { files: {}, methods: {}, casts: {} };
  for (const path of measuredFiles(root)) {
    const rel = relative(root, path);
    const lines = readFileSync(path, 'utf8').split('\n');
    recordIfOver(actual.files, rel, lineCount(lines), budgetFor(path));
    recordIfOver(actual.casts, rel, castCount(path, lines), 0);
    recordIfOver(actual.methods, rel, methodLength(path, lines), METHOD_BUDGET);
  }
  return actual;
}

function readBaseline() {
  try {
    const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
    baseline.casts ??= {};
    return baseline;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { files: {}, methods: {}, casts: {} };
  }
}

// Only existing entries are lowered or dropped. Adding a path (e.g. after splitting a file) is a deliberate,
// reviewed edit of the JSON, never something --update does on its own.
const lowered = (sizes, allowed) =>
  Object.fromEntries(Object.entries(sizes).filter(([path]) => path in allowed).map(([path, size]) => [path, Math.min(size, allowed[path])]));

function writeLoweredBaseline(actual, baseline) {
  const next = Object.fromEntries(KINDS.map((kind) => [kind, lowered(actual[kind], baseline[kind])]));
  writeFileSync(baselinePath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`Baseline written: ${Object.keys(next.files).length} large files, ${Object.keys(next.methods).length} files with a long method.`);
  return 0;
}

/** What one measured size means against its baseline: an error, a baseline to tighten, or nothing. */
function verdict(check, path, size) {
  const allowed = check.baseline[path];
  if (allowed === undefined) return { error: `${path}: ${size} ${check.kind} is over the budget of ${check.budget}. Split it (new code must stay within budget).` };
  if (size > allowed) return { error: `${path}: grew to ${size} ${check.kind} (baseline ${allowed}). It may only shrink.` };
  if (size < allowed) return { tighten: `${path}: ${allowed} -> ${size}` };
  return {};
}

function compare(check, report) {
  for (const [path, size] of Object.entries(check.actual)) {
    const { error, tighten } = verdict(check, path, size);
    if (error) report.errors.push(error);
    if (tighten) report.tighten.push(tighten);
  }
  for (const path of Object.keys(check.baseline).filter((path) => !(path in check.actual))) {
    report.tighten.push(`${path}: now within budget, remove from baseline`);
  }
}

function checkAgainstBaseline(actual, baseline) {
  const report = { errors: [], tighten: [] };
  compare({ kind: 'lines', actual: actual.files, baseline: baseline.files, budget: 'the file budget' }, report);
  compare({ kind: 'lines (longest method)', actual: actual.methods, baseline: baseline.methods, budget: `${METHOD_BUDGET}` }, report);
  compare({ kind: '`as unknown as` casts', actual: actual.casts, baseline: baseline.casts, budget: '0' }, report);
  for (const message of report.errors) console.error(`FAIL ${message}`);
  if (report.errors.length > 0) return 1;
  if (report.tighten.length > 0) {
    console.error('FAIL baseline is stale; run `node scripts/check-policies.mjs --update` and commit it:');
    for (const message of report.tighten) console.error(`  ${message}`);
    return 1;
  }
  console.log('Size policies hold.');
  return 0;
}

function checkSizes(update) {
  const actual = measure();
  const baseline = readBaseline();
  return update ? writeLoweredBaseline(actual, baseline) : checkAgainstBaseline(actual, baseline);
}

process.exitCode = checkSizes(process.argv[2] === '--update');
