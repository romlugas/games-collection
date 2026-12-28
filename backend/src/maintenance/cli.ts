import { activate, recover } from './instance.js';
import fs from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { makeCandidate, type Credentials } from './candidate.js';
import { inspectCopy, verifyCopy } from './inventory.js';
import { check, InspectionError, regularFile } from './source.js';

const help = [
  'Atlas v20 | offline maintenance on a stopped copy only',
  '  inspect --copy <directory>',
  '  verify --copy <directory> --against <manifest.json>',
  '  migrate --copy <directory> --against <manifest.json> --target <new-directory>',
  '  init --target <new-directory>',
  '  activate --target <stopped-candidate> --against <v13-inspection.json>',
  '  recover --target <stopped-active-instance> (administrator only, local terminal)',
].join('\n');

const promptOwner: Credentials = async () => {
  check(process.stdin.isTTY && process.stderr.isTTY, 'LOCAL_TERMINAL_REQUIRED');
  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) process.stderr.write(chunk);
      done();
    },
  });
  const reader = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const cancel = new AbortController();
  reader.on('SIGINT', () => cancel.abort());
  reader.on('close', () => cancel.abort());
  const question = (label: string) => reader.question(label, { signal: cancel.signal });
  try {
    const login = await question('Administrator login: ');
    hidden = true;
    process.stderr.write('New password: ');
    const password = await question('');
    process.stderr.write('\nConfirm password: ');
    check(password === await question(''), 'PASSWORD_MISMATCH');
    return { login, password };
  } finally {
    reader.close();
    process.stderr.write('\n');
  }
};

function manifest(file: string): unknown {
  check(regularFile(file)!.size <= 64 * 1024, 'INVALID_MANIFEST');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export async function run(args: string[], print: (line: string) => void = console.log, ask = promptOwner): Promise<number> {
  const [op, option, dir, against, reference, targetOption, target] = args;
  if (args.length === 1 && op === '--help') {
    print(help);
    return 0;
  }
  if ((op==='activate'||op==='recover') && option!=='--target') {
    print('TARGET_REQUIRED');
    return 78;
  }
  try {
    if (option==='--target' && dir && op==='activate' && args.length===5 && against==='--against' && reference) {
      activate(dir,manifest(reference));
      print('{"state":"active"}');
      return 0;
    }
    if (option==='--target' && dir && op==='recover' && args.length===3) {
      await recover(dir,ask);
      print('{"recovered":true}');
      return 0;
    }
    if (op === 'init' && args.length === 3 && option === '--target' && dir) {
      print(JSON.stringify(await makeCandidate(null, dir, ask)));
      return 0;
    }
    if (dir && option === '--copy') {
      if (op === 'inspect' && args.length === 3) {
        const report = inspectCopy(dir);
        print(JSON.stringify(report, null, 2));
        return report.ok ? 0 : 1;
      }
      if (against === '--against' && reference) {
        if (op === 'verify' && args.length === 5) {
          const matches = verifyCopy(dir, manifest(reference));
          print(JSON.stringify({ matches }));
          return matches ? 0 : 1;
        }
        if (op === 'migrate' && args.length === 7 && targetOption === '--target' && target) {
          const source = { directory: dir, manifest: manifest(reference) };
          print(JSON.stringify(await makeCandidate(source, target, ask)));
          return 0;
        }
      }
    }
    print(help);
    return 64;
  } catch (error) {
    // Filesystem, JSON and database errors can contain private paths or row values.
    const fallback = op === 'migrate' || op === 'init' ? 'PREPARATION_FAILED' : 'INSPECTION_FAILED';
    print(JSON.stringify({ ok: false, error: error instanceof InspectionError ? error.message : fallback }));
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2));
}
