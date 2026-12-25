import test from "node:test";
import assert from "node:assert/strict";
import { makeApp, expire } from "./api.js";
import { database } from "./local.js";
const db = database(),
  env = { DB: db, ADMIN_EMAIL: "owner" };
const server = makeApp(env, (r) => r.get("who")).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
test.after(() => server.close());
const base = "http://127.0.0.1:" + server.address().port + "/api/";
async function call(path, body, who = "student", status = 200) {
  const r = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { who, "content-type": "application/json", "X-Exam": "1" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  assert.equal(r.status, status, JSON.stringify(data));
  return data;
}
const q = {
  section: 0,
  en: "two plus two?",
  hi: "दो और दो?",
  options: ["4", "3", "2", "1"],
  hindi: ["4", "3", "2", "1"],
  answer: 0,
  why: "four",
  reason: "चार",
};
const data = {
  questions: [q, { ...q, section: 1 }],
  title: "SSC",
  positive: 2,
  negative: 0.5,
  duration: 2,
  timers: null,
  start: 0,
  end: 0,
};
const create = async (p = data) =>
  (await call("admin/save", { publish: true, data: p }, "owner")).id;
test("access boundaries, draft visibility and immutable publish", async () => {
  await call("me", null, "", 401);
  await call("admin/bank", null, "student", 403);
  await call("admin/save", { data }, "student", 403);
  const { id } = await call("admin/save", { data }, "owner");
  assert.equal((await call("tests")).length, 0);
  await call("admin/save", { data, id, publish: true }, "owner");
  await call("admin/save", { data, id }, "owner", 409);
});
test("keys withheld, negative marking, rank and final submission", async () => {
  const path = "exam/" + (await create());
  const a = await call(path, { action: "start" });
  assert(!("answer" in a.questions[0] || "why" in a.questions[0]));
  for (const index of [0, 1])
    await call(path, { action: "answer", index, answer: index, marked: true });
  const r = await call(path, { action: "submit" });
  assert.equal(r.score, 1.5);
  assert.equal(r.rank, 1);
  assert.equal(
    (await call(path, { action: "answer", index: 1, answer: 0, marked: false }))
      .score,
    1.5,
  );
  await call(path, { action: "start" }, "another");
  assert.equal((await call(path, { action: "submit" }, "another")).rank, 2);
});
test("3 distinct warnings flag, freeze, log and exclude", async () => {
  const path = "exam/" + (await create());
  await call(path, { action: "start" });
  let r;
  for (const event of ["a", "a", "b", "c"])
    r = await call(path, { action: "violation", event, type: "Window blur" });
  assert.equal(r.status, "Flagged - Cheating Violation");
  assert.equal(r.rank, null);
  assert.equal((await call("admin/logs", null, "owner")).length, 3);
  assert.equal((await call(path, { action: "start" })).status, r.status);
});
test("schedule, section lock and server expiry", async () => {
  await call(
    "exam/" + (await create({ ...data, start: Date.now() + 999999 })),
    { action: "start" },
    "student",
    403,
  );
  const id = await create({ ...data, timers: [1, 1, 1, 1] }),
    path = "exam/" + id;
  await call(path, { action: "start" });
  await call(
    path,
    { action: "answer", index: 1, marked: false, answer: 0 },
    "student",
    409,
  );
  db.prepare("UPDATE attempts SET deadline=? WHERE paper=?")
    .bind(Date.now() - 1, id)
    .run();
  await expire(db);
  assert.equal((await call(path, { action: "sync" })).status, "Time expired");
});
test("Grok structured output and invalid count", async () => {
  const original = global.fetch;
  env.XAI_API_KEY = "dummy";
  global.fetch = (url, opt) => {
    if (url !== "https://api.x.ai/v1/responses") return original(url, opt);
    assert.equal(JSON.parse(opt.body).text.format.type, "json_schema");
    return Response.json({
      output: [
        {
          type: "message",
          content: [
            { type: "output_text", text: JSON.stringify({ questions: [q] }) },
          ],
        },
      ],
    });
  };
  try {
    const b = { section: 0, prompt: "math", count: 1 };
    assert.equal((await call("admin/generate", b, "owner"))[0].answer, 0);
    await call("admin/generate", { ...b, count: 2 }, "owner", 502);
  } finally {
    global.fetch = original;
  }
});
