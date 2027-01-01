// No spec traps. `draw` throws if the WebAssembly does, so these only have to come back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Renderer } from "../flint.js";
import { damagedBytes, damagedValues, dice, examples, randomSpec, wasm } from "./specs.js";

const module = wasm();

function tally(t, specs) {
  const r = new Renderer(module);
  let drawn = 0, refused = 0;
  for (const s of specs) {
    const reply = r.draw(s);
    if (reply.error === undefined) { assert.match(reply.svg, /^<svg .*<\/svg>\n?$/s); drawn++; } else { assert.ok(reply.error); refused++; }
  }
  t.diagnostic(`${drawn} drawn, ${refused} refused`);
  return { drawn, refused };
}

test("every example cut at every byte", (t) => {
  const { refused } = tally(t, (function* () {
    for (const { text } of examples) { const bytes = new TextEncoder().encode(text); for (let n = 0; n < bytes.length; n++) yield bytes.subarray(0, n); }
  })());
  assert.ok(refused > 10_000);
});

test("20,000 with damaged bytes", (t) => {
  const d = dice(3);
  const { refused } = tally(t, (function* () { for (let i = 0; i < 20_000; i++) yield damagedBytes(d, d.chance(0.5) ? d.pick(examples).text : randomSpec(d)); })());
  assert.ok(refused > 1000);
});

test("20,000 with damaged values", (t) => {
  const d = dice(4);
  const { drawn, refused } = tally(t, (function* () { for (let i = 0; i < 20_000; i++) yield damagedValues(d, d.chance(0.2) ? d.pick(examples).text : randomSpec(d)); })());
  assert.ok(drawn > 1000 && refused > 1000);
});

test("the size limit, deep nesting and nothing at all", () => {
  const r = new Renderer(module);
  const { text } = examples.find((e) => e.name === "plain.json");
  assert.ok(r.draw(text.padEnd(2_000_000)).svg);
  assert.match(r.draw(text.padEnd(2_000_001)).error, /too long.* 2000000 bytes/);
  assert.match(r.draw("x".repeat(5e7)).error, /too long/);
  for (const open of ["[", '{"a":']) assert.match(r.draw(open.repeat(390_000)).error, /nesting/);
  for (const bad of ["", "null", "\u0000", "\ud800", new Uint8Array([0xff])]) assert.ok(r.draw(bad).error);
});

test("a renderer that failed starts again", () => {
  const r = new Renderer(module);
  assert.throws(() => r.draw({ length: 2 ** 31 }));
  assert.ok(r.draw(examples[0].text).svg);
});
