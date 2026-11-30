// Base SQLite en mémoire qui imite les méthodes de Cloudflare D1 utilisées par le Worker.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export function d1(db: DatabaseSync): D1Database {
  const instruction = (sql: string, args: unknown[] = []) => ({
    bind: (...valeurs: unknown[]) => instruction(sql, valeurs),
    run: async () => {
      const r = db.prepare(sql).run(...(args as never[]));
      return { success: true, meta: { changes: Number(r.changes) } };
    },
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) }),
    first: async () => db.prepare(sql).get(...(args as never[])) ?? null,
  });
  return {
    prepare: (sql: string) => instruction(sql),
    batch: async (lots: { run: () => Promise<unknown> }[]) => {
      const resultats: unknown[] = [];
      for (const l of lots) resultats.push(await l.run());
      return resultats;
    },
  } as unknown as D1Database;
}

export function nouvelleBase() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../worker/schema.sql", import.meta.url), "utf8"));
  return { db, d1: d1(db) };
}
