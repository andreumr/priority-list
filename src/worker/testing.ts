import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

type Param = string | number | null;

/**
 * Minimal in-memory stand-in for the parts of the D1 API the Worker uses, running the real
 * migration SQL on SQLite. Tests only.
 */
export function createTestDb(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const dir = join(process.cwd(), 'migrations');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(join(dir, file), 'utf8'));
  }

  const makeStatement = (sql: string, params: Param[] = []) => ({
    bind: (...args: Param[]) => makeStatement(sql, args),
    first: async () => (sqlite.prepare(sql).get(...params) as unknown) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...params) as unknown[] }),
    run: async () => {
      const r = sqlite.prepare(sql).run(...params);
      return { meta: { changes: Number(r.changes) } };
    },
  });

  const db = {
    prepare: (sql: string) => makeStatement(sql),
    batch: async (stmts: Array<{ run: () => Promise<unknown> }>) => {
      sqlite.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db as unknown as D1Database;
}
