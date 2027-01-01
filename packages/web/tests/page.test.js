// The built page in a real browser, driven over the DevTools protocol. Set CHROME to use another one, and SHOTS to a
// folder to get screenshots.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { after, before, test } from "node:test";
import { examples, root } from "./specs.js";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const text = (name) => examples.find((e) => e.name === `${name}.json`).text;

let server, origin, chrome, profile, socket;
const asked = [];
const waiting = new Map();
const problems = [];
let sent = 0;

const send = (method, params = {}, sessionId = undefined) => new Promise((done, failed) => {
  waiting.set(++sent, { done, failed });
  socket.send(JSON.stringify({ id: sent, method, params, sessionId }));
});

before(async () => {
  // No types for anything but what a browser insists on, as the plainest file server would.
  const types = { html: "text/html", js: "text/javascript", css: "text/css" };
  server = createServer((request, reply) => {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    asked.push(path);
    if (path === "/control") return reply.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>control</title>");
    try {
      // Under a folder, as on a project page.
      const name = path.replace(/^\/some\/folder\//, "") || "index.html";
      const body = readFileSync(`${root}dist/web/${name}`);
      reply.writeHead(200, { "content-type": types[name.split(".").pop()] ?? "application/octet-stream" }).end(body);
    } catch { reply.writeHead(404).end(); }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${server.address().port}`;
  profile = mkdtempSync(`${tmpdir()}/flint-page-`);
  chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((done, failed) => {
    let said = "";
    chrome.on("error", failed);
    chrome.on("exit", () => failed(new Error(`Chrome ended: ${said}`)));
    chrome.stderr.on("data", (d) => { said += d; const m = /listening on (ws:\S+)/.exec(said); if (m) done(m[1]); });
  });
  socket = new WebSocket(address);
  await new Promise((done) => socket.addEventListener("open", done));
  socket.addEventListener("message", ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) {
      const { done, failed } = waiting.get(m.id);
      waiting.delete(m.id);
      m.error ? failed(new Error(m.error.message)) : done(m.result);
    } else if (m.method === "Runtime.exceptionThrown") problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  });
});

after(async () => {
  socket?.close();
  if (chrome?.exitCode === null) await new Promise((done) => { chrome.on("exit", done); chrome.kill(); });
  server?.close();
  server?.closeAllConnections();
  if (profile) rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
});

async function open(path = "/some/folder/", { dark = false, width = 1280, height = 800 } = {}) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  await call("Runtime.enable");
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
  await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await call("Emulation.setFocusEmulationEnabled", { enabled: true });
  await call("Page.navigate", { url: origin + path });
  const run = async (code) => {
    const { result, exceptionDetails } = await call("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (test, what = test) => {
    for (let i = 0; i < 400; i++) {
      if (await run(`return Boolean(${test})`).catch(() => false)) return;
      await new Promise((done) => setTimeout(done, 25));
    }
    throw new Error(`never happened: ${what}. The page says: ${await run("return document.body.innerText")}`);
  };
  return {
    run, until,
    key: async (key, code, modifiers = 0, commands = []) => {
      await call("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code: key, windowsVirtualKeyCode: code, modifiers, commands });
      await call("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code, modifiers });
    },
    type: (t) => call("Input.insertText", { text: t }),
    shot: async (name) => {
      if (!process.env.SHOTS) return;
      const { data } = await call("Page.captureScreenshot", { format: "png" });
      writeFileSync(`${process.env.SHOTS}/${name}.png`, Buffer.from(data, "base64"));
    },
    close: () => send("Target.closeTarget", { targetId }),
  };
}

const ALT = "document.querySelector('#chart img')?.alt";
const ERROR = "document.getElementById('error').textContent";
const begins = (title) => `${ALT}?.startsWith(${JSON.stringify(title)})`;
const FILL = (t) => `const spec = document.getElementById("spec"); spec.value = ${JSON.stringify(t)}; spec.dispatchEvent(new Event("input"));`;

test("every example is listed and draws", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  assert.deepEqual(await p.run("return [...document.querySelectorAll('#examples option')].map((o) => o.value)"), examples.map((e) => e.name));
  for (const { name, text } of examples) {
    await p.run(`window.last = document.querySelector("#chart img"); const s = document.getElementById("examples"); s.value = ${JSON.stringify(name)}; s.dispatchEvent(new Event("change"));`);
    await p.until("document.querySelector('#chart img') !== window.last", name);
    assert.equal(await p.run("return document.getElementById('spec').value"), text);
    assert.equal(await p.run(`return ${ERROR}`), "", name);
    assert.ok(await p.run("return document.querySelector('#chart img').naturalWidth > 100"), name);
  }
  await p.close();
});

test("it redraws on a keystroke, and keeps the last good chart while the spec is broken", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  // All of it from the keyboard: to the list, then the editor, then its end.
  await p.key("Tab", 9);
  assert.equal(await p.run("return document.activeElement.id"), "examples");
  await p.key("Tab", 9);
  assert.equal(await p.run("return document.activeElement.id"), "spec");
  await p.run(`const s = document.activeElement; const at = s.value.indexOf('"title": "') + 10; s.setSelectionRange(at, at);`);
  await p.type("Z");
  await p.until(begins("ZNet revenue change"));
  assert.equal(await p.run("return document.getElementById('spec').getAttribute('aria-invalid')"), "false");
  await p.run("window.last = document.querySelector('#chart img')");
  await p.type('"');
  await p.until(`${ERROR}.startsWith("Line ")`);
  assert.equal(await p.run("return document.getElementById('spec').getAttribute('aria-invalid')"), "true");
  assert.ok(await p.run("return document.querySelector('#chart img') === window.last && last.complete && last.naturalWidth > 100"));
  await p.shot("broken");
  await p.key("Backspace", 8);
  await p.until(`${ERROR} === ""`);
  await p.until("document.querySelector('#chart img') !== window.last");
  // The focus can leave the editor again.
  await p.key("Tab", 9, 8);
  assert.equal(await p.run("return document.activeElement.id"), "examples");
  await p.close();
});

test("notes are shown, as text", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  await p.run(FILL(text("missing-values").replaceAll('"change"', '"<img src=x onerror=window.ran=1>"')));
  await p.until("document.querySelector('#notes li')?.textContent.includes('<img src=x')");
  assert.equal(await p.run("return document.querySelectorAll('#notes img, #error img').length"), 0);
  await p.close();
});

const HOSTILE = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" onload="window.ran=1;fetch('ORIGIN/leak-onload')">
<title>hostile</title><script>window.ran=1;fetch('ORIGIN/leak-script')</script>
<image href="ORIGIN/leak-image" width="9" height="9" onerror="window.ran=1"/><style>@import url(ORIGIN/leak-style);</style>
<foreignObject width="99" height="99"><img xmlns="http://www.w3.org/1999/xhtml" src="ORIGIN/leak-html" onerror="window.ran=1;fetch('ORIGIN/leak-onerror')"/><iframe xmlns="http://www.w3.org/1999/xhtml" src="ORIGIN/leak-frame"></iframe></foreignObject>
<a href="javascript:window.ran=1"><rect width="200" height="100" fill="#0a0"/></a></svg>`;

test("nothing in a spec or even in a hostile SVG can run or load anything", async () => {
  const hostile = HOSTILE.replaceAll("ORIGIN", origin);
  const leaks = () => asked.filter((path) => path.startsWith("/leak"));
  const settle = () => new Promise((done) => setTimeout(done, 500));

  // First, that the same SVG does harm when put into a page that takes no care, or this test would show nothing.
  const control = await open("/control");
  await control.until("document.title === 'control'");
  await control.run(`document.body.innerHTML = ${JSON.stringify(hostile)};`);
  await control.until("window.ran === 1");
  await settle();
  assert.ok(leaks().includes("/leak-image") && leaks().includes("/leak-onerror") && leaks().includes("/leak-frame"), String(leaks()));
  await control.close();
  asked.length = 0;

  const p = await open();
  await p.until(begins("Net revenue change"));
  // Past the renderer, straight into what puts a chart on the page.
  await p.run(`const { show } = await import("./page.js"); await show(${JSON.stringify(hostile)}, ["<img src=x onerror=window.ran=1>"]);`);
  assert.equal(await p.run(`return ${ALT}`), "hostile");
  await p.run("document.querySelector('#chart img').click()");
  await settle();
  assert.equal(await p.run("return window.ran"), undefined);
  assert.equal(await p.run("return document.querySelectorAll('#chart svg, #chart script, #chart a, iframe').length"), 0);

  // And by way of a spec, in every place that takes text.
  const bad = `</text></title></desc><script>window.ran=1</script><img src="${origin}/leak" onerror="window.ran=1">"' onload="window.ran=1" ]]>\u0000\u0001&lt;`;
  for (const type of ["Grouped Bar Chart", "Line Chart", "Scatter Plot"]) {
    const spec = { data: { values: [1, 2].map((n) => ({ [bad]: type === "Scatter Plot" ? n : `${bad}${n}`, y: n, g: bad })) }, field_display_names: { y: bad },
      semantic_types: { [bad]: type === "Scatter Plot" ? "Number" : "Name", y: "Number", g: "Name" },
      chart_spec: { chartType: type, title: type + bad, encodings: { x: bad, y: "y", color: "g" } } };
    await p.run(FILL(JSON.stringify(spec)));
    await p.until(begins(type), `${type} with hostile text`);
    assert.equal(await p.run(`return ${ERROR}`), "");
  }
  await p.run(FILL(JSON.stringify({ [bad]: 1 })));
  await p.until(`${ERROR} !== ""`);
  await settle();
  assert.equal(await p.run("return window.ran"), undefined);
  assert.deepEqual(leaks(), []);

  // The second lock: the page's own policy stops a script even in the page itself.
  await p.run(`document.body.insertAdjacentHTML("beforeend", '<img src="${origin}/leak-page" onerror="window.ran=1">'); const s = document.createElement("script"); s.textContent = "window.ran=1"; document.body.append(s);`);
  await settle();
  assert.equal(await p.run("return window.ran"), undefined);
  assert.deepEqual(leaks(), []);
  await p.close();
});

test("light, dark and narrow", async () => {
  for (const [name, options] of [["light", {}], ["dark", { dark: true }], ["narrow", { dark: true, width: 390, height: 1300 }]]) {
    const p = await open("/some/folder/", options);
    await p.until(begins("Net revenue change"));
    const back = await p.run("return getComputedStyle(document.body).backgroundColor");
    assert.equal(back, options.dark ? "rgb(22, 22, 22)" : "rgb(246, 246, 246)");
    assert.ok(await p.run("return document.documentElement.scrollWidth <= innerWidth"), `${name} scrolls sideways`);
    await p.shot(name);
    await p.close();
  }
});

test("no script failed on the way", () => assert.deepEqual(problems, []));
