import { JSDOM } from "jsdom";
import { readdirSync } from "node:fs";
import { database } from "./local.js";
import { makeApp } from "./api.js";
import assert from "node:assert/strict";
const server = makeApp(
  { DB: database(), local: true, ADMIN_EMAIL: "admin" },
  (r) => r.get("x-demo"),
).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = "http://127.0.0.1:" + server.address().port + "/";
const request = fetch;
global.fetch = (path, opts) => request(new URL(path, base), opts);
const sleep = (t) => new Promise((r) => setTimeout(r, t));
async function render(role) {
  const { window } = new JSDOM('<div id="root"></div>', {
    url: base,
    pretendToBeVisual: true,
  });
  Object.assign(global, {
    window,
    document: window.document,
    history: window.history,
    sessionStorage: window.sessionStorage,
    MutationObserver: window.MutationObserver,
    confirm: () => true,
    scrollTo: () => {},
  });
  document.documentElement.requestFullscreen = async () =>
    (document.fullscreenElement = true);
  document.exitFullscreen = async () => (document.fullscreenElement = false);
  sessionStorage.role = role;
  await import(
    "./dist/assets/" +
      readdirSync("dist/assets").find((x) => x.endsWith(".js")) +
      "?" +
      role
  );
  await sleep(200);
}
async function click(text) {
  const x = [...document.querySelectorAll("button")].find(
    (y) => y.textContent === text,
  );
  assert(
    x && !x.disabled,
    text + " " + document.body.textContent.slice(0, 300),
  );
  x.click();
  await sleep(120);
}
try {
  await render("admin");
  await click("Open sample");
  await click("Preview");
  await click("Publish");
  await render("student");
  await click("Start test");
  await click("Enter fullscreen & begin");
  document.querySelector("input[type=radio]").click();
  await sleep(100);
  await click("Mark for Review & Next");
  assert(document.body.textContent.includes("Red Planet"));
  for (let i = 0; i < 3; i++) {
    document.dispatchEvent(new window.Event("contextmenu"));
    await sleep(100);
    if (i < 2) await click("Return to exam");
  }
  await sleep(2000);
  assert(document.body.textContent.includes("Flagged - Cheating Violation"));
  console.log(
    "Admin publish, student response, review, warnings and scorecard passed.",
  );
} finally {
  server.close();
}
