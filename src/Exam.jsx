import React, { useState as S, useEffect as effect, useRef } from "react";
import { Clock, ShieldCheck } from "lucide-react";
import { api, short, names, Language, Solution } from "./shared";
const clock = (n) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
const labels = [
  "Not visited",
  "Not answered",
  "Answered",
  "Marked for review",
  "Answered & marked for review",
];
export function Exam({ paper: p, initial, user, done, photo }) {
  const qs = initial.questions;
  const [d, D] = S(initial),
    [hi, H] = S(false),
    [i, I] = S(
      Math.max(
        0,
        qs.findIndex((q) => q.section === initial.section),
      ),
    ),
    [time, T] = S(initial.now),
    [modal, M] = S(""),
    [error, E] = S(""),
    [pending, W] = S(0);
  const run = useRef({
    queue: Promise.resolve(),
    count: d.logs.length,
    blocked: false,
    last: 0,
    offset: d.now - Date.now(),
    until: d.until,
    closed: false,
  }).current;
  const q = qs[i],
    left = Math.max(0, Math.ceil((d.until - time) / 1000));
  function send(action, extra = {}) {
    W((n) => n + 1);
    run.queue = run.queue
      .then(async () => {
        if (run.closed) return;
        for (;;) {
          try {
            const result = await api(
              "exam/" + p.id,
              { action, ...extra },
              true,
            );
            E("");
            if (result.finished) {
              run.closed = true;
              if (document.fullscreenElement)
                document.exitFullscreen().catch(() => {});
              if (result.status.startsWith("Flagged")) {
                M("max");
                await new Promise((r) => setTimeout(r, 1800));
              }
              done(result);
              return;
            }
            if (result.until !== run.until) {
              run.until = result.until;
              I(
                Math.max(
                  0,
                  qs.findIndex((q) => q.section === result.section),
                ),
              );
            }
            run.offset = result.now - Date.now();
            run.count = Math.max(run.count, result.logs.length);
            D(result);
            run.sync = false;
            break;
          } catch (e) {
            if (e.message === "Section closed") {
              run.sync = false;
              break;
            }
            E("Saving paused • " + e.message + " • Retrying…");
            await new Promise((r) => setTimeout(r, 1500));
          }
        }
      })
      .finally(() => W((n) => n - 1));
  }
  function warn(type) {
    if (run.closed || run.count >= 3 || run.sending) return;
    const now = Date.now();
    if (
      run.blocked &&
      now - run.last < 1200 &&
      ["Tab hidden", "Window blur", "Fullscreen exit"].includes(type)
    )
      return;
    run.last = now;
    run.blocked = true;
    run.count++;
    M(run.count >= 3 ? "max" : "warn");
    send("violation", { type, event: crypto.randomUUID() });
  }
  effect(() => {
    history.pushState({ exam: true }, "");
    const listeners = [];
    function on(target, name, fn) {
      target.addEventListener(name, fn);
      listeners.push(() => target.removeEventListener(name, fn));
    }
    on(window, "popstate", () => {
      history.pushState({ exam: true }, "");
      warn("Navigation");
    });
    on(document, "fullscreenchange", () => {
      if (!document.fullscreenElement) warn("Fullscreen exit");
    });
    on(window, "blur", () => warn("Window blur"));
    on(document, "visibilitychange", () => {
      if (document.hidden) warn("Tab hidden");
    });
    on(window, "pagehide", () => {
      if (!run.closed && !run.blocked)
        fetch("/api/exam/" + p.id, {
          method: "POST",
          keepalive: true,
          headers: {
            "Content-Type": "application/json",
            "X-Exam": "1",
            "X-Demo": sessionStorage.role || "student",
          },
          body: JSON.stringify({
            action: "violation",
            type: "Page exit",
            event: crypto.randomUUID(),
          }),
        }).catch(() => {});
    });
    function block(e) {
      e.preventDefault();
      warn("Restricted action");
    }
    for (const n of ["contextmenu", "copy", "cut", "paste", "dragstart"])
      on(document, n, block);
    on(document, "keydown", (e) => {
      if (
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) &&
          ["c", "v", "x", "u", "i", "j", "s", "p"].includes(
            e.key.toLowerCase(),
          ))
      )
        block(e);
    });
    if (!document.fullscreenElement) warn("Fullscreen exit");
    send("answer", {
      index: i,
      answer: d.answers[i] ?? null,
      marked: !!d.flags[i],
    });
    const interval = setInterval(() => {
      const now = Date.now() + run.offset;
      T(now);
      if (now >= run.until && !run.sync && !run.closed) {
        run.sync = true;
        send("sync");
      }
    }, 250);
    return () => {
      listeners.forEach((fn) => fn());
      clearInterval(interval);
    };
  }, []);
  const marked = !!d.flags[i],
    answer = d.answers[i] ?? null;
  const states = qs.map((_, j) =>
    d.flags[j]
      ? d.answers[j] != null
        ? 4
        : 3
      : d.answers[j] != null
        ? 2
        : d.visited[j] || i === j
          ? 1
          : 0,
  );
  const allowed = (j) => d.section == null || qs[j].section === d.section;
  function go(j) {
    if (j < 0 || !allowed(j)) return;
    I(j);
    send("answer", {
      index: j,
      answer: d.answers[j] ?? null,
      marked: !!d.flags[j],
    });
  }
  function save(value, flag, next = false) {
    send("answer", { index: i, answer: value, marked: flag });
    if (next) {
      const j = qs.findIndex((_, j) => j > i && allowed(j));
      if (j >= 0) go(j);
      else M("summary");
    }
  }
  async function resume() {
    try {
      if (!document.fullscreenElement)
        await document.documentElement.requestFullscreen();
      run.blocked = false;
      M("");
    } catch {
      E("Fullscreen is required.");
    }
  }
  const legend = (
    <div className="legend">
      {labels.map((l, k) => (
        <div key={k}>
          <b className={"status s" + k}>
            {states.filter((v) => v === k).length}
          </b>
          {l}
        </div>
      ))}
    </div>
  );
  return (
    <div className="exam select-none">
      <div className="spread bg-[#152941] text-white px-5 py-3">
        <strong>{p.title}</strong>
        <div className="line">
          <Clock />
          {p.timers ? "Section" : "Time left"}{" "}
          <b className="font-mono text-xl">{clock(left)}</b>
        </div>
      </div>
      <div className="examgrid">
        <section className="flex flex-col min-w-0">
          <fieldset
            disabled={!!pending || !!modal || !left}
            className="flex flex-col grow min-w-0"
          >
            <div className="line bg-slate-100 px-4 py-2">
              {p.parts.map((s) => (
                <button
                  key={s}
                  disabled={d.section != null && s !== d.section}
                  className={s === q.section ? "primary" : ""}
                  onClick={() => go(qs.findIndex((x) => x.section === s))}
                >
                  {short[s]}
                </button>
              ))}
            </div>
            <div className="spread px-5 py-3 border-y border-slate-200">
              <strong>Question No. {i + 1}</strong>
              <div className="line">
                <b className="text-emerald-700">+{p.positive}</b>
                <b className="text-red-600">−{p.negative}</b>
                <Language hi={hi} set={H} />
              </div>
            </div>
            <div className="grow p-6 text-lg">
              <div className="mb-6 whitespace-pre-line">{hi ? q.hi : q.en}</div>
              {(hi ? q.hindi : q.options).map((o, k) => (
                <label
                  key={k}
                  className={"choice " + (answer === k ? "bg-blue-50" : "")}
                >
                  <input
                    type="radio"
                    checked={answer === k}
                    name="choice"
                    onChange={() => save(k, marked)}
                  />
                  {"ABCD"[k]}. {o}
                </label>
              ))}
            </div>
            <div className="line p-4 border-t border-slate-300">
              <button onClick={() => save(answer, !marked, true)}>
                {marked ? "Unmark" : "Mark for Review"} & Next
              </button>
              <button onClick={() => save(null, false)}>Clear Response</button>
              <button
                className="primary ml-auto"
                onClick={() => save(answer, false, true)}
              >
                Save & Next
              </button>
            </div>
          </fieldset>
        </section>
        <aside className="bg-sky-50 border-l border-slate-300 flex flex-col">
          <div className="line p-4 bg-white">
            {photo ? (
              <img className="size-14 object-cover" src={photo} />
            ) : (
              <b className="avatar">{user.email[0].toUpperCase()}</b>
            )}
            <strong className="break-all">{user.email.split("@")[0]}</strong>
          </div>
          {legend}
          <strong className="bg-sky-800 text-white px-4 py-2">
            {names[q.section]}
          </strong>
          <div className="grid grid-cols-5 gap-3 p-5">
            {qs.map(
              (x, j) =>
                x.section === q.section && (
                  <button
                    disabled={!!pending || !!modal || !left}
                    className={
                      "status s" + states[j] + (j === i ? " here" : "")
                    }
                    key={j}
                    onClick={() => go(j)}
                  >
                    {j + 1}
                  </button>
                ),
            )}
          </div>
          <div className="p-4 mt-auto">
            <div className="line mb-3">
              <ShieldCheck />
              Warnings {run.count}/3 • {pending ? "Saving…" : "Saved"}
            </div>
            <button
              className="primary w-full"
              disabled={!!pending || !!modal || !left}
              onClick={() => M("summary")}
            >
              Submit Test
            </button>
          </div>
        </aside>
      </div>
      {(modal || error || !left) && (
        <div className="overlay">
          <div className="card max-w-lg">
            {modal === "max" ? (
              <h2>
                Max violations reached. Your test is being auto-submitted.
              </h2>
            ) : modal === "warn" ? (
              <>
                <h2>
                  Warning {run.count}/3: Tab switch or exiting fullscreen is not
                  allowed. Return to fullscreen immediately.
                </h2>
                <button
                  disabled={!!pending}
                  className="primary mt-5"
                  onClick={resume}
                >
                  Return to exam
                </button>
              </>
            ) : modal === "summary" && left ? (
              <>
                <h2>Submit your test?</h2>
                {legend}
                <p>
                  Answered questions marked for review are scored. Submission is
                  final.
                </p>
                <div className="line mt-5">
                  <button onClick={() => M("")}>Continue</button>
                  <button
                    className="primary"
                    disabled={!!pending}
                    onClick={() => {
                      run.sending = true;
                      M("sending");
                      send("submit");
                    }}
                  >
                    Confirm submission
                  </button>
                </div>
              </>
            ) : (
              <h2>{left ? "Saving…" : "Time is up • Syncing…"}</h2>
            )}
            <p>{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
export function Results({ r, p, close }) {
  const [hi, H] = S(false),
    [filter, F] = S("All");
  const sum = (k) => r.sections.reduce((a, x) => a + x[k], 0),
    c = sum("correct"),
    w = sum("wrong");
  return (
    <>
      <div className="spread">
        <h1>{p.title}</h1>
        <button onClick={close}>Back to tests</button>
      </div>
      <p>
        {r.status} • {fmtDate(r.finished)}
      </p>
      <div className="banner spread">
        {[
          [
            "Score",
            r.score + " / " + +(p.positive * r.questions.length).toFixed(2),
          ],
          ["Accuracy", ((c / (c + w) || 0) * 100).toFixed(1) + "%"],
          ["Time taken", clock(Math.floor((r.finished - r.started) / 1000))],
          ["Rank", r.rank ? r.rank + " / " + r.total : "Excluded"],
          [
            "Percentile",
            r.rank
              ? (((r.total - r.rank + 1) * 100) / r.total).toFixed(1)
              : "—",
          ],
        ].map(([a, b]) => (
          <div key={a}>
            {a}
            <h2>{b}</h2>
          </div>
        ))}
      </div>
      <div className="card overflow-auto">
        <table>
          <thead>
            <tr>
              {["Section", "Correct", "Incorrect", "Unattempted", "Score"].map(
                (x) => (
                  <th key={x}>{x}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {[
              ...r.sections,
              { correct: c, wrong: w, blank: sum("blank"), score: r.score },
            ].map((x) => (
              <tr key={x.section ?? 4}>
                <td>{short[x.section] || "Overall"}</td>
                <td>{x.correct}</td>
                <td>{x.wrong}</td>
                <td>{x.blank}</td>
                <td>{x.score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="spread">
        <h2>Solution review</h2>
        <div className="line">
          <select value={filter} onChange={(e) => F(e.target.value)}>
            {["All", "Incorrect", "Correct", "Skipped"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <Language hi={hi} set={H} />
        </div>
      </div>
      {r.questions.map((q, i) => {
        const a = r.answers[i],
          state =
            a == null ? "Skipped" : a === q.answer ? "Correct" : "Incorrect";
        return (
          (filter === "All" || state === filter) && (
            <div className="card" key={i}>
              <p>
                Q{i + 1} • {short[q.section]} • {state}
              </p>
              <Solution hi={hi} q={q} choice={a} />
            </div>
          )
        );
      })}
    </>
  );
}
const fmtDate = (n) => new Date(n).toLocaleString();
