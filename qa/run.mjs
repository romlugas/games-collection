// Runs the suites against the apps started by scripts/qa.sh and prints a short summary.
//   node run.mjs [suite ...]      all suites, or only the named ones
// QA_SELFTEST_FAIL=1 adds one check that fails on purpose, to see what a failure looks like.
import { writeFileSync } from 'node:fs';
import { APP, OUT, api, equals, finish, results, section, setSuite } from './lib.mjs';

const ALL = ['crud', 'auth', 'filters', 'addmenu', 'settings', 'igdb', 'console-models', 'platforms', 'keyboard', 'motion', 'overflow', 'resilience'];
const wanted = process.argv.slice(2);
const unknown = wanted.filter((s) => !ALL.includes(s));
if (unknown.length) { console.error(`unknown suite: ${unknown.join(', ')} (known: ${ALL.join(', ')})`); process.exit(2); }

const log = console.log;
const lines = [];
console.log = (...a) => lines.push(a.join(' ')); // every check goes to the log file, only the summary is printed
const started = Date.now();
try {
  for (const name of wanted.length ? wanted : ALL) {
    setSuite(name);
    await section(name, async () => (await import(`./checks/${name}.mjs`)).default());
  }
  if (process.env.QA_SELFTEST_FAIL) {
    setSuite('selftest');
    await section('selftest', () => equals('deliberate failure (QA_SELFTEST_FAIL): health answers 418', async () => (await api(APP, '/api/health')).status, 418));
  }
  await finish();
} finally {
  writeFileSync(`${OUT}/checks.log`, `${lines.join('\n')}\n`);
}
const failed = results.filter((r) => !r.passed);
for (const name of [...new Set(results.map((r) => r.suite))]) {
  const own = results.filter((r) => r.suite === name);
  const ok = own.filter((r) => r.passed).length;
  log(`${ok === own.length ? 'PASS' : 'FAIL'}  ${name.padEnd(11)} ${ok}/${own.length}`);
}
const MAX = 25;
if (failed.length) log('\nFailures:');
for (const f of failed.slice(0, MAX)) log(`  [${f.suite}] ${f.name} -> ${f.detail}`);
if (failed.length > MAX) log(`  ... and ${failed.length - MAX} more, see qa/out/checks.log`);
log(`\n${failed.length ? 'FAILED' : 'OK'}: ${results.length - failed.length}/${results.length} checks passed in ${Math.round((Date.now() - started) / 1000)} s. Full log: qa/out/checks.log`);
process.exit(failed.length ? 1 : 0);
