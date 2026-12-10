import { DatabaseSync } from 'node:sqlite';
import { D1DatabaseLike, D1PreparedStatementLike } from './d1.driver.js';

/** D1's limit on bound parameters per statement. */
const D1_MAX_PARAMS = 100;

/**
 * An in-memory stand-in for Cloudflare's `D1Database`, over `node:sqlite`, so
 * D1Driver is tested without booting a Worker runtime. It keeps the two D1
 * rules the driver must respect: at most 100 bound parameters per statement,
 * and no BEGIN/COMMIT (batch() is the transaction).
 */
export class FakeD1Database implements D1DatabaseLike {
  private readonly db = new DatabaseSync(':memory:');

  prepare(sql: string): D1PreparedStatementLike {
    if (/^\s*(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\b/i.test(sql)) {
      throw new Error(`D1 does not support explicit transactions: ${sql}`);
    }
    return this.statement(sql, []);
  }

  async batch(statements: D1PreparedStatementLike[]): Promise<unknown[]> {
    this.db.exec('BEGIN');
    try {
      const results: unknown[] = [];
      for (const statement of statements) {
        results.push(await statement.run());
      }
      this.db.exec('COMMIT');
      return results;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private statement(sql: string, values: unknown[]): D1PreparedStatementLike {
    const prepared = () => {
      if (values.length > D1_MAX_PARAMS) {
        throw new Error(`D1_ERROR: too many SQL variables (${values.length} > ${D1_MAX_PARAMS})`);
      }
      return { stmt: this.db.prepare(sql), params: values.map(toSqlite) };
    };

    return {
      bind: (...bound: unknown[]) => this.statement(sql, bound),
      all: async <T>() => {
        const { stmt, params } = prepared();
        return { results: stmt.all(...params) as T[] };
      },
      first: async <T>() => {
        const { stmt, params } = prepared();
        return (stmt.get(...params) as T | undefined) ?? null;
      },
      run: async () => {
        const { stmt, params } = prepared();
        return { meta: { changes: Number(stmt.run(...params).changes) } };
      },
    };
  }
}

// D1 stores booleans as 0/1 and undefined as NULL; node:sqlite rejects both
function toSqlite(value: unknown): null | number | bigint | string | Uint8Array {
  if (value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value as null | number | bigint | string | Uint8Array;
}
