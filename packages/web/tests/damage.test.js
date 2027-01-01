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

test("a spec that is too long is refused before it is encoded or copied, in the words of the module", (t) => {
  const e = new WebAssembly.Instance(module, {}).exports;
  e.__wasm_call_ctors?.();
  const at = e.blood_alloc(2_000_001, 16) >>> 0;
  const handle = e.flint_draw(at, 2_000_001);
  const length = e.flint_length(handle);
  const out = e.blood_alloc(length, 16) >>> 0;
  assert.ok(e.flint_read(handle, out, length));
  const { message } = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, out, length))).Error;

  const encode = t.mock.method(TextEncoder.prototype, "encode"), into = t.mock.method(TextEncoder.prototype, "encodeInto");
  const r = new Renderer(module);
  for (const long of ["x".repeat(50_000_000), new Uint8Array(50_000_000), "x".repeat(2_000_001), new Uint8Array(2_000_001)]) assert.deepEqual(r.draw(long), { error: message });
  assert.equal(encode.mock.callCount() + into.mock.callCount(), 0);
  // Short enough in units, but not in bytes.
  for (const long of ["\u00e9".repeat(1_000_001), "\u6f22".repeat(2_000_000), "\ud800".repeat(666_667), "\ud83d\ude00".repeat(500_001)]) assert.deepEqual(r.draw(long), { error: message });
  for (const { arguments: [, buffer] } of into.mock.calls) assert.ok(buffer.length <= 2_000_000);
  assert.equal(encode.mock.callCount(), 0);
  // It never even started the module.
  assert.equal(r.memory, 0);
  // Exactly as long as is allowed, in bytes, gets through to the parser.
  for (const just of ["\u00e9".repeat(1_000_000), "\ud83d\ude00".repeat(500_000)]) assert.match(r.draw(just).error, /^Line 1/);
});

test("after a trap in the middle of a call, the next one gets a new instance", (t) => {
  const Real = WebAssembly.Instance;
  let made = 0, trap = false;
  t.after(() => { WebAssembly.Instance = Real; });
  WebAssembly.Instance = function (...given) {
    made++;
    const { exports } = new Real(...given);
    // No address with a length is what the module itself traps on, after the spec was copied in.
    return { exports: { ...exports, flint_draw: (at, length) => exports.flint_draw(trap ? 0 : at, length) } };
  };
  const r = new Renderer(module);
  const good = r.draw(examples[0].text);
  assert.ok(good.svg);
  r.draw(examples[1].text);
  assert.equal(made, 1);
  trap = true;
  assert.throws(() => r.draw(examples[0].text), WebAssembly.RuntimeError);
  assert.equal(r.memory, 0);
  trap = false;
  assert.deepEqual(r.draw(examples[0].text), good);
  assert.equal(made, 2);
});
