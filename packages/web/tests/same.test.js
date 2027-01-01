// The same SVG, notes and errors as the command-line tool, byte for byte. Only the size limit differs. Needs ./flint, or FLINT with its path.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { Renderer } from "../flint.js";
import { damagedBytes, damagedValues, dice, examples, randomSpec, root, wasm } from "./specs.js";

const renderer = new Renderer(wasm());

const native = (text) => new Promise((done) => {
  const run = execFile(process.env.FLINT ?? `${root}flint`, [], { maxBuffer: 2 ** 28 }, (fault, out, said) => done({ code: fault ? fault.code : 0, out, said }));
  run.stdin.end(text);
});

async function compare(name, text) {
  const theirs = await native(text);
  const ours = renderer.draw(text);
  if (ours.error !== undefined) {
    assert.deepEqual({ code: 1, out: "", said: `flint: ${ours.error}\n` }, theirs, `${name}: ${text}`);
    return false;
  }
  assert.deepEqual({ code: 0, out: ours.svg, said: ours.notes.map((n) => `note: ${n}\n`).join("") }, theirs, `${name}: ${text}`);
  return true;
}

async function drawn(specs) {
  let count = 0;
  for (let i = 0; i < specs.length; i += 4)
    count += (await Promise.all(specs.slice(i, i + 4).map(({ name, text }) => compare(name, text)))).filter(Boolean).length;
  return count;
}

test("every example", async () => assert.equal(await drawn(examples), examples.length));

test("random specs, and damaged ones", async (t) => {
  const d = dice(1);
  const random = Array.from({ length: 400 }, (_, i) => ({ name: `random ${i}`, text: randomSpec(d) }));
  const damaged = Array.from({ length: 400 }, (_, i) => ({ name: `damaged ${i}`, text: damagedValues(d, d.pick(random).text) }));
  const good = await drawn(random), bad = await drawn(damaged);
  t.diagnostic(`drawn: ${good} of 400 random and ${bad} of 400 damaged specs. The rest gave the same error`);
  assert.ok(good >= 200, `only ${good} drawn`);
});

test("raw bytes", async (t) => {
  const plain = Buffer.from(examples.find((e) => e.name === "plain.json").text);
  const inside = plain.indexOf('"title"') + 2;
  const within = (...bytes) => Buffer.concat([plain.subarray(0, inside), Buffer.from(bytes), plain.subarray(inside)]);
  const all = {
    "FF alone": Buffer.from([0xff]), "FF in a name": within(0xff), "a byte order mark": Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), plain]),
    "only a byte order mark": Buffer.from([0xef, 0xbb, 0xbf]), "NUL alone": Buffer.from([0]), "NUL in a name": within(0), "NUL at the end": Buffer.concat([plain, Buffer.from([0])]),
    "a cut character in a name": within(0xe6, 0xbc), "a cut character at the end": Buffer.concat([plain, Buffer.from([0xf0, 0x9f, 0x98])]),
    "a surrogate": within(0xed, 0xa0, 0x80), "a long form": within(0xc0, 0x80), nothing: Buffer.alloc(0),
  };
  for (const [name, bytes] of Object.entries(all)) await compare(name, bytes);
  for (const name of ["FF alone", "FF in a name", "a cut character in a name"]) assert.equal(renderer.draw(all[name]).error, "the input is not UTF-8 text");
  const d = dice(5);
  const count = await drawn(Array.from({ length: 400 }, (_, i) => ({ name: `bytes ${i}`, text: damagedBytes(d, d.pick(examples).text) })));
  t.diagnostic(`drawn: ${count} of 400 with damaged bytes. The rest gave the same error`);
});
