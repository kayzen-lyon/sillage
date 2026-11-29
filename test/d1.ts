// Base SQLite en mémoire qui imite les méthodes de D1 utilisées par le Worker.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function nouvelleBase() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../worker/schema.sql", import.meta.url), "utf8"));
  const instruction = (sql: string, args: unknown[] = []) => ({
    bind: (...valeurs: unknown[]) => instruction(sql, valeurs),
    run: async () => {
      db.prepare(sql).run(...(args as never[]));
      return { success: true };
    },
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) }),
    first: async () => db.prepare(sql).get(...(args as never[])) ?? null,
  });
  return { db, d1: { prepare: (sql: string) => instruction(sql) } as unknown as D1Database };
}
