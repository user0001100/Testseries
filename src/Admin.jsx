import React, { useState as S, useEffect } from "react";
import {
  Sparkles,
  Plus,
  ChevronUp,
  ChevronDown,
  Trash2,
  RefreshCw,
  BookOpen,
} from "lucide-react";
import {
  api,
  empty,
  sample,
  names,
  short,
  fmt,
  Language,
  Solution,
} from "./shared";
const date = (n) =>
  n
    ? new Date(n - new Date(n).getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
    : "";
export default function Admin({ logs }) {
  const [list, L] = S([]),
    [p, P] = S(null),
    [id, I] = S(null),
    [busy, B] = S(false),
    [err, E] = S(""),
    [prompt, T] = S(
      "Moderate SSC CGL questions on syllogism, blood relations and number series",
    ),
    [count, C] = S(5),
    [section, F] = S(0),
    [preview, V] = S(false),
    [hi, H] = S(false);
  const load = () =>
    api("admin/" + (logs ? "logs" : "bank"))
      .then(L)
      .catch((e) => E(e.message));
  useEffect(() => {
    load();
  }, []);
  function open(data, id = null) {
    P(structuredClone(data));
    I(id);
    E("");
    V(false);
    scrollTo(0, 0);
  }
  const change = (d) => P({ ...p, ...d }),
    qs = p?.questions;
  function edit(i, q) {
    const a = [...qs];
    a[i] = { ...a[i], ...q };
    change({ questions: a });
  }
  function move(i, j) {
    const a = [...qs];
    a.splice(j, 0, ...a.splice(i, 1));
    change({ questions: a });
  }
  async function task(fn) {
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  function ai(i) {
    task(async () => {
      const data = await api("admin/generate", {
        section: i == null ? section : qs[i].section,
        count: i == null ? count : 1,
        prompt:
          i == null
            ? prompt
            : "Replace this with a new question on the same topic: " + qs[i].en,
      });
      if (i == null) change({ questions: [...qs, ...data] });
      else edit(i, data[0]);
    });
  }
  function save(publish) {
    task(async () => {
      await api("admin/save", { data: p, id, publish });
      open(null);
      await load();
    });
  }
  if (logs)
    return (
      <>
        <h1>Violation log</h1>
        <p>{err || "Review focus changes before making a decision."}</p>
        <div className="card overflow-auto">
          <table>
            <thead>
              <tr>
                {["Student", "Test", "Time", "Event", "Warning", "Status"].map(
                  (x) => (
                    <th key={x}>{x}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((x, i) => (
                <tr key={i}>
                  <td>{x.student}</td>
                  <td>{x.title}</td>
                  <td>{fmt(x.at)}</td>
                  <td>{x.type}</td>
                  <td>{x.n}/3</td>
                  <td>{x.status || "In progress"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && "No logged events."}
        </div>
      </>
    );
  if (!p)
    return (
      <>
        <div className="spread">
          <h1>Test library</h1>
          <button className="primary" onClick={() => open(empty)}>
            <Plus />
            Create test
          </button>
        </div>
        <p>Drafts and published question banks • {list.length} tests</p>
        <div className="banner">
          <BookOpen size={40} />
          <div className="grow">
            <h2>SSC starter paper</h2>Try a bilingual question from each of the
            four sections.
          </div>
          <button onClick={() => open(sample)}>Open sample</button>
        </div>
        {err}
        {list.map((x) => (
          <div className="card spread" key={x.id}>
            <div>
              <h3>{x.title}</h3>
              <p>
                {x.published ? "Published" : "Draft"} •{" "}
                {x.data.questions.length} questions
              </p>
            </div>
            <button onClick={() => open(x.data, x.published ? null : x.id)}>
              {x.published ? "Duplicate" : "Edit draft"}
            </button>
          </div>
        ))}
      </>
    );
  return (
    <fieldset disabled={busy}>
      <div className="spread">
        <h1>{id ? "Edit draft" : "Create test"}</h1>
        <button
          onClick={() =>
            confirm("Leave editor and discard unsaved changes?") && open(null)
          }
        >
          Close
        </button>
      </div>
      <div className="card grid sm:grid-cols-3 gap-4">
        <label className="sm:col-span-3">
          Test title
          <input
            value={p.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        {["duration", "positive", "negative"].map((k, i) => (
          <label key={k}>
            {["Total minutes", "Correct marks", "Wrong answer penalty"][i]}
            <input
              type="number"
              step={i ? 0.25 : 1}
              disabled={!i && !!p.timers}
              value={p[k]}
              onChange={(e) => change({ [k]: +e.target.value })}
            />
          </label>
        ))}
        {["start", "end"].map((k) => (
          <label key={k}>
            {k === "start" ? "Opens" : "Closes"} • local time
            <input
              type="datetime-local"
              value={date(p[k])}
              onChange={(e) => change({ [k]: Date.parse(e.target.value) || 0 })}
            />
          </label>
        ))}
        <label>
          Timing
          <select
            value={+!!p.timers}
            onChange={(e) =>
              change({ timers: +e.target.value ? [15, 15, 15, 15] : null })
            }
          >
            <option value="0">Whole paper</option>
            <option value="1">Sectional</option>
          </select>
        </label>
        {p.timers?.map((v, i) => (
          <label key={i}>
            {short[i]} minutes
            <input
              type="number"
              value={v}
              onChange={(e) =>
                change({
                  timers: p.timers.map((n, j) =>
                    j === i ? +e.target.value : n,
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
      <div className="card">
        <h2 className="line">
          <Sparkles />
          Grok question creator
        </h2>
        <textarea value={prompt} onChange={(e) => T(e.target.value)} />
        <div className="line">
          <select value={section} onChange={(e) => F(+e.target.value)}>
            {names.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
          <input
            aria-label="Count"
            className="max-w-20"
            type="number"
            min="1"
            max="25"
            value={count}
            onChange={(e) => C(+e.target.value)}
          />
          <button className="primary" onClick={() => ai()}>
            Generate
          </button>
          <button
            onClick={() =>
              change({
                questions: [
                  ...qs,
                  {
                    section,
                    en: "",
                    hi: "",
                    options: Array(4).fill(""),
                    hindi: Array(4).fill(""),
                    answer: 0,
                    why: "",
                    reason: "",
                  },
                ],
              })
            }
          >
            + Manual
          </button>
        </div>
      </div>
      <div className="card sticky top-0 z-10 shadow-sm">
        <div className="spread">
          <h3>{qs.length} questions</h3>
          <div className="line">
            {preview && <Language hi={hi} set={H} />}
            <button onClick={() => V(!preview)}>
              {preview ? "Edit" : "Preview"}
            </button>
            <button onClick={() => save(false)}>Save draft</button>
            <button
              className="primary"
              onClick={() =>
                confirm("Publish this fixed version to students?") && save(true)
              }
            >
              Publish
            </button>
          </div>
        </div>
        {busy ? "Working…" : <strong className="text-red-700">{err}</strong>}
      </div>
      {qs.map((q, i) => (
        <div key={i} className="card">
          <div className="spread mb-4">
            <h3>
              Q{i + 1} · {short[q.section]}
            </h3>
            <div className="line">
              <button
                title="Move up"
                disabled={!i}
                onClick={() => move(i, i - 1)}
              >
                <ChevronUp />
              </button>
              <button
                title="Move down"
                disabled={i === qs.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ChevronDown />
              </button>
              <button onClick={() => ai(i)}>
                <RefreshCw />
                Regenerate
              </button>
              <button
                title="Remove"
                onClick={() =>
                  change({ questions: qs.filter((_, j) => i !== j) })
                }
              >
                <Trash2 />
              </button>
            </div>
          </div>
          {preview ? (
            <Solution q={q} hi={hi} />
          ) : (
            <>
              <div className="grid sm:grid-cols-2 gap-5">
                {["en", "hi"].map((k, j) => {
                  const o = j ? "hindi" : "options",
                    w = j ? "reason" : "why";
                  return (
                    <div key={k}>
                      <label>
                        {j ? "हिन्दी" : "English"}
                        <textarea
                          value={q[k]}
                          onChange={(e) => edit(i, { [k]: e.target.value })}
                        />
                      </label>
                      {q[o].map((x, a) => (
                        <input
                          key={a}
                          placeholder={"Option " + "ABCD"[a]}
                          value={x}
                          onChange={(e) =>
                            edit(i, {
                              [o]: q[o].map((v, b) =>
                                b === a ? e.target.value : v,
                              ),
                            })
                          }
                        />
                      ))}
                      <textarea
                        placeholder="Step-by-step solution"
                        value={q[w]}
                        onChange={(e) => edit(i, { [w]: e.target.value })}
                      />
                    </div>
                  );
                })}
              </div>
              <label>
                Correct option
                <select
                  value={q.answer}
                  onChange={(e) => edit(i, { answer: +e.target.value })}
                >
                  {[..."ABCD"].map((x, i) => (
                    <option key={x} value={i}>
                      {x}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
      ))}
    </fieldset>
  );
}
