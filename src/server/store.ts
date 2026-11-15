import fsp from 'fs/promises';
import path from 'path';
import logger from './logger';

/**
 * Tiny JSON document store.
 *
 * Data lives outside the source tree (DATA_DIR, default ./data) so runtime
 * records — including personal data — are never committed or served as static
 * files. Writes are serialized per table and replaced atomically (tmp + rename)
 * so a crash mid-write cannot truncate a table.
 */

const TABLE_RE = /^[a-z_][a-z0-9_]{0,63}$/;

export const DEFAULT_DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));

export function isValidTableName(table: string): boolean {
  return TABLE_RE.test(table);
}

export class JsonStore {
  private cache = new Map<string, unknown[]>();
  private queues = new Map<string, Promise<unknown>>();
  private readonly dir: string;

  constructor(dir: string = DEFAULT_DATA_DIR) {
    this.dir = path.resolve(dir);
  }

  async init(): Promise<void> {
    await fsp.mkdir(this.dir, { recursive: true, mode: 0o700 });
  }

  get directory(): string {
    return this.dir;
  }

  private file(table: string): string {
    if (!isValidTableName(table)) {
      throw new Error(`invalid table name: ${String(table)}`);
    }
    return path.join(this.dir, `${table}.json`);
  }

  private async readFromDisk(table: string): Promise<unknown[]> {
    try {
      const raw = await fsp.readFile(this.file(table), 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        logger.error(`store: failed to read ${table}: ${(err as Error).message}`);
      }
      return [];
    }
  }

  private async persist(table: string, rows: unknown[]): Promise<void> {
    const target = this.file(table);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(rows, null, 2), { mode: 0o600 });
    await fsp.rename(tmp, target);
    this.cache.set(table, rows);
  }

  async read<T = Record<string, unknown>>(table: string): Promise<T[]> {
    const cached = this.cache.get(table);
    if (cached) return cached as T[];
    const rows = await this.readFromDisk(table);
    this.cache.set(table, rows);
    return rows as T[];
  }

  async write<T = Record<string, unknown>>(table: string, rows: T[]): Promise<void> {
    await this.mutate(table, () => ({ rows, result: undefined }));
  }

  /**
   * Serialized read-modify-write. `fn` receives the current rows (fresh from
   * disk) and returns the rows to persist plus a result to hand back.
   */
  // The store is schema-agnostic JSON; rows are validated by the caller's rules.
  async mutate<T>(
    table: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fn: (rows: any[]) => { rows: any[]; result: T } | Promise<{ rows: any[]; result: T }>,
  ): Promise<T> {
    const run = async (): Promise<T> => {
      const rows = await this.readFromDisk(table);
      const { rows: next, result } = await fn(rows);
      await this.persist(table, next);
      return result;
    };
    const previous = this.queues.get(table) ?? Promise.resolve();
    const pending = previous.then(run, run);
    this.queues.set(
      table,
      pending.then(
        () => undefined,
        () => undefined,
      ),
    );
    return pending as Promise<T>;
  }

  /** Test seam: forget cached rows (on-disk data remains). */
  clearCache(): void {
    this.cache.clear();
  }
}

export const store = new JsonStore();
