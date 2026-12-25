// Loopback-only development harness. Never deployed by worker.js.
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { readFileSync } from "node:fs";
import { makeApp, expire } from "./api.js";
export function database(file = ":memory:") {
  const db = new DatabaseSync(file);
  db.exec(readFileSync("migrations/0001.sql", "utf8"));
  return {
    prepare(sql) {
      const s = db.prepare(sql);
      return {
        bind(...v) {
          return {
            first: () => s.get(...v),
            all: () => ({ results: s.all(...v) }),
            run: () => ({ meta: s.run(...v) }),
          };
        },
      };
    },
  };
}
if (process.argv[1]?.endsWith("local.js")) {
  const DB = database("practice.sqlite");
  const app = makeApp(
    { ...process.env, DB, ADMIN_EMAIL: "admin@local", local: true },
    (r) => (r.get("X-Demo") === "admin" ? "admin@local" : "student@local"),
  );
  app.use(express.static("dist"));
  setInterval(() => expire(DB), 30000);
  app.listen(8787, "127.0.0.1", () =>
    console.log("Local roles only • http://127.0.0.1:8787"),
  );
}
