import { afterEach, describe, expect, it, vi } from 'vitest';
import { IgdbClient, IgdbQueue } from '../src/igdb.js';
import { CLIENT_ID, CLIENT_SECRET, FakeIgdb, openQueue } from './igdbHelpers.js';

const client = (fake: FakeIgdb, opts: ConstructorParameters<typeof IgdbClient>[2] = {}) =>
  new IgdbClient(CLIENT_ID, CLIENT_SECRET, { fetchFn: fake.fetch, queue: openQueue(), retryDelayMs: 1, ...opts });

describe('Twitch token', () => {
  it('is requested once, shared by concurrent calls, and sent to IGDB', async () => {
    const fake = new FakeIgdb();
    const c = client(fake);
    await Promise.all([c.searchGames('a'), c.searchGames('b')]);
    await c.searchGames('c');
    expect(fake.tokens).toHaveLength(1);
    expect(fake.calls.map((x) => x.token)).toEqual(Array(3).fill(`Bearer ${fake.tokens[0]}`));
    expect(Object.fromEntries(fake.tokenUrls[0].searchParams)).toEqual({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: 'client_credentials',
    });
  });

  it('is refreshed when less than 5 minutes remain', async () => {
    const fake = new FakeIgdb();
    fake.expiresIn = 3600;
    let now = 0;
    const c = client(fake, { now: () => now });
    await c.searchGames('a');
    now = 55 * 60 * 1000;
    await c.searchGames('a');
    expect(fake.tokens).toHaveLength(1);
    now += 1;
    await c.searchGames('a');
    expect(fake.tokens).toHaveLength(2);
  });

  it('is renewed once after a 401 and the call retried once', async () => {
    const fake = new FakeIgdb();
    const c = client(fake);
    await c.searchGames('a');
    fake.apiStatuses = [401];
    await expect(c.searchGames('a')).resolves.toEqual([]);
    expect(fake.tokens).toHaveLength(2);
    expect(fake.calls.at(-1)?.token).toBe(`Bearer ${fake.tokens[1]}`);

    const before = fake.calls.length;
    fake.apiStatuses = [401, 401, 401];
    await expect(c.searchGames('a')).rejects.toMatchObject({ statusCode: 502 });
    expect(fake.calls.length - before).toBe(2);
  });

  it('retries an IGDB 429 once, then reports it with Retry-After', async () => {
    const fake = new FakeIgdb();
    const c = client(fake);
    fake.apiStatuses = [429];
    await expect(c.searchGames('a')).resolves.toEqual([]);
    expect(fake.calls).toHaveLength(2);
    fake.apiStatuses = [429, 429];
    await expect(c.searchGames('a')).rejects.toMatchObject({ statusCode: 429, retryAfter: 2 });
    expect(fake.calls).toHaveLength(4);
  });

  it('maps a timeout to 504 and other failures to 502', async () => {
    const fake = new FakeIgdb();
    let mode: 'hang' | 'down' | 'html' = 'hang';
    const c = new IgdbClient(CLIENT_ID, CLIENT_SECRET, {
      queue: openQueue(),
      timeoutMs: 20,
      fetchFn: async (input, init) => {
        if (String(input).includes('twitch')) return fake.fetch(input, init);
        if (mode === 'down') throw new TypeError('fetch failed');
        if (mode === 'html') return new Response('<html>', { status: 200 });
        return new Promise((_r, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)));
      },
    });
    await expect(c.searchGames('a')).rejects.toMatchObject({ statusCode: 504, message: 'IGDB timed out' });
    mode = 'down';
    await expect(c.searchGames('a')).rejects.toMatchObject({ statusCode: 502, message: 'IGDB is unreachable' });
    mode = 'html';
    await expect(c.searchGames('a')).rejects.toMatchObject({ statusCode: 502 });
  });

  it('cannot be broken out of the quoted search text', async () => {
    const fake = new FakeIgdb();
    const c = client(fake);
    await c.searchGames('a"; fields *; \\ where id > 0;\n"');
    expect(fake.calls[0].body.startsWith('search "a ; fields *; where id > 0;"; fields name,')).toBe(true);
    await c.searchPlatformLogos('x"*');
    expect(fake.calls[1].body).toContain('where name ~ *"x"*;');
    await expect(c.searchGames('""')).resolves.toEqual([]);
    expect(fake.calls).toHaveLength(2);
  });
});

describe('IGDB queue', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Tasks that stay pending until released. */
  function tasks(queue: IgdbQueue) {
    const releases: (() => void)[] = [];
    const startedAt: number[] = [];
    const add = () =>
      queue.run(
        () =>
          new Promise<void>((resolve) => {
            startedAt.push(Date.now());
            releases.push(resolve);
          }),
      );
    return { add, releases, startedAt };
  }

  it('starts at most 4 calls per rolling second', async () => {
    vi.useFakeTimers({ now: 0 });
    const queue = new IgdbQueue({ now: () => Date.now() });
    const startedAt: number[] = [];
    const all = Array.from({ length: 10 }, () => queue.run(async () => void startedAt.push(Date.now())));
    await vi.advanceTimersByTimeAsync(0);
    expect(startedAt).toEqual([0, 0, 0, 0]);
    await vi.advanceTimersByTimeAsync(999);
    expect(startedAt).toHaveLength(4);
    await vi.advanceTimersByTimeAsync(1001);
    await Promise.all(all);
    expect(startedAt).toEqual([0, 0, 0, 0, 1000, 1000, 1000, 1000, 2000, 2000]);
  });

  it('keeps at most 4 calls in flight and frees the slot when one fails', async () => {
    vi.useFakeTimers({ now: 0 });
    const queue = new IgdbQueue({ now: () => Date.now() });
    const { add, releases, startedAt } = tasks(queue);
    const all = Array.from({ length: 5 }, add);
    await vi.advanceTimersByTimeAsync(5000);
    expect(startedAt).toHaveLength(4);
    releases[0]();
    await vi.advanceTimersByTimeAsync(0);
    expect(startedAt).toHaveLength(5);
    releases.slice(1).forEach((r) => r());
    await Promise.all(all);

    await vi.advanceTimersByTimeAsync(1000);
    await expect(queue.run(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(
      queue.run(() => {
        throw new Error('y');
      }),
    ).rejects.toThrow('y');
    await expect(queue.run(async () => 1)).resolves.toBe(1);
  });

  it('lets 100 calls wait and refuses the next with 429 and Retry-After 2', async () => {
    vi.useFakeTimers({ now: 0 });
    const queue = new IgdbQueue({ now: () => Date.now() });
    const { add, releases, startedAt } = tasks(queue);
    const all = Array.from({ length: 104 }, add);
    await expect(add()).rejects.toMatchObject({ statusCode: 429, retryAfter: 2 });
    for (let done = 0; done < 104; ) {
      await vi.advanceTimersByTimeAsync(1000);
      while (done < releases.length) releases[done++]();
    }
    await Promise.all(all);
    expect(startedAt).toHaveLength(104);
  });
});
