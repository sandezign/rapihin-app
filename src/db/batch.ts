import type { SQL } from "drizzle-orm";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";
import type { Database } from "./client";

const dialect = new SQLiteAsyncDialect();

/**
 * Runs statements as one D1 transaction: all of them apply, or none do.
 * Returns the number of rows each one changed. Drizzle's own `db.batch` cannot
 * take raw SQL on D1, and conditional inserts need raw SQL.
 */
export const runAtomically = async (
  db: Database,
  statements: SQL[]
): Promise<number[]> => {
  const results = await db.$client.batch(
    statements.map((statement) => {
      const query = dialect.sqlToQuery(statement);
      return db.$client.prepare(query.sql).bind(...query.params);
    })
  );
  return results.map((result) => result.meta.changes);
};
