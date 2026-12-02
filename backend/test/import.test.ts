import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Writable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { PRESELECT_THRESHOLD, normalizeTitle, titleSimilarity } from '../src/importMatch.js';
import type { MetadataDetails, MetadataProvider, MetadataSearchResult } from '../src/rawg.js';
import { PNG_1PX, setup, type TestContext } from './helpers.js';

const BOUNDARY = '----importtest';
/** Distinctive bytes after the PNG header: must never reach disk or logs. */
const MARKER = 'SECRET-PHOTO-MARKER-8431';
const PHOTO = Buffer.concat([PNG_1PX, Buffer.from(MARKER)]);

function multipartBody(file: Buffer, name = 'file'): Buffer {
  return Buffer.concat([
    Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="${name}"; filename="${MARKER}.png"\r\nContent-Type: image/png\r\n\r\n`),
    file,
    Buffer.from(`\r\n--${BOUNDARY}--\r\n`),
  ]);
}
const MP_HEADERS = { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` };

interface FakeOcr {
  url: string;
  hits: number;
  aborted: number;
  health: boolean;
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void;
  close(): Promise<void>;
}

async function fakeOcr(): Promise<FakeOcr> {
  const f: FakeOcr = {
    url: '',
    hits: 0,
    aborted: 0,
    health: true,
    handler: (_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ image: { width: 1, height: 1 }, lines: [], candidates: [] }));
    },
    close: async () => undefined,
  };
  const server = http.createServer((req, res) => {
    if (req.url === '/health') {
      res.statusCode = f.health ? 200 : 500;
      return res.end('{"status":"ok","busy":false}');
    }
    f.hits++;
    req.on('close', () => {
      if (!res.writableFinished) f.aborted++;
    });
    req.resume();
    req.on('end', () => f.handler(req, res));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  f.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  f.close = () => new Promise((r) => { server.closeAllConnections(); server.close(() => r()); });
  return f;
}

const cand = (text: string, confidence = 0.9, platformHint: string | null = null) => ({
  text, confidence, box: [0, 0, 1, 1], platformHint,
});
const reply = (body: unknown) => (_req: http.IncomingMessage, res: http.ServerResponse) => {
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(body));
};

class Rawg implements MetadataProvider {
  titles = new Map<string, string[]>();
  delay = (_q: string): number => 0;
  searches: string[] = [];
  async search(q: string): Promise<MetadataSearchResult[]> {
    this.searches.push(q);
    const d = this.delay(q);
    if (d > 0) await new Promise((r) => setTimeout(r, d));
    return (this.titles.get(q) ?? []).map((title, i) => ({
      rawgId: 100 + i, title, releaseDate: '2013-01-01', coverUrl: null, platforms: ['PlayStation 4'],
    }));
  }
  async getGame(): Promise<MetadataDetails | undefined> { return undefined; }
}

// os.tmpdir() honours TMPDIR on every call, so the test can point the process at a private,
// initially empty directory and assert that the import code leaves nothing in it. This does not
// depend on what other processes do in the shared OS temp dir.
function tmpEntries(dir: string): string[] {
  return fs.readdirSync(dir);
}

describe('import config and similarity', () => {
  it('reads OCR_URL, empty means off', () => {
    expect(loadConfig({}).ocrUrl).toBeUndefined();
    expect(loadConfig({ OCR_URL: '  ' }).ocrUrl).toBeUndefined();
    expect(loadConfig({ OCR_URL: ' http://ocr:8000 ' }).ocrUrl).toBe('http://ocr:8000');
  });

  it('normalises titles', () => {
    expect(normalizeTitle('Pokémon: Let’s Go, Pikachu!')).toBe('pokemon let s go pikachu');
    expect(normalizeTitle('Ratchet & Clank')).toBe('ratchet and clank');
  });

  // Fixtures for the threshold (0.6): (detected, RAWG title, should be preselected).
  const fixtures: [string, string, boolean][] = [
    ['THE LAST OF US', 'The Last of Us', true],
    ['THE LAST OF US', 'The Last of Us Part II', true],
    ['Uncharted 4', 'Uncharted 4: A Thief\'s End', false],
    ['GOD OF WAR', 'God of War', true],
    ['God of Wa', 'God of War', true],
    ['Zelda Breath of the Wild', 'The Legend of Zelda: Breath of the Wild', true],
    ['Mario Kart 8', 'Mario Kart 8 Deluxe', true],
    ['Fifa 23', 'FIFA 23', true],
    ['Ratchet Clank', 'Ratchet & Clank', true],
    ['Bloodborne', 'Blood Bowl', false],
    ['Journey', 'Journey to the Savage Planet', false],
    ['Gran Turismo', 'Grand Theft Auto V', false],
    ['Rayman', 'Rayman Legends', false],
  ];
  it.each(fixtures)('similarity %s vs %s', (detected, title, expected) => {
    expect(titleSimilarity(detected, title) >= PRESELECT_THRESHOLD).toBe(expected);
  });
});

describe('import API', () => {
  let ctx: TestContext;
  let ocr: FakeOcr;
  let rawg: Rawg;
  let logs: string;

  const post = (body: Buffer = multipartBody(PHOTO), headers: Record<string, string> = MP_HEADERS) =>
    ctx.app.inject({ method: 'POST', url: '/api/import/photo', headers, payload: body });

  async function start(opts: { rawg?: boolean; ocrOpts?: Record<string, unknown>; appPassword?: string } = {}) {
    logs = '';
    const stream = new Writable({ write(chunk, _e, cb) { logs += chunk.toString(); cb(); } });
    ctx = await setup({
      metadata: opts.rawg === false ? undefined : rawg,
      appPassword: opts.appPassword,
      logger: { level: 'trace', stream },
      ocr: { url: ocr.url, ...opts.ocrOpts },
    });
  }

  beforeEach(async () => {
    ocr = await fakeOcr();
    rawg = new Rawg();
  });
  afterEach(async () => {
    await ctx?.close();
    await ocr.close();
  });

  describe('status', () => {
    it('is off without OCR_URL', async () => {
      ctx = await setup();
      expect((await ctx.app.inject('/api/import/status')).json()).toEqual({ enabled: false });
      expect((await post()).statusCode).toBe(503);
    });

    it('is on when ocr answers /health, off when it does not, cached for the TTL', async () => {
      await start({ ocrOpts: { healthTtlMs: 150 } });
      expect((await ctx.app.inject('/api/import/status')).json()).toEqual({ enabled: true });
      ocr.health = false;
      expect((await ctx.app.inject('/api/import/status')).json()).toEqual({ enabled: true }); // cached
      await new Promise((r) => setTimeout(r, 200));
      expect((await ctx.app.inject('/api/import/status')).json()).toEqual({ enabled: false });
    });

    it('is off when ocr is unreachable', async () => {
      await ocr.close();
      await start();
      expect((await ctx.app.inject('/api/import/status')).json()).toEqual({ enabled: false });
      ocr = await fakeOcr();
    });
  });

  it('returns rows with matches, preselected and platform hints', async () => {
    ocr.handler = reply({ candidates: [cand('THE LAST OF US', 0.97, 'PS4'), cand('Zzyzx Quest', 0.7), cand('Rayman', 0.8)] });
    rawg.titles.set('THE LAST OF US', ['The Last of Us', 'The Last of Us Part II', 'Other', 'Fourth']);
    rawg.titles.set('Zzyzx Quest', ['Completely Different']);
    await start();
    const res = await post();
    expect(res.statusCode).toBe(200);
    const { candidates } = res.json();
    expect(candidates).toHaveLength(3);
    expect(candidates[0]).toMatchObject({ id: 1, detectedText: 'THE LAST OF US', confidence: 0.97, platformHint: 'PS4', preselected: true });
    expect(candidates[0].matches).toHaveLength(3);
    expect(candidates[0].matches[0]).toEqual({ rawgId: 100, title: 'The Last of Us', releaseDate: '2013-01-01', coverUrl: null, platforms: ['PlayStation 4'] });
    expect(candidates[1]).toMatchObject({ preselected: false, platformHint: null });
    expect(candidates[1].matches).toHaveLength(1);
    expect(candidates[2]).toMatchObject({ preselected: false, matches: [] });
  });

  it('gives empty matches and no preselection without a RAWG key', async () => {
    ocr.handler = reply({ candidates: [cand('God of War')] });
    await start({ rawg: false });
    const { candidates } = (await post()).json();
    expect(candidates).toEqual([{ id: 1, detectedText: 'God of War', confidence: 0.9, platformHint: null, preselected: false, matches: [] }]);
  });

  it('caps rows at 60 and searches with concurrency 3', async () => {
    ocr.handler = reply({ candidates: Array.from({ length: 70 }, (_, i) => cand(`Game number ${i}`)) });
    let running = 0;
    let peak = 0;
    rawg.delay = () => 1;
    const orig = rawg.search.bind(rawg);
    rawg.search = async (q) => { running++; peak = Math.max(peak, running); try { return await orig(q); } finally { running--; } };
    await start();
    const { candidates } = (await post()).json();
    expect(candidates).toHaveLength(60);
    expect(rawg.searches).toHaveLength(60);
    expect(peak).toBe(3);
  });

  it('leaves candidates unsearched after the RAWG budget with empty matches', async () => {
    ocr.handler = reply({ candidates: ['Alpha One', 'Beta Two', 'Gamma Three', 'Delta Four', 'Epsilon Five'].map((t) => cand(t)) });
    for (const t of ['Alpha One', 'Beta Two', 'Gamma Three', 'Delta Four', 'Epsilon Five']) rawg.titles.set(t, [t]);
    rawg.delay = (q) => (q === 'Alpha One' ? 0 : 5000); // 1 fast, then slow ones hold the 3 workers
    await start({ ocrOpts: { rawgBudgetMs: 300 } });
    const t0 = Date.now();
    const res = await post();
    expect(Date.now() - t0).toBeLessThan(2000);
    const { candidates } = res.json();
    expect(candidates).toHaveLength(5);
    expect(candidates[0]).toMatchObject({ preselected: true });
    expect(candidates[0].matches).toHaveLength(1);
    for (const c of candidates.slice(1)) expect(c).toMatchObject({ preselected: false, matches: [] });
    expect(rawg.searches).not.toContain('Epsilon Five'); // the 5th never started
  });

  it('keeps the row when one RAWG search fails', async () => {
    ocr.handler = reply({ candidates: [cand('Broken Game'), cand('God of War')] });
    rawg.titles.set('God of War', ['God of War']);
    const orig = rawg.search.bind(rawg);
    rawg.search = async (q) => { if (q === 'Broken Game') throw new Error('boom'); return orig(q); };
    await start();
    const { candidates } = (await post()).json();
    expect(candidates[0]).toMatchObject({ matches: [], preselected: false });
    expect(candidates[1]).toMatchObject({ preselected: true });
  });

  describe('errors', () => {
    it('413 over 15 MiB', async () => {
      await start();
      const res = await post(multipartBody(Buffer.concat([PNG_1PX, Buffer.alloc(15 * 1024 * 1024)])));
      expect(res.statusCode).toBe(413);
      expect(res.json()).toHaveProperty('error');
      expect(ocr.hits).toBe(0);
    });

    it('413 when the Content-Length is far over the limit', async () => {
      await start();
      expect((await post(Buffer.alloc(17 * 1024 * 1024, 1))).statusCode).toBe(413);
    });

    it('415 for a file that is not JPEG, PNG or WebP (the extension does not matter)', async () => {
      await start();
      const res = await post(multipartBody(Buffer.from('GIF89a not accepted')));
      expect(res.statusCode).toBe(415);
      expect(ocr.hits).toBe(0);
    });

    it('415 for a non-multipart body, 400 for a wrong field name', async () => {
      await start();
      expect((await post(Buffer.from('x'), { 'content-type': 'application/octet-stream' })).statusCode).toBe(415);
      expect((await post(multipartBody(PHOTO, 'photo'))).statusCode).toBe(400);
    });

    it('429 with Retry-After while another analysis runs, then works again', async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => { release = r; });
      ocr.handler = (_req, res) => { void gate.then(() => reply({ candidates: [] })(_req, res)); };
      await start();
      const first = post();
      await new Promise((r) => setTimeout(r, 100));
      const second = await post();
      expect(second.statusCode).toBe(429);
      expect(second.headers['retry-after']).toBeDefined();
      release();
      expect((await first).statusCode).toBe(200);
      expect((await post()).statusCode).toBe(200);
    });

    it('relays a busy ocr as 429 with Retry-After', async () => {
      ocr.handler = (_req, res) => { res.statusCode = 429; res.setHeader('retry-after', '7'); res.end('{"error":"busy"}'); };
      await start();
      const res = await post();
      expect(res.statusCode).toBe(429);
      expect(res.headers['retry-after']).toBe('7');
    });

    it('503 when ocr is down', async () => {
      await ocr.close();
      await start();
      const res = await post();
      expect(res.statusCode).toBe(503);
      expect(res.json()).toEqual({ error: 'Photo analysis unavailable' });
      ocr = await fakeOcr();
    });

    it('503 when ocr fails', async () => {
      ocr.handler = (_req, res) => { res.statusCode = 500; res.end('{"error":"x"}'); };
      await start();
      expect((await post()).statusCode).toBe(503);
    });

    it('504 when ocr is too slow', async () => {
      ocr.handler = () => undefined; // never answers
      await start({ ocrOpts: { timeoutMs: 200 } });
      const res = await post();
      expect(res.statusCode).toBe(504);
      expect(res.json()).toEqual({ error: 'Photo analysis timed out' });
      // The slot is free again.
      ocr.handler = reply({ candidates: [] });
      expect((await post()).statusCode).toBe(200);
    });

    it('rate limits to 10 photos per 10 minutes', async () => {
      await start();
      for (let i = 0; i < 10; i++) expect((await post()).statusCode).toBe(200);
      expect((await post()).statusCode).toBe(429);
    });
  });

  it('aborts the OCR call when the client disconnects', async () => {
    ocr.handler = () => undefined; // hangs until aborted
    await start();
    await ctx.app.listen({ port: 0, host: '127.0.0.1' });
    const port = (ctx.app.server.address() as AddressInfo).port;
    const req = http.request({ port, host: '127.0.0.1', method: 'POST', path: '/api/import/photo', headers: { ...MP_HEADERS, 'content-length': multipartBody(PHOTO).length } });
    req.on('error', () => undefined);
    req.end(multipartBody(PHOTO));
    const until = async (cond: () => boolean) => { for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 20)); };
    await until(() => ocr.hits === 1);
    expect(ocr.hits).toBe(1);
    req.destroy();
    await until(() => ocr.aborted === 1);
    expect(ocr.aborted).toBe(1);
    // The analysis slot is released.
    ocr.handler = reply({ candidates: [] });
    for (let i = 0; i < 50; i++) {
      if ((await post()).statusCode === 200) return;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('slot never released');
  });

  it('requires login when APP_PASSWORD is set', async () => {
    await start({ appPassword: 'pw-123' });
    expect((await ctx.app.inject('/api/import/status')).statusCode).toBe(401);
    expect((await post()).statusCode).toBe(401);
    expect(ocr.hits).toBe(0);
    const login = await ctx.app.inject({ method: 'POST', url: '/api/login', payload: { password: 'pw-123' } });
    const cookie = String(login.headers['set-cookie']).split(';')[0];
    expect((await ctx.app.inject({ url: '/api/import/status', headers: { cookie } })).json()).toEqual({ enabled: true });
    expect((await post(multipartBody(PHOTO), { ...MP_HEADERS, cookie })).statusCode).toBe(200);
  });

  it('writes no file and logs no photo bytes or text, on success and on every error', async () => {
    ocr.handler = reply({ candidates: [cand('Hidden Detected Title')] });
    rawg.titles.set('Hidden Detected Title', ['Hidden Detected Title']);
    await start();
    const privateTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'games-test-tmp-'));
    const savedTmp = process.env.TMPDIR;
    process.env.TMPDIR = privateTmp;
    const dataBefore = fs.readdirSync(ctx.dataDir).sort();
    const sizeBefore = (d: string) => fs.readdirSync(d, { recursive: true }).length;
    const dataCount = sizeBefore(ctx.dataDir);

    expect((await post()).statusCode).toBe(200);
    expect((await post(multipartBody(Buffer.from('GIF89a' + MARKER)))).statusCode).toBe(415);
    expect((await post(multipartBody(Buffer.concat([PNG_1PX, Buffer.alloc(15 * 1024 * 1024)])))).statusCode).toBe(413);
    ocr.handler = (_req, res) => { res.statusCode = 500; res.end(MARKER); };
    expect((await post()).statusCode).toBe(503);
    ocr.handler = () => undefined;

    if (savedTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = savedTmp;
    expect(tmpEntries(privateTmp)).toEqual([]);
    fs.rmSync(privateTmp, { recursive: true, force: true });
    expect(fs.readdirSync(ctx.dataDir).sort()).toEqual(dataBefore);
    expect(sizeBefore(ctx.dataDir)).toBe(dataCount);
    for (const needle of [MARKER, PNG_1PX.toString('base64'), PNG_1PX.toString('latin1'), 'Hidden Detected Title']) {
      expect(logs).not.toContain(needle);
    }
    expect(logs).toContain('photo import analysed');
    expect(logs).toMatch(/"candidates":1/);
  });
});
