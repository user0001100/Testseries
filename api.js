import express from "express";
import { z } from "zod";
const str = z.string().trim().min(1).max(4000),
  sec = z.int().min(0).max(3);
const question = z.object({
  section: sec,
  en: str,
  hi: str,
  options: z.array(str).length(4),
  hindi: z.array(str).length(4),
  answer: sec,
  why: str,
  reason: str,
});
const minutes = z.int().min(1).max(600);
const paper = z.object({
  title: str.max(140),
  duration: minutes,
  timers: z.array(minutes).length(4).nullable(),
  positive: z.number().positive().max(100),
  negative: z.number().nonnegative().max(100),
  start: z.int(),
  end: z.int(),
  questions: z.array(question).min(1).max(200),
});
function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(Error(message), { status });
}
const sql = (db, s, ...args) => db.prepare(s).bind(...args);
const one = (db, ...a) => sql(db, ...a).first();
const rows = async (db, ...a) => (await sql(db, ...a).all()).results;
const run = async (db, ...a) => (await sql(db, ...a).run()).meta;
const getPaper = async (db, id) =>
  JSON.parse(
    (await one(db, "SELECT data FROM papers WHERE id=? AND published=1", id))
      ?.data || "null",
  );
const parts = (p) =>
  [0, 1, 2, 3].filter((s) => p.questions.some((q) => q.section === s));
function stage(p, a, now) {
  let until = a.started;
  if (p.timers)
    for (const s of parts(p)) {
      until += 60000 * p.timers[s];
      if (now < until)
        return { section: s, until: Math.min(until, a.deadline) };
    }
  return { section: null, until: a.deadline };
}
function grade(p, state) {
  const sections = parts(p).map((section) => {
    let correct = 0,
      wrong = 0,
      blank = 0;
    p.questions.forEach((q, i) => {
      if (q.section !== section) return;
      const x = state.answers[i];
      if (x == null) blank++;
      else if (x === q.answer) correct++;
      else wrong++;
    });
    return {
      section,
      correct,
      wrong,
      blank,
      score: +(correct * p.positive - wrong * p.negative).toFixed(3),
    };
  });
  return {
    sections,
    score: +sections.reduce((n, s) => n + s.score, 0).toFixed(3),
  };
}
const flag = "Flagged - Cheating Violation";
async function commit(db, a, p, state, status, now) {
  const meta = await run(
    db,
    "UPDATE attempts SET state=?,rev=rev+1,finished=?,status=?,score=? WHERE id=? AND rev=? AND finished IS NULL",
    JSON.stringify(state),
    status ? Math.min(now, a.deadline) : null,
    status,
    status ? grade(p, state).score : null,
    a.id,
    a.rev,
  );
  return meta.changes;
}
export async function expire(db) {
  for (const a of await rows(
    db,
    "SELECT * FROM attempts WHERE finished IS NULL AND deadline<=? LIMIT 20",
    Date.now(),
  )) {
    await commit(
      db,
      a,
      await getPaper(db, a.paper),
      JSON.parse(a.state),
      "Time expired",
      a.deadline,
    );
  }
}
async function generate(env, body) {
  check(env.XAI_API_KEY, "Set the XAI_API_KEY Worker secret first.", 503);
  const { prompt, count, section } = z
    .object({ prompt: str, count: z.int().min(1).max(25), section: sec })
    .parse(body);
  const fields = {
    en: "string",
    hi: "string",
    options: "array",
    hindi: "array",
    answer: "integer",
    why: "string",
    reason: "string",
  };
  const obj = (properties) => ({
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const item = obj(
    Object.fromEntries(
      Object.entries(fields).map(([k, type]) => [
        k,
        type === "array" ? { type, items: { type: "string" } } : { type },
      ]),
    ),
  );
  const schema = obj({ questions: { type: "array", items: item } });
  const data = {
    model: env.XAI_MODEL || "grok-4.6",
    store: false,
    input: [
      {
        role: "system",
        content:
          "Write exactly " +
          count +
          " original SSC " +
          [
            "Reasoning",
            "General Awareness",
            "Quantitative Aptitude",
            "English Comprehension",
          ][section] +
          " MCQs. en and hi are the English and Hindi question. options and hindi contain exactly four distinct aligned choices. Keep tested English words intact. answer is the zero-based correct index. why and reason are numbered solution steps in English and Hindi respectively. Check calculations and avoid ambiguous choices.",
      },
      { role: "user", content: prompt },
    ],
    text: {
      format: { type: "json_schema", name: "exam", strict: true, schema },
    },
  };
  const resp = await fetch("https://api.x.ai/v1/responses", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.XAI_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  check(
    resp.ok,
    "Grok request failed (" + resp.status + "). Check key, model and credits.",
    502,
  );
  try {
    const out = (await resp.json()).output
      .find((o) => o.type === "message")
      .content.find((c) => c.type === "output_text");
    return z
      .array(question)
      .length(count)
      .parse(JSON.parse(out.text).questions.map((q) => ({ ...q, section })));
  } catch {
    check(
      false,
      "Incomplete or invalid Grok output. Try a smaller batch.",
      502,
    );
  }
}
export function makeApp(env, identity) {
  const app = express(),
    db = env.DB;
  app.disable("x-powered-by");
  app.use("/api", express.json({ limit: "1mb" }), async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET")
      check(
        req.is("application/json") && req.get("X-Exam") === "1",
        "Invalid request",
        403,
      );
    req.user = await identity(req);
    check(
      req.user,
      "Sign in through Cloudflare Access. Check team domain and audience settings.",
      401,
    );
    req.admin = req.user === env.ADMIN_EMAIL.toLowerCase();
    next();
  });
  app.get("/api/me", (r, s) =>
    s.json({ email: r.user, admin: r.admin, local: env.local === true }),
  );
  app.use("/api/admin", (r, s, n) => {
    check(r.admin, "Admin only", 403);
    n();
  });
  app.post("/api/admin/generate", async (r, s) =>
    s.json(await generate(env, r.body)),
  );
  app.get("/api/admin/bank", async (r, s) =>
    s.json(
      (await rows(db, "SELECT * FROM papers ORDER BY id DESC")).map((x) => ({
        ...x,
        data: JSON.parse(x.data),
      })),
    ),
  );
  app.post("/api/admin/save", async (r, s) => {
    const p = paper.parse(r.body.data),
      pub = r.body.publish === true ? 1 : 0;
    check(
      !p.end || p.end > Math.max(p.start, Date.now()),
      "End must be after start and in the future.",
    );
    check(
      p.questions.every((q) =>
        [q.options, q.hindi].every((o) => new Set(o).size === 4),
      ),
      "Use four distinct options in each language.",
    );
    check(
      new TextEncoder().encode(JSON.stringify(p)).length < 900000,
      "Paper too large.",
    );
    const id = r.body.id;
    const meta = id
      ? await run(
          db,
          "UPDATE papers SET title=?,published=?,data=? WHERE id=? AND published=0",
          p.title,
          pub,
          JSON.stringify(p),
          id,
        )
      : await run(
          db,
          "INSERT INTO papers(title,published,data) VALUES(?,?,?)",
          p.title,
          pub,
          JSON.stringify(p),
        );
    check(
      meta.changes,
      "Published tests are immutable. Duplicate to edit.",
      409,
    );
    s.json({ id: id || meta.last_row_id || meta.lastInsertRowid });
  });
  app.get("/api/admin/logs", async (r, s) => {
    const list = await rows(
      db,
      "SELECT student,title,status,json_extract(state,'$.logs') logs FROM attempts JOIN papers ON papers.id=attempts.paper WHERE json_array_length(state,'$.logs')>0 ORDER BY attempts.id DESC",
    );
    s.json(
      list
        .flatMap((a) =>
          JSON.parse(a.logs).map((e, i) => ({
            ...a,
            logs: undefined,
            ...e,
            n: i + 1,
          })),
        )
        .sort((a, b) => b.at - a.at),
    );
  });
  app.get("/api/tests", async (r, s) => {
    const list = await rows(
      db,
      "SELECT p.id,p.data,a.status,a.score,a.started,a.deadline FROM papers p LEFT JOIN attempts a ON a.paper=p.id AND a.student=? WHERE p.published=1 ORDER BY p.id DESC",
      r.user,
    );
    s.json(
      list.map(({ data, ...x }) => {
        const { questions, ...info } = JSON.parse(data);
        return {
          ...info,
          ...x,
          count: questions.length,
          parts: parts({ questions }),
          now: Date.now(),
        };
      }),
    );
  });
  app.post("/api/exam/:id", async (r, s) => {
    const id = Number(r.params.id),
      p = await getPaper(db, id);
    check(p, "Test unavailable", 404);
    const now = Date.now(),
      b = r.body;
    if (b.action === "start" && now >= p.start && (!p.end || now < p.end)) {
      const mins = p.timers
        ? parts(p).reduce((n, i) => n + p.timers[i], 0)
        : p.duration;
      await run(
        db,
        "INSERT OR IGNORE INTO attempts(paper,student,started,deadline,state) VALUES(?,?,?,?,?)",
        id,
        r.user,
        now,
        Math.min(now + mins * 60000, p.end || Infinity),
        JSON.stringify({ answers: {}, flags: {}, visited: {}, logs: [] }),
      );
    }
    let a = await one(
      db,
      "SELECT * FROM attempts WHERE paper=? AND student=?",
      id,
      r.user,
    );
    check(a, "Test is outside its schedule or has not started.", 403);
    let state = JSON.parse(a.state);
    if (!a.finished) {
      let status = now >= a.deadline ? "Time expired" : null;
      if (!status && b.action === "violation") {
        const type = z
          .enum([
            "Fullscreen exit",
            "Tab hidden",
            "Window blur",
            "Navigation",
            "Restricted action",
            "Page exit",
          ])
          .parse(b.type);
        const event = z.string().max(64).parse(b.event);
        if (!state.logs.some((x) => x.event === event))
          state.logs.push({ at: now, type, event });
        if (state.logs.length >= 3) status = flag;
      } else if (!status && b.action === "answer") {
        const { index, answer, marked } = z
          .object({
            index: z
              .int()
              .min(0)
              .max(p.questions.length - 1),
            answer: sec.nullable(),
            marked: z.boolean(),
          })
          .parse(b);
        check(
          !p.timers || stage(p, a, now).section === p.questions[index].section,
          "Section closed",
          409,
        );
        state.answers[index] = answer;
        state.flags[index] = marked;
        state.visited[index] = true;
      } else if (!status && b.action === "submit") status = "Submitted";
      if (status || ["violation", "answer"].includes(b.action)) {
        check(
          await commit(db, a, p, state, status, now),
          "Concurrent change. Retry.",
          409,
        );
        a = await one(db, "SELECT * FROM attempts WHERE id=?", a.id);
        state = JSON.parse(a.state);
      }
    }
    const result = {
      ...state,
      now,
      started: a.started,
      deadline: a.deadline,
      finished: a.finished,
      status: a.status,
      ...stage(p, a, now),
    };
    if (a.finished) {
      const { total, higher } = await one(
        db,
        "SELECT COUNT(*) total,COUNT(CASE WHEN score>? THEN 1 END) higher FROM attempts WHERE paper=? AND finished IS NOT NULL AND status<>?",
        a.score,
        id,
        flag,
      );
      return s.json({
        ...result,
        ...grade(p, state),
        total,
        rank: a.status === flag ? null : higher + 1,
        questions: p.questions,
      });
    }
    if (["start", "sync"].includes(b.action))
      result.questions = p.questions.map(({ answer, why, reason, ...q }) => q);
    s.json(result);
  });
  app.use((err, r, s, n) =>
    s
      .status(err instanceof z.ZodError ? 400 : err.status || 500)
      .json({
        error:
          err instanceof z.ZodError
            ? "Check " +
              err.issues[0].path.join(".") +
              " • " +
              err.issues[0].message
            : err.status
              ? err.message
              : "Server error. Check database setup and Worker logs.",
      }),
  );
  return app;
}
