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
/** Paths whose request the page gave up on. */
const dropped = [];
/** What the server gives for a path instead of the file: `{ status, body, held }`, where `held` is a promise to wait for. */
const instead = new Map();
const dialogs = [];
let agree = true;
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
  server = createServer(async (request, reply) => {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    asked.push(path);
    reply.on("close", () => { if (!reply.writableFinished) dropped.push(path); });
    if (path === "/control") return reply.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>control</title>");
    try {
      // Under a folder, as on a project page.
      const name = path.replace(/^\/some\/folder\//, "") || "index.html";
      const other = instead.get(name);
      await other?.held;
      const body = other?.body ?? readFileSync(`${root}dist/web/${name}`);
      reply.writeHead(other?.status ?? 200, { "content-type": types[name.split(".").pop()] ?? "application/octet-stream" }).end(body);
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
    } else if (m.method === "Page.javascriptDialogOpening") {
      dialogs.push(m.params.message);
      send("Page.handleJavaScriptDialog", { accept: agree }, m.sessionId);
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
  await call("Page.enable");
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
  assert.deepEqual(await p.run("return [...document.querySelectorAll('#examples option:enabled')].map((o) => o.value)"), examples.map((e) => e.name));
  for (const { name, text } of examples) {
    await p.run(`window.last = document.querySelector("#chart img"); const s = document.getElementById("examples"); s.value = ${JSON.stringify(name)}; s.dispatchEvent(new Event("change"));`);
    await p.until("document.querySelector('#chart img') !== window.last", name);
    assert.equal(await p.run("return document.getElementById('spec').value"), text);
    assert.equal(await p.run(`return ${ERROR}`), "", name);
    assert.ok(await p.run("return document.querySelector('#chart img').naturalWidth > 100"), name);
  }
  await p.close();
});

test("build.sh counts everything a first visit fetches", async () => {
  asked.length = 0;
  const p = await open();
  await p.until(begins("Net revenue change"));
  const [, list] = /for \(const name of (\[.*?\])\)/.exec(readFileSync(`${root}packages/web/build.sh`, "utf8"));
  const fetched = asked.filter((path) => path !== "/favicon.ico").map((path) => path.replace("/some/folder/", "") || "index.html");
  assert.deepEqual(fetched.sort(), JSON.parse(list).sort());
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

/** Holds or changes what the server gives for an example, until `release`. */
function hold(name, other = {}) {
  let release;
  instead.set(name, { held: new Promise((done) => { release = done; }), ...other });
  return () => { release(); instead.delete(name); };
}
const CHOOSE = (name) => `const s = document.getElementById("examples"); s.value = ${JSON.stringify(name)}; s.dispatchEvent(new Event("change"));`;
const STATE = "return { text: document.getElementById('spec').value, name: document.getElementById('examples').value, error: document.getElementById('error').textContent, trouble: document.getElementById('trouble').textContent, invalid: document.getElementById('spec').getAttribute('aria-invalid') }";
const arrived = (path) => new Promise((done) => { const look = () => asked.includes(path) ? done() : setTimeout(look, 10); look(); });
const pause = () => new Promise((done) => setTimeout(done, 300));
const SPEC_IS = (t) => `document.getElementById('spec').value === ${JSON.stringify(t)}`;
/** What `STATE` gives when all is well. */
const fine = (text, name) => ({ text, name, error: "", trouble: "", invalid: "false" });
const MINE = text("plain").replace(/"title": "[^"]*"/, '"title": "Mine"');

test("an example that comes late, or fails late, leaves an edit alone", async () => {
  assert.match(MINE, /"Mine"/);
  for (const other of [{}, { status: 500 }, { body: Buffer.from([0xff]) }]) {
    const p = await open();
    await p.until(begins("Net revenue change"));
    asked.length = 0;
    const release = hold("examples/line.json", other);
    await p.run(CHOOSE("line.json"));
    await arrived("/some/folder/examples/line.json");
    await p.run(FILL(MINE));
    release();
    await pause();
    assert.deepEqual(await p.run(STATE), fine(MINE, ""), JSON.stringify(other));
    await p.until(begins("Mine"));
    await p.close();
  }
});

test("an edit made during the first load is kept and drawn", async () => {
  for (const [path, other] of [["flint.wasm", {}], ["examples/revenue.json", {}], ["examples/revenue.json", { status: 500 }]]) {
    asked.length = 0;
    const release = hold(path, other);
    const p = await open();
    await arrived(`/some/folder/${path}`);
    await p.until("document.readyState !== 'loading'");
    await pause();
    await p.run(FILL(MINE));
    release();
    await p.until(begins("Mine"));
    await pause();
    assert.deepEqual(await p.run(STATE), fine(MINE, ""), path);
    await p.close();
  }
});

test("of two choices the last one counts, whichever comes first", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  asked.length = 0;
  const release = hold("examples/line.json");
  await p.run(CHOOSE("line.json"));
  await arrived("/some/folder/examples/line.json");
  await p.run(CHOOSE("plain.json"));
  await p.until(`document.getElementById('spec').value === ${JSON.stringify(text("plain"))}`);
  release();
  await pause();
  assert.deepEqual(await p.run(STATE), fine(text("plain"), "plain.json"));
  await p.close();
});

test("an example replaces edited text only after a yes", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  dialogs.length = 0;
  await p.run(CHOOSE("line.json"));
  await p.until(`document.getElementById('spec').value === ${JSON.stringify(text("line"))}`);
  assert.deepEqual(dialogs, [], "nothing was edited");
  await p.run(FILL(MINE));
  agree = false;
  await p.run(CHOOSE("plain.json"));
  await pause();
  assert.equal(dialogs.length, 1);
  assert.deepEqual(await p.run(STATE), fine(MINE, ""));
  agree = true;
  await p.run(CHOOSE("plain.json"));
  await p.until(`document.getElementById('spec').value === ${JSON.stringify(text("plain"))}`);
  assert.equal(dialogs.length, 2);
  await p.close();
});

test("a choice that is then cancelled drops the example on its way", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  await p.run(FILL(MINE));
  asked.length = 0;
  const release = hold("examples/plain.json");
  agree = true;
  await p.run(CHOOSE("plain.json"));
  await arrived("/some/folder/examples/plain.json");
  agree = false;
  await p.run(CHOOSE("waterfall.json"));
  agree = true;
  release();
  await pause();
  assert.deepEqual(await p.run(STATE), fine(MINE, ""));
  assert.ok(await p.run(`return ${begins("Mine")}`));
  await p.close();
});

test("an edited example is listed as one's own, and can be chosen again", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  await p.run(FILL(MINE));
  assert.deepEqual(await p.run("const o = document.getElementById('examples').selectedOptions[0]; return [o.textContent, o.disabled]"), ["Your own", true]);
  await p.run(CHOOSE("revenue.json"));
  await p.until(SPEC_IS(text("revenue")));
  assert.deepEqual(await p.run(STATE), fine(text("revenue"), "revenue.json"));
  await p.close();
});

test("a request that is overtaken is stopped", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  for (const then of [FILL(MINE), CHOOSE("plain.json")]) {
    asked.length = dropped.length = 0;
    const release = hold("examples/line.json");
    await p.run(CHOOSE("line.json"));
    await arrived("/some/folder/examples/line.json");
    await p.run(then);
    await pause();
    assert.deepEqual(dropped, ["/some/folder/examples/line.json"]);
    release();
  }
  await p.close();
});

test("an example overtaken after its last byte came is still dropped", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  await p.run(`const { arrayBuffer } = Response.prototype;
    Response.prototype.arrayBuffer = async function () { const all = await arrayBuffer.call(this); await new Promise((done) => { window.go = done; }); return all; };`);
  await p.run(CHOOSE("line.json"));
  await p.until("window.go");
  await p.run(FILL(MINE));
  await p.run("go()");
  await pause();
  assert.deepEqual(await p.run(STATE), fine(MINE, ""));
  await p.close();
});

test("an example that fails to load says nothing about the spec", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  instead.set("examples/line.json", { status: 500 });
  const failed = async () => {
    await p.run(CHOOSE("line.json"));
    await p.until("document.getElementById('trouble').textContent.startsWith('Could not open line.json: ')");
    const { trouble, ...rest } = await p.run(STATE);
    return rest;
  };
  assert.deepEqual(await failed(), { text: text("revenue"), name: "revenue.json", error: "", invalid: "false" });
  // The next edit clears it, here with a broken spec, whose error then stays through another failure.
  await p.run(FILL("{"));
  const broken = await p.run(STATE);
  assert.match(broken.error, /^Line 1/);
  assert.equal(broken.trouble, "");
  const { trouble, ...rest } = broken;
  assert.deepEqual(await failed(), rest);
  await p.shot("trouble");
  // A choice clears it too, before its example is here.
  asked.length = 0;
  const release = hold("examples/plain.json");
  await p.run(CHOOSE("plain.json"));
  assert.equal((await p.run(STATE)).trouble, "");
  release();
  await p.until(SPEC_IS(text("plain")));
  assert.deepEqual(await p.run(STATE), fine(text("plain"), "plain.json"));
  instead.clear();
  await p.close();
});

test("a decode that never ends is given up on", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  await p.run(`
    (await import("./page.js")).patience.decode = 200;
    window.made = 0; window.revoked = 0; window.stuck = []; window.stick = true;
    const { createObjectURL, revokeObjectURL } = URL, { decode } = HTMLImageElement.prototype;
    URL.createObjectURL = (b) => { made++; return createObjectURL.call(URL, b); };
    URL.revokeObjectURL = (u) => { revoked++; revokeObjectURL.call(URL, u); };
    HTMLImageElement.prototype.decode = function () { return stick ? new Promise((done) => stuck.push(done)) : decode.call(this); };
    window.put = (title) => { const s = document.getElementById("spec"); s.value = ${JSON.stringify(MINE)}.replace("Mine", title); s.dispatchEvent(new Event("input")); };
    put("one."); put("two."); stick = false; put("three.");`);
  await p.until(begins("three."));
  await p.until("made === revoked");
  assert.deepEqual(await p.run(`return [made, stuck.length, ${ERROR}]`), [2, 1, ""]);
  await p.run("stuck[0]()");
  await pause();
  assert.ok(await p.run(`return ${begins("three.")}`));
  // With nothing newer to show, it says so, and the chart before stays.
  await p.run("stick = true; put('four.')");
  await p.until(`${ERROR}.includes("took too long")`);
  assert.ok(await p.run(`return made === revoked && ${begins("three.")}`));
  await p.run("stick = false; put('five.')");
  await p.until(begins("five."));
  assert.equal(await p.run(`return ${ERROR}`), "");
  await p.close();
});

test("an example is read as strictly as the command-line tool reads it", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  const before = await p.run(STATE);
  instead.set("examples/plain.json", { body: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text("plain"))]) });
  instead.set("examples/line.json", { body: Buffer.from([0x7b, 0xff]) });
  await p.run(CHOOSE("line.json"));
  await p.until("document.getElementById('trouble').textContent !== ''");
  assert.deepEqual(await p.run(STATE), { ...before, trouble: "Could not open line.json: the input is not UTF-8 text" });
  await p.run(CHOOSE("plain.json"));
  await p.until("document.getElementById('spec').value.startsWith('\\ufeff{')");
  const { Renderer } = await import("../flint.js");
  const { wasm } = await import("./specs.js");
  assert.equal(await p.run(`return ${ERROR}`), new Renderer(wasm()).draw(`\ufeff${text("plain")}`).error ?? "");
  instead.clear();
  await p.close();
});

test("charts are decoded one at a time, and every blob URL is given back", async () => {
  const p = await open();
  await p.until(begins("Net revenue change"));
  // Each decode waits until the test lets it end, well or badly.
  await p.run(`
    window.made = 0; window.revoked = 0; window.most = 0; window.held = [];
    const { createObjectURL, revokeObjectURL } = URL, { decode } = HTMLImageElement.prototype;
    URL.createObjectURL = (b) => { made++; most = Math.max(most, made - revoked); return createObjectURL.call(URL, b); };
    URL.revokeObjectURL = (u) => { revoked++; revokeObjectURL.call(URL, u); };
    HTMLImageElement.prototype.decode = function () { return new Promise((done, failed) => held.push({ alt: this.alt, good: () => decode.call(this).then(done, failed), bad: () => failed(new Error("planted")) })); };
    window.put = (title) => { const s = document.getElementById("spec"); s.value = ${JSON.stringify(MINE)}.replace("Mine", title); s.dispatchEvent(new Event("input")); };
    window.first = document.querySelector("#chart img");`);
  const counts = () => p.run("return { made, revoked, most, held: held.length }");

  // A hundred in one task: the first is decoded, the last waits, and the chart stays.
  await p.run("for (let i = 1; i <= 100; i++) put(`n${i}.`);");
  await pause();
  assert.deepEqual(await counts(), { made: 1, revoked: 0, most: 1, held: 1 });
  assert.ok(await p.run("return document.querySelector('#chart img') === first"));
  // The first was overtaken, so that it fails is no news.
  await p.run("held[0].bad()");
  await p.until("held.length === 2");
  assert.ok(await p.run("return held[1].alt.startsWith('n100.')"));
  assert.deepEqual(await p.run(`return [${ERROR}, document.querySelector('#chart img') === first, document.getElementById("spec").getAttribute("aria-invalid")]`), ["", true, "false"]);
  await p.run("held[1].good()");
  await p.until(begins("n100."));
  await p.until("made === revoked");
  assert.deepEqual(await counts(), { made: 2, revoked: 2, most: 1, held: 2 });

  // One that is overtaken but good is shown on the way.
  await p.run("put('old.'); put('new.'); held[2].good()");
  await p.until(begins("old."));
  await p.until("held.length === 4");
  await p.run("held[3].good()");
  await p.until(begins("new."));

  // The newest one failing is news, and the chart before it stays.
  await p.run("put('bad.')");
  await p.until("held.length === 5");
  await p.run("held[4].bad()");
  await p.until(`${ERROR}.includes("planted")`);
  assert.ok(await p.run(`return ${begins("new.")}`));
  await p.until("made === revoked");
  assert.deepEqual(await counts(), { made: 5, revoked: 5, most: 1, held: 5 });
  await p.run("put('fine.')");
  await p.until("held.length === 6");
  await p.run("held[5].good()");
  await p.until(begins("fine."));
  assert.equal(await p.run(`return ${ERROR}`), "");

  // A failure does not replace the error of a spec that was broken since.
  await p.run("put('x.'); put('\"'); held[6].bad()");
  await pause();
  assert.match(await p.run(`return ${ERROR}`), /^Line /);
  // Nor is it news when the same text is back and waits for its own turn.
  await p.run("put('y.'); put('z.'); put('y.'); held[7].bad()");
  await p.until("held.length === 9");
  assert.equal(await p.run(`return ${ERROR}`), "");
  await p.run("held[8].good()");
  await p.until(begins("y."));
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
  await p.run(`const { show } = await import("./page.js"); show(${JSON.stringify(hostile)}, ["<img src=x onerror=window.ran=1>"]);`);
  await p.until(begins("hostile"));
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
