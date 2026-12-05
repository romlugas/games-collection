import fs from 'node:fs';
import path from 'node:path';
import { IgdbClient, type IgdbClientOptions } from './igdb.js';

/** File in the data directory that holds credentials saved from the Settings screen (ADR-19). Not served over HTTP. */
export const IGDB_CREDENTIALS_FILE = 'igdb-credentials';

export interface IgdbCredentials {
  clientId: string;
  clientSecret: string;
}

export interface IgdbStatus {
  configured: boolean;
  /** `saved`: entered in Settings. `env`: IGDB_CLIENT_ID + IGDB_CLIENT_SECRET. A saved pair wins. */
  source: 'saved' | 'env' | 'none';
  /** Last 4 characters of the Client ID. Nothing of the secret is ever sent back. */
  hint: string | null;
}

export interface IgdbSettingsOptions {
  dataDir: string;
  envClientId?: string;
  envClientSecret?: string;
  /** Test hooks passed to every client. */
  client?: IgdbClientOptions;
  /** Told when the saved file exists but cannot be used. Receives a code only. */
  onReadError?: (code: string) => void;
}

const MIN_LENGTH_FOR_HINT = 12;

interface Active {
  credentials: IgdbCredentials;
  client: IgdbClient;
}

/** The IGDB credentials in force, changeable while the server runs. Never log or return the secret. */
export class IgdbSettings {
  private readonly file: string;
  private readonly envCredentials: IgdbCredentials | undefined;
  private readonly clientOptions: IgdbClientOptions;
  private saved: Active | undefined;
  private env: Active | undefined;

  constructor(opts: IgdbSettingsOptions) {
    this.file = path.join(opts.dataDir, IGDB_CREDENTIALS_FILE);
    this.clientOptions = opts.client ?? {};
    const clientId = opts.envClientId?.trim();
    const clientSecret = opts.envClientSecret?.trim();
    this.envCredentials = clientId && clientSecret ? { clientId, clientSecret } : undefined;
    this.env = this.envCredentials && this.activate(this.envCredentials);
    const stored = this.read(opts.onReadError);
    this.saved = stored && this.activate(stored);
  }

  /** Undefined when nothing is configured: IGDB is off. */
  client = (): IgdbClient | undefined => (this.saved ?? this.env)?.client;

  status(): IgdbStatus {
    const clientId = (this.saved ?? this.env)?.credentials.clientId;
    return {
      configured: clientId !== undefined,
      source: this.saved ? 'saved' : this.env ? 'env' : 'none',
      hint: clientId && clientId.length >= MIN_LENGTH_FOR_HINT ? clientId.slice(-4) : null,
    };
  }

  /** Checks the pair with Twitch, then stores it. Nothing changes when it is rejected or cannot be checked. */
  async save(credentials: IgdbCredentials): Promise<boolean> {
    const next = this.activate(credentials);
    if (!(await next.client.verify())) return false;
    this.write(credentials);
    this.saved = next;
    return true;
  }

  /** Forgets the saved pair; the environment variables, if both set, apply again. */
  remove(): void {
    fs.rmSync(this.file, { force: true });
    this.saved = undefined;
    // A new client: no token from before the change is reused.
    this.env = this.envCredentials && this.activate(this.envCredentials);
  }

  private activate(credentials: IgdbCredentials): Active {
    return { credentials, client: new IgdbClient(credentials.clientId, credentials.clientSecret, this.clientOptions) };
  }

  /** Atomic: a crash leaves either the old file or the new one, never half a file. */
  private write({ clientId, clientSecret }: IgdbCredentials): void {
    const tmp = `${this.file}.tmp`;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.rmSync(tmp, { force: true });
    try {
      // `wx`: always a new file, so the mode applies and no existing link is followed.
      fs.writeFileSync(tmp, `${JSON.stringify({ clientId, clientSecret })}\n`, { mode: 0o600, flag: 'wx', flush: true });
      fs.renameSync(tmp, this.file);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw err;
    }
  }

  /** An unreadable or malformed file must not stop the app: IGDB is optional. */
  private read(onError: IgdbSettingsOptions['onReadError']): IgdbCredentials | undefined {
    let text: string;
    try {
      text = fs.readFileSync(this.file, 'utf8');
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? 'UNKNOWN';
      if (code !== 'ENOENT') onError?.(code);
      return undefined;
    }
    try {
      const { clientId, clientSecret } = JSON.parse(text) as Partial<Record<keyof IgdbCredentials, unknown>>;
      if (typeof clientId === 'string' && clientId && typeof clientSecret === 'string' && clientSecret) {
        return { clientId, clientSecret };
      }
    } catch {
      // The parse error would quote the file content: report a code only.
    }
    onError?.('MALFORMED');
    return undefined;
  }
}
