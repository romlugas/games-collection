/** Exercise compiled CLI and server entry points in fresh temporary directories.
 * No inherited Atlas paths, provider settings, login secrets or other credentials.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { join } from 'node:path';
import { supported } from '../src/maintenance/source.js';
import { legacyFixture } from './legacyFixture.js';

// Exercise the real masked terminal prompts where util-linux is available.
// The only shell command is a constant. No credentials in argv or environment.
async function terminalCheck(root: string, match: boolean) {
  const command = 'node dist/maintenance/cli.js init --target "$TEMP_TARGET"';
  const target = join(root, match ? 'empty' : 'mismatch');
  const child = spawn('/usr/bin/script', ['-qefc', command, '/dev/null'], {
    env: { PATH: process.env.PATH, TEMP_TARGET: target }, timeout: 10000,
  });
  let transcript = '';
  const password = randomUUID();
  const answers = [['Administrator login:', 'Test'], ['New password:', password],
    ['Confirm password:', match ? password : 'wrong-confirmation']];
  child.stdout.on('data', chunk => {
    transcript += chunk;
    if (answers.length && transcript.includes(answers[0][0])) child.stdin.write(answers.shift()![1] + '\n');
  });
  const [code] = await once(child, 'close');
  assert.equal(answers.length, 0);
  assert.equal(transcript.includes(password), false);
  assert.equal(transcript.includes('wrong-confirmation'), false);
  assert.equal(code, match ? 0 : 1);
  assert.ok(transcript.includes(match ? '"result":"created"' : 'PASSWORD_MISMATCH'));
  assert.equal(fs.existsSync(target), match);
}

// Use the compiled CLI with an in-process credential provider for disposable
// accounts. Never pass passwords to the executable or via its environment.
function migrateFixture(copy: string, report: string, target: string, crash: boolean) {
  const child = `
    import { run } from './dist/maintenance/cli.js';
    import { randomUUID } from 'node:crypto';
    import Database from 'better-sqlite3';
    if (process.argv[1] === 'interrupt') {
      const exec = Database.prototype.exec;
      Database.prototype.exec = function (sql) {
        const result = exec.call(this, sql);
        if (sql.includes('CREATE TRIGGER virtual_library_add') && sql.includes('NEW.collection_id')) {
          // Terminate only this isolated test child after the destructive DDL
          // on scratch, before marking the migration complete.
          process.kill(process.pid, 'SIGKILL');
        }
        return result;
      };
    }
    process.exitCode = await run(process.argv.slice(2), console.log,
      async () => ({login: 'local-owner', password: randomUUID()}));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', child,
    crash ? 'interrupt' : 'migrate', 'migrate', '--copy', copy, '--against', report, '--target', target], {
    timeout: 15000, encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
  });
  assert.ifError(result.error);
  if (crash) {
    assert.equal(result.signal, 'SIGKILL', result.stderr + result.stdout);
    assert.equal(fs.existsSync(target), false);
  } else {
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const data = JSON.parse(result.stdout);
    assert.equal(data.result, 'created');
    assert.equal(data.report.schema, 13);
    assert.equal(data.report.state, 'validation');
    assert.equal(Object.keys(data.report.tables).length, 8);
  }
}

function invoke(script: string, args: string[], dataDir: string, appPassword?: string) {
  const result = spawnSync(process.execPath, ['dist/' + script, ...args], {
    timeout: 10000, encoding: 'utf8',
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, DATA_DIR: dataDir,
      APP_PASSWORD: appPassword, HOST: '127.0.0.1', PORT: '0' },
  });
  assert.ifError(result.error);
  return result;
}

for (const version of supported) {
  for (const withLogin of [false, true]) {
    const fixture = legacyFixture(version, withLogin);
    try {
      const { root, dir, file, appPassword } = fixture;
      if (version === 12 && !withLogin && process.platform === 'linux' && fs.existsSync('/usr/bin/script')) {
        await terminalCheck(root, false);
        await terminalCheck(root, true);
        console.log('Terminal: masked password, confirmation failure, initialization OK');
      }
      const manifest = join(root, 'manifest.json');
      const before = fs.readFileSync(file);
      const entries = fs.readdirSync(dir);
      const missing = join(root, 'missing');
      assert.equal(invoke('server.js', [], missing, appPassword).status, 78);
      assert.equal(fs.existsSync(missing), false);
      const blocked = invoke('server.js', [], dir, appPassword);
      assert.equal(blocked.status, 78);
      assert.match(blocked.stderr, /migration-required/);
      assert(!appPassword || !blocked.stderr.includes(appPassword));
      const bad = join(root, 'divergent');
      fs.mkdirSync(bad);
      const altered = Buffer.from(before);
      altered.writeUInt32BE(999, 60);
      fs.writeFileSync(join(bad, 'games.db'), altered);
      const unknown = invoke('server.js', [], bad, appPassword);
      assert.equal(unknown.status, 78);
      assert.match(unknown.stderr, /unknown-schema/);
      assert.deepEqual(fs.readFileSync(join(bad, 'games.db')), altered);
      const inspect = invoke('maintenance/cli.js', ['inspect', '--copy', dir], missing);
      assert.equal(inspect.status, 0, inspect.stdout);
      const report = JSON.parse(inspect.stdout);
      assert.equal(report.schema, version);
      fs.writeFileSync(manifest, inspect.stdout);
      const verify = () => invoke('maintenance/cli.js', ['verify', '--copy', dir, '--against', manifest], missing);
      assert.equal(verify().status, 0);
      const target = join(root, 'v20');
      const migrate = ['migrate', '--copy', dir, '--against', manifest, '--target', target];
      const noTerminal = invoke('maintenance/cli.js', migrate, missing, appPassword);
      assert.equal(noTerminal.status, 1);
      assert.match(noTerminal.stdout, /LOCAL_TERMINAL_REQUIRED/);
      assert.equal(fs.existsSync(target), false);
      const interrupt = !withLogin && process.platform !== 'win32';
      if (interrupt) {
        migrateFixture(dir, manifest, target, true);
        assert.equal(verify().status, 0);
        const scratch = fs.readdirSync(root).find(name => name.startsWith('.atlas-v20-'));
        assert.ok(scratch);
        const interrupted = invoke('maintenance/cli.js', ['verify', '--copy', join(root, scratch), '--against', manifest], missing);
        assert.equal(interrupted.status, 0, interrupted.stdout);
      }
      migrateFixture(dir, manifest, target, false);
      const confirm = invoke('maintenance/cli.js', ['verify', '--copy', target, '--against', manifest], missing);
      assert.equal(confirm.status, 0, confirm.stdout);
      const replay = invoke('maintenance/cli.js', migrate, missing, appPassword);
      assert.equal(replay.status, 0, replay.stdout);
      assert.equal(JSON.parse(replay.stdout).result, 'already-verified');
      const blockedV20 = invoke('server.js', [], target, appPassword);
      assert.equal(blockedV20.status, 78);
      assert.match(blockedV20.stderr, /validation-required/);
      assert.deepEqual(fs.readFileSync(file), before);
      assert.deepEqual(fs.readdirSync(dir), entries);
      fs.writeFileSync(join(dir, 'covers', 'cover.png'), 'changed');
      assert.equal(verify().status, 1);
      console.log(JSON.stringify({ version, withLogin, tables: Object.keys(report.tables).length,
        files: report.media.count, server: blocked.status, unchanged: true, mutationDetected: true,
        target: 13, replay: true, interruptedAndRetried: interrupt }));
    } finally { fixture.cleanup(); }
  }
}
