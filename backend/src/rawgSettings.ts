import fs from 'node:fs';
import path from 'node:path';
import { RawgClient, type MetadataProvider } from './rawg.js';

/** File in the data directory that holds a key saved from the Settings screen (ADR-18). Not served over HTTP. */
export const RAWG_KEY_FILE = 'rawg-key';

export interface RawgKeyStatus {
  configured: boolean;
  /** `saved`: entered in Settings. `env`: RAWG_API_KEY. A saved key wins over the environment. */
  source: 'saved' | 'env' | 'none';
  /** Last 4 characters, to tell keys apart. The full key is never sent back. */
  hint: string | null;
}

export interface RawgSettingsOptions {
  dataDir: string;
  envKey?: string;
  /** Used instead of a client built from `envKey` (tests). */
  fallback?: MetadataProvider;
  fetchFn?: typeof fetch;
  /** Told when the saved key file exists but cannot be read. Receives the error code only. */
  onReadError?: (code: string) => void;
}

/** No hint for a very short value: 4 characters of it would give away too much. */
const MIN_LENGTH_FOR_HINT = 12;

/** The RAWG key in force, changeable while the server runs. Never log or return the key. */
export class RawgSettings {
  private readonly file: string;
  private readonly envKey: string | undefined;
  private readonly fetchFn: typeof fetch | undefined;
  private readonly fallback: MetadataProvider | undefined;
  private saved: { key: string; client: RawgClient } | undefined;

  constructor(opts: RawgSettingsOptions) {
    this.file = path.join(opts.dataDir, RAWG_KEY_FILE);
    this.envKey = opts.envKey?.trim() || undefined;
    this.fetchFn = opts.fetchFn;
    this.fallback = opts.fallback ?? (this.envKey ? this.client(this.envKey) : undefined);
    const key = this.read(opts.onReadError);
    if (key) this.saved = { key, client: this.client(key) };
  }

  /** Undefined when no key is configured: metadata lookup is off. */
  provider = (): MetadataProvider | undefined => this.saved?.client ?? this.fallback;

  status(): RawgKeyStatus {
    const key = this.saved?.key ?? this.envKey;
    return {
      configured: !!this.provider(),
      source: this.saved ? 'saved' : this.fallback ? 'env' : 'none',
      hint: key && key.length >= MIN_LENGTH_FOR_HINT ? key.slice(-4) : null,
    };
  }

  /** Checks the key with RAWG, then stores it. Nothing changes when RAWG rejects it or cannot be reached. */
  async save(key: string): Promise<boolean> {
    const client = this.client(key);
    if (!(await client.verifyKey())) return false;
    this.write(key);
    this.saved = { key, client };
    return true;
  }

  /** Forgets the saved key; RAWG_API_KEY, if set, applies again. */
  remove(): void {
    fs.rmSync(this.file, { force: true });
    this.saved = undefined;
  }

  /** Atomic: a crash leaves either the old file or the new one, never half a key. */
  private write(key: string): void {
    const tmp = `${this.file}.tmp`;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.rmSync(tmp, { force: true });
    try {
      // `wx`: always a new file, so the mode applies and no existing link is followed.
      fs.writeFileSync(tmp, `${key}\n`, { mode: 0o600, flag: 'wx', flush: true });
      fs.renameSync(tmp, this.file);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw err;
    }
  }

  private client(key: string): RawgClient {
    return new RawgClient(key, this.fetchFn);
  }

  /** An unreadable file must not stop the app: metadata lookup is optional. */
  private read(onError: RawgSettingsOptions['onReadError']): string | undefined {
    try {
      return fs.readFileSync(this.file, 'utf8').trim() || undefined;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? 'UNKNOWN';
      if (code !== 'ENOENT') onError?.(code);
      return undefined;
    }
  }
}
