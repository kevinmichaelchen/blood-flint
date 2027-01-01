// Times both tools on examples/revenue.json: node bench.mjs. Takes about 40 seconds.
// Commands take turns, so that a change in the machine's load touches all of them.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const out = join(root, 'dist/bench');
const spec = join(root, 'examples/revenue.json');
mkdirSync(out, { recursive: true });
const node = process.execPath;
const cli = join(here, 'node_modules/flint-chart-mcp/dist/flint-chart.js');

// The smallest honest install: one file with only what the Vega-Lite path needs.
const bundle = join(out, 'flint-bundle.mjs');
await build({ entryPoints: [join(here, 'svg.mjs')], bundle: true, minify: true, platform: 'node', format: 'esm', outfile: bundle, external: ['echarts'], logLevel: 'error' });
const cache = { ...process.env, NODE_COMPILE_CACHE: join(out, 'cache') };
rmSync(cache.NODE_COMPILE_CACHE, { recursive: true, force: true });

const svg = (n) => join(out, `${n}.svg`);
const commands = {
  'blood-flint': [join(root, 'flint'), [spec, '-o', svg('blood')]],
  'flint-chart CLI': [node, [cli, spec, '-o', svg('cli')]],
  'flint-chart CLI, compile cache': [node, [cli, spec, '-o', svg('cli2')], cache],
  'library, one bundled file': [node, [bundle, spec, svg('bundle')]],
  'library, bundled, compile cache': [node, [bundle, spec, svg('bundle2')], cache],
  'node doing nothing': [node, ['-e', '0']],
};
const times = Object.fromEntries(Object.keys(commands).map((k) => [k, []]));
const RUNS = 25;
for (let i = -3; i < RUNS; i++) {
  for (const [name, [file, args, env]] of Object.entries(commands)) {
    const start = process.hrtime.bigint();
    const r = spawnSync(file, args, { env: env ?? process.env, stdio: 'ignore' });
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    if (r.status !== 0) throw new Error(`${name} failed`);
    if (i >= 0) times[name].push(ms);
  }
}
const row = (name, t) => {
  t.sort((a, b) => a - b);
  console.log(`| ${name} | ${t[t.length >> 1].toFixed(1)} | ${t[0].toFixed(1)} | ${t.at(-1).toFixed(1)} |`);
};
console.log(`node ${process.version}, ${RUNS} runs each\n| From start to finished file | median ms | fastest | slowest |\n|---|---|---|---|`);
for (const [name, t] of Object.entries(times)) row(name, t);

const input = JSON.parse(readFileSync(spec, 'utf8'));
const { renderSvg } = await import('flint-chart/render');
const { renderChart } = await import('flint-chart-mcp/render');
const warm = async (draw) => {
  const t = [];
  for (let i = -200; i < 200; i++) {
    const s = performance.now();
    await draw(structuredClone(input));
    if (i >= 0) t.push(performance.now() - s);
  }
  return t;
};
console.log('\n| Warm, in one process, no file access | median ms | fastest | slowest |\n|---|---|---|---|');
row('library (renderSvg)', await warm((x) => renderSvg(x)));
row('as the CLI draws (real text widths)', await warm((x) => renderChart(x, 'vegalite', { format: 'svg' })));
// The Blood side cannot stay warm from the command line, so starting it on a usage request gives
// the part of its time that is not drawing.
const t = [];
for (let i = -3; i < 50; i++) {
  const s = process.hrtime.bigint();
  spawnSync(join(root, 'flint'), ['--help'], { stdio: 'ignore' });
  if (i >= 0) t.push(Number(process.hrtime.bigint() - s) / 1e6);
}
row('blood-flint start and stop only', t);

const mb = (p) => (statSync(p).size / 1e6).toFixed(1);
console.log(`\nblood-flint ${mb(join(root, 'flint'))} MB, bundle ${mb(bundle)} MB, node ${mb(node)} MB`);
