// Draws every example with both tools, then measures the drawings in Chrome, where text has its real
// size. Run ./flint's build first, then: node compare.mjs. Writes dist/compare/.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const out = join(root, 'dist/compare');
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(out, { recursive: true });

const cli = join(here, 'node_modules/flint-chart-mcp/dist/flint-chart.js');
const tools = {
  blood: (i, o) => [join(root, 'flint'), [i, '-o', o]],
  'flint-cli': (i, o) => [process.execPath, [cli, i, '-o', o]],
  'flint-lib': (i, o) => [process.execPath, [join(here, 'svg.mjs'), i, o]],
};
const drawings = [];
for (const f of readdirSync(join(root, 'examples')).sort()) {
  const name = f.replace('.json', '');
  for (const [tool, command] of Object.entries(tools)) {
    const file = join(out, `${name}.${tool}.svg`);
    rmSync(file, { force: true });
    const r = spawnSync(...command(join(root, 'examples', f), file), { encoding: 'utf8', timeout: 20_000 });
    const said = (r.stderr ?? '').trim().split('\n').filter((l) => l && !l.startsWith('Wrote') && !/^\s+at /.test(l))[0] ?? '';
    drawings.push({ name, tool, said, svg: existsSync(file) ? readFileSync(file, 'utf8') : null });
  }
}

// Runs in the page.
function measure() {
  const number = (s) => {
    const m = /^([−-]?)([\d,.]+)([kMBT]?)$/.exec(s);
    return m ? (m[1] ? -1 : 1) * Number(m[2].replaceAll(',', '')) * { '': 1, k: 1e3, M: 1e6, B: 1e9, T: 1e12 }[m[3]] : NaN;
  };
  const results = [];
  for (const host of document.querySelectorAll('.drawing')) {
    const svg = host.querySelector('svg');
    const all = svg.getBoundingClientRect();
    const texts = [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim()).map((t) => {
      const b = t.getBoundingClientRect();
      const upright = b.height > b.width && t.textContent.length > 2;
      // Line boxes are taller than letters, so trim them before looking for overlaps.
      const [dx, dy] = upright ? [b.width * 0.2, 0.5] : [0.5, b.height * 0.2];
      return { text: t.textContent, l: b.left + dx, r: b.right - dx, t: b.top + dy, b: b.bottom - dy, mid: (b.top + b.bottom) / 2, el: t };
    });
    const bars = [...svg.querySelectorAll('path[aria-roledescription=bar], .pele-bar rect')].map((e) => e.getBoundingClientRect());
    // The corners of each line and area, where they are on the screen.
    const corners = [...svg.querySelectorAll('path[aria-roledescription="line mark"], path[aria-roledescription="area mark"], .pele-line path, .pele-area path')].flatMap((e) => {
      const at = e.getScreenCTM();
      return [...e.getAttribute('d').matchAll(/[ML]\s*(-?[\d.e-]+)[ ,]+(-?[\d.e-]+)/g)].map((m) => new DOMPoint(+m[1], +m[2]).matrixTransform(at).y);
    });
    const dots = [...svg.querySelectorAll('.role-mark path[aria-roledescription=point], .role-mark path[aria-roledescription=circle], .pele-points ellipse')].map((e) => e.getBoundingClientRect()).map((b) => (b.top + b.bottom) / 2);
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const overlaps = [];
    texts.forEach((a, i) => texts.slice(i + 1).forEach((b) => { if (hit(a, b)) overlaps.push(`${a.text} / ${b.text}`); }));
    for (const a of texts) for (const b of bars) if (hit(a, { l: b.left, r: b.right, t: b.top, b: b.bottom })) overlaps.push(`${a.text} / a bar`);
    const clipped = texts.filter((t) => t.l < all.left - 1 || t.r > all.right + 1 || t.t < all.top - 1 || t.b > all.bottom + 1).map((t) => t.text);
    const ticks = texts.filter((t) => t.el.closest('.pele-y-label') || (t.el.getAttribute('text-anchor') === 'end' && t.el.closest('.role-axis-label')))
      .map((t) => ({ text: t.text, v: number(t.text), y: t.mid, r: t.r })).filter((t) => !Number.isNaN(t.v))
      // Labels of the value axis end at one line. The last one on x can be anchored at its end too.
      .filter((t, _, all) => t.r < Math.min(...all.map((o) => o.r)) + 3).sort((a, b) => a.v - b.v);
    let values = [], beyond = 0;
    if (ticks.length > 1) {
      const [lo, hi] = [ticks[0], ticks.at(-1)];
      const unit = (lo.y - hi.y) / (hi.v - lo.v);
      const zero = lo.y + lo.v * unit;
      values = bars.map((b) => ((b.top + b.bottom) / 2 <= zero ? 1 : -1) * b.height / unit);
      if (corners.length || dots.length) values = [...corners, ...dots].map((y) => (zero - y) / unit);
      beyond = bars.filter((b) => b.top < hi.y - 3 || b.bottom > lo.y + 3).length;
    }
    results.push({ id: host.id, width: Math.round(all.width), height: Math.round(all.height), bars: bars.length, corners: corners.length, dots: dots.length, overlaps, clipped, beyond,
      cut: texts.filter((t) => t.text.includes('…') || t.text.startsWith('...')).map((t) => t.text), ticks: ticks.map((t) => t.text), values });
  }
  document.body.innerHTML = `<pre>${JSON.stringify(results).replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>`;
}
const page = join(out, 'measure.html');
writeFileSync(page, `<!doctype html><meta charset="utf-8"><body>${drawings.filter((d) => d.svg).map((d) => `<div class="drawing" id="${d.name}.${d.tool}">${d.svg}</div>`).join('\n')}<script>(${measure})()</script>`);
const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--window-size=1600,1000', '--dump-dom', `file://${page}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 40_000, maxBuffer: 1 << 28 });
const measured = JSON.parse(/<pre>(.*)<\/pre>/s.exec(dom)[1].replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'));

for (const d of drawings) {
  const m = measured.find((r) => r.id === `${d.name}.${d.tool}`);
  console.log(`\n${d.name} — ${d.tool}${d.said ? `\n  said: ${d.said}` : ''}`);
  if (!m) { console.log('  no drawing'); continue; }
  console.log(`  ${m.width}×${m.height}, ${m.dots ? `${m.dots} dots` : m.corners ? `${m.corners} corners of lines or areas` : `${m.bars} bars`}, ticks ${m.ticks.join(' ')}`);
  for (const [what, list] of [['overlaps', m.overlaps], ['outside the drawing', m.clipped], ['cut short', m.cut]]) if (list.length) console.log(`  ${what}: ${list.length}: ${list.slice(0, 4).join(' | ')}`);
  if (m.beyond) console.log(`  bars past the end of the axis: ${m.beyond}`);
}

console.log('\nValues read back from the drawings, blood against flint-cli:');
for (const name of new Set(drawings.map((d) => d.name))) {
  const [a, b] = ['blood', 'flint-cli'].map((t) => measured.find((m) => m.id === `${name}.${t}`));
  if (!b) { console.log(`  ${name}: flint drew nothing`); continue; }
  const span = Math.max(...a.values.concat(b.values).map(Math.abs), 1);
  // Flint draws no zero bars that can be seen, and blood-flint draws them 2 px high.
  const shown = (v) => v.filter((x) => Math.abs(x) > span * 0.025).sort((x, y) => x - y);
  const [p, q] = [shown(a.values), shown(b.values)];
  const worst = p.length === q.length ? Math.max(0, ...p.map((v, i) => Math.abs(v - q[i]))) / span : NaN;
  console.log(`  ${name}: ${Number.isNaN(worst) ? `different values (${p.length} and ${q.length})` : `${p.length} values, largest difference ${(worst * 100).toFixed(2)}% of the largest value`}`);
}
