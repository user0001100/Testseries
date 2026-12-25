import React, { useState as S, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers3,
  ClipboardList,
  ChartNoAxesCombined,
  ShieldCheck,
  Clock,
  Files,
  ArrowRight,
  RefreshCw,
  LogOut,
} from "lucide-react";
import Admin from "./Admin";
import { Exam, Results } from "./Exam";
import { api, fmt, short } from "./shared";
import "./style.css";
function App() {
  const [u, U] = S(null),
    [tab, A] = S("Tests"),
    [list, L] = S([]),
    [item, P] = S(null),
    [r, R] = S(null),
    [err, E] = S(""),
    [busy, B] = S(false),
    [photo, F] = S(""),
    [search, Q] = S("");
  function load() {
    E("");
    api("tests")
      .then(L)
      .catch((e) => E(e.message));
  }
  useEffect(() => {
    api("me")
      .then((x) => {
        U(x);
        if (x.admin) A("Library");
        load();
      })
      .catch((e) => E(e.message));
  }, []);
  function close() {
    P(null);
    R(null);
    E("");
    load();
  }
  async function start(p, action) {
    B(true);
    E("");
    try {
      if (action === "start")
        await document.documentElement.requestFullscreen();
      const data = await api("exam/" + p.id, { action });
      if (data.finished && document.fullscreenElement)
        await document.exitFullscreen();
      P(p);
      R(data);
    } catch (e) {
      if (document.fullscreenElement) document.exitFullscreen();
      E(e.message);
    } finally {
      B(false);
    }
  }
  if (!u)
    return (
      <main>
        <div className="card">
          <h2><a href="https://examtrick-lab.pages.dev/test-series/">ExamTrick Lab</a></h2>
          {err || "Checking your account…"}
        </div>
      </main>
    );
  if (r && !r.finished)
    return <Exam paper={item} initial={r} user={u} photo={photo} done={R} />;
  const tabs = u.admin
    ? ["Library", "Violations", "Tests", "Results"]
    : ["Tests", "Results"];
  const filtered = list.filter(
    (x) =>
      (tab === "Results"
        ? x.status || (x.started && x.now >= x.deadline)
        : !x.status) && x.title.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <header>
        <div className="containerBar">
          <a href="https://examtrick-lab.pages.dev/test-series/" aria-label="Return to ExamTrick Lab study tests" className="line text-xl tracking-tight font-bold">
            <span className="brand">
              <Layers3 />
            </span>
            ExamTrick Lab
          </a>
          {!r && (
            <nav>
              {tabs.map((t) => (
                <button
                  key={t}
                  className={tab === t ? "active" : ""}
                  onClick={() => {
                    A(t);
                    Q("");
                    close();
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
          )}
          <div className="line ml-auto">
            {u.local ? (
              <select
                aria-label="Local role"
                value={u.admin ? "admin" : "student"}
                onChange={(e) => {
                  sessionStorage.role = e.target.value;
                  location.reload();
                }}
              >
                <option value="admin">Demo admin</option>
                <option value="student">Demo student</option>
              </select>
            ) : (
              <a href="/cdn-cgi/access/logout" title="Sign out">
                <LogOut />
              </a>
            )}
            <b className="avatar" title={u.email}>
              {u.email[0].toUpperCase()}
            </b>
          </div>
        </div>
      </header>
      <main>
        {err && <div className="text-red-700 my-4">{err}</div>}
        {r ? (
          <Results p={item} r={r} close={close} />
        ) : ["Library", "Violations"].includes(tab) ? (
          <Admin key={tab} logs={tab === "Violations"} />
        ) : (
          <>
            <div className="spread">
              <h1>{tab === "Results" ? "My results" : "SSC Test Series"}</h1>
              <button onClick={load}>
                <RefreshCw />
                Refresh
              </button>
            </div>
            {tab === "Tests" && (
              <div className="banner">
                <div className="grow">
                  <div className="line text-blue-700 text-xs font-bold tracking-widest">
                    <ShieldCheck /> PROCTORED PRACTICE
                  </div>
                  <h2 className="my-2">Ready for your next mock?</h2>
                  <div>
                    Stay in fullscreen. Three warnings will end your attempt.
                  </div>
                </div>
                <div className="hidden sm:flex gap-2 items-end h-24">
                  {[36, 62, 45, 78, 98].map((x, i) => (
                    <div
                      key={x}
                      style={{ height: x, opacity: 0.35 + i * 0.15 }}
                      className="w-7 rounded-t-lg bg-blue-600"
                    />
                  ))}
                </div>
              </div>
            )}
            <div className="spread my-5">
              <h2>
                {tab === "Tests" ? "Available papers" : "Scorecards"} ·{" "}
                {filtered.length}
              </h2>
              <input
                type="search"
                className="max-w-60"
                value={search}
                onChange={(e) => Q(e.target.value)}
                placeholder="Search tests"
              />
            </div>
            {!filtered.length && (
              <div className="card text-center py-12">
                <Files className="mx-auto text-blue-600" />
                <h3 className="mt-3">
                  {search
                    ? "No matching tests"
                    : tab === "Tests"
                      ? "No open papers yet"
                      : "No submitted tests yet"}
                </h3>
                <p>
                  {u.local && tab === "Tests"
                    ? "Switch to Demo admin, open the sample and publish it to get started."
                    : "Refresh to check for updates."}
                </p>
              </div>
            )}
            {filtered.map((p) => {
              const finished = p.status || (p.started && p.now >= p.deadline),
                locked =
                  !finished && (p.start > p.now || (p.end && p.end <= p.now));
              return (
                <div className="card spread" key={p.id}>
                  <div className="line">
                    <span className="tile">
                      {finished ? <ChartNoAxesCombined /> : <ClipboardList />}
                    </span>
                    <div>
                      <h3>{p.title}</h3>
                      <p className="line">
                        <Clock />
                        {p.timers
                          ? p.parts.reduce((v, k) => v + p.timers[k], 0)
                          : p.duration}{" "}
                        min • {p.count} questions •{" "}
                        {p.parts.map((k) => short[k]).join(" / ")}
                      </p>
                      {p.start > 0 && <p>Opens {fmt(p.start)}</p>}
                      {p.end > 0 && <p>Closes {fmt(p.end)}</p>}
                    </div>
                  </div>
                  <button
                    className="primary"
                    disabled={!!locked || busy}
                    onClick={() => (finished ? start(p, "sync") : P(p))}
                  >
                    {finished
                      ? "View results"
                      : locked
                        ? p.start > p.now
                          ? "Upcoming"
                          : "Closed"
                        : p.started
                          ? "Resume"
                          : "Start test"}
                    <ArrowRight />
                  </button>
                </div>
              );
            })}
            {item && (
              <div className="overlay">
                <div className="card max-w-xl">
                  <h2>{item.title}</h2>
                  <p>
                    {item.count} questions • +{item.positive} correct • −
                    {item.negative} incorrect
                  </p>
                  <p>
                    {item.timers
                      ? item.parts
                          .map((k) => short[k] + " " + item.timers[k] + " min")
                          .join(" · ") + " • Sections lock when time expires."
                      : item.duration + " minutes"}
                  </p>
                  <p>
                    One attempt. The timer keeps running if you leave. Responses
                    save when selected. The scheduled closing time overrides the
                    timer.
                  </p>
                  <p>
                    Fullscreen exits, focus changes, navigation and restricted
                    actions are logged with your account and time. Three
                    warnings trigger automatic submission and exclusion from
                    ranking.
                  </p>
                  <label className="block mt-4">
                    Candidate photo • optional, local only
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(e) =>
                        F(
                          e.target.files[0]
                            ? URL.createObjectURL(e.target.files[0])
                            : "",
                        )
                      }
                    />
                  </label>
                  <p className="text-red-700">{err}</p>
                  <div className="spread mt-5">
                    <button disabled={busy} onClick={close}>
                      Cancel
                    </button>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => start(item, "start")}
                    >
                      Enter fullscreen & begin
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
