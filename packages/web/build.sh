#!/bin/sh
# Builds the page into dist/web/, ready for any static file server, and prints what a browser has to fetch.
#
# Needs Node, and a clang and wasm-ld that know wasm32. Apple's clang does not, so this looks for Homebrew's.
# Set BLOOD_CC and BLOOD_WASM_LD to use others.
set -eu
cd "$(dirname "$0")/../.."
export PATH="$HOME/.blood/bin:$PATH"
if [ -z "${BLOOD_CC:-}" ]; then
  for clang in /opt/homebrew/opt/llvm/bin/clang /usr/local/opt/llvm/bin/clang; do
    [ ! -x "$clang" ] || { export BLOOD_CC="$clang"; break; }
  done
fi
out=dist/web
mkdir -p "$out"
rm -rf "$out/examples"
mkdir "$out/examples"
scripts/turn.py heavy blood build web --target wasm32-unknown-unknown --emit cdylib --release --opt z --lto full -o "$out/flint.wasm"
cp packages/web/flint.js packages/web/page/* "$out/"
cp examples/*.json "$out/examples/"
node --input-type=module - "$out" <<'JS'
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync } from "node:zlib";
const out = process.argv[2];
writeFileSync(`${out}/examples.json`, JSON.stringify(readdirSync(`${out}/examples`).sort()) + "\n");
const kb = (n) => `${(n / 1000).toFixed(1)} KB`.padStart(9);
let raw = 0, sent = 0;
// The example is the one that page.js opens first.
for (const name of ["flint.wasm", "flint.js", "page.js", "page.css", "index.html", "examples.json", "examples/revenue.json"]) {
  const file = readFileSync(`${out}/${name}`), small = brotliCompressSync(file).length;
  raw += file.length;
  sent += small;
  console.log(`${name.padEnd(22)}${kb(file.length)}  ${kb(small)} with Brotli`);
}
console.log(`${"a first visit".padEnd(22)}${kb(raw)}  ${kb(sent)} with Brotli${sent < 150_000 ? "" : ", over the aim of 150 KB"}`);
console.log("The Brotli sizes are worked out here. The files are not compressed: the server has to do that.");
JS
