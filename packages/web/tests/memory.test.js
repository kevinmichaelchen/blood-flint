// Memory is given back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Renderer } from "../flint.js";
import { damagedBytes, damagedValues, dice, examples, randomSpec, wasm } from "./specs.js";

const module = wasm();
const d = dice(2);
const specs = [...examples.map((e) => e.text), ...Array.from({ length: 200 }, () => randomSpec(d))];
for (let i = 0; i < 100; i++) specs.push(damagedValues(d, randomSpec(d)), damagedBytes(d, examples[i % examples.length].text));

test("10,000 calls in a row leave the memory as it was", (t) => {
  const r = new Renderer(module);
  const round = () => { for (const s of specs) r.draw(s); };
  // Different orders leave different gaps, so it may still grow a little at first.
  for (let i = 0; i < 3; i++) round();
  const before = r.memory;
  let calls = 0;
  for (; calls < 10_000; calls += specs.length) round();
  t.diagnostic(`${before} bytes before, ${r.memory} after ${calls} more calls`);
  assert.equal(r.memory, before);
});

test("the count of memory would show a reply that is never freed", () => {
  const e = new WebAssembly.Instance(module, {}).exports;
  e.__wasm_call_ctors?.();
  const text = new TextEncoder().encode(examples.find((x) => x.name === "revenue.json").text);
  const at = e.blood_alloc(text.length, 16) >>> 0;
  new Uint8Array(e.memory.buffer, at, text.length).set(text);
  e.flint_draw(at, text.length);
  const before = e.memory.buffer.byteLength;
  for (let i = 0; i < 1000; i++) e.flint_draw(at, text.length);
  assert.ok(e.memory.buffer.byteLength > before + 1000 * 5000);
});

test("a huge chart does not keep its memory", () => {
  const r = new Renderer(module);
  const values = Array.from({ length: 40_000 }, (_, i) => ({ x: i, y: i % 97 }));
  const { svg } = r.draw(JSON.stringify({ data: { values }, chart_spec: { chartType: "Scatter Plot", encodings: { x: "x", y: "y" } } }));
  assert.ok(svg.length > 1e6);
  assert.ok(r.memory <= 32 * 2 ** 20);
  assert.ok(r.draw(examples[0].text).svg);
});
