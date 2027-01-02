// Specs for the tests: the examples, random ones and damaged ones. The same seed always gives the same specs.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../../../", import.meta.url));
export const examples = readdirSync(`${root}examples`).filter((f) => f.endsWith(".json")).sort()
  .map((name) => ({ name, text: readFileSync(`${root}examples/${name}`, "utf8") }));
export const wasm = () => new WebAssembly.Module(readFileSync(`${root}dist/web/flint.wasm`));

/** Mulberry32. */
export function dice(seed) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const upto = (n) => Math.floor(next() * n);
  return { next, upto, pick: (list) => list[upto(list.length)], chance: (p) => next() < p };
}

const NAMES = ["a", "b", "North", "South east", "A rather long name that will not fit under one bar", "", " ", "é 漢字 😀", "<script>alert(1)</script>",
  "\"'&<>", "&amp;", "a\\nb", "a\nb", "\u0000\u0001\u001f", "\u202eabc", "\ufeffx", "]]>", "<b>x</b>", "0", "true"];
const TYPES = ["Bar Chart", "Grouped Bar Chart", "Stacked Bar Chart", "Histogram", "Waterfall Chart", "Line Chart", "Area Chart", "Scatter Plot", "Lollipop Chart", "Ranged Dot Plot",
  "Pyramid Chart", "Gantt Chart", "Bullet Chart", "Range Area Chart", "ECDF Plot", "Density Plot", "Streamgraph", "Bump Chart",
  "Boxplot", "Strip Plot", "Violin Plot", "Slope Chart", "Candlestick Chart", "Heatmap", "Calendar Heatmap",
  "Pie Chart", "Donut Chart", "Rose Chart", "Radar Chart"];
const ROUND = TYPES.slice(-4);

export function randomSpec(d) {
  const type = d.pick(TYPES);
  const power = 10 ** (d.upto(13) - 5);
  const amount = () => d.chance(0.05) ? null : d.chance(0.1) ? 0 : (d.next() * (d.chance(0.5) ? 1 : 2) - (d.chance(0.5) ? 0 : 0.7)) * power;
  const date = (i) => new Date(Date.UTC(2020, 0, 1) + i * step).toISOString().slice(0, step < 864e5 ? 19 : 10) + (step < 864e5 ? "Z" : "");
  const step = d.pick([1e3, 36e5, 864e5, 7 * 864e5, 31 * 864e5, 366 * 864e5]);
  const numbers = ["Histogram", "Scatter Plot", "ECDF Plot", "Density Plot"].includes(type) || (["Line Chart", "Area Chart", "Range Area Chart", "Streamgraph", "Bump Chart"].includes(type) && d.chance(0.4));
  const dates = d.chance(0.5);
  const x = (i) => (numbers ? amount() : dates ? date(i) : d.chance(0.5) ? d.pick(NAMES) : `item ${i}`);
  const round = ROUND.includes(type);
  const many = type === "Slope Chart" ? 2 : d.pick([1, 2, 5, 12, 40]), series = d.pick([0, 0, 1, 3, 9]);
  const values = [];
  for (let i = 0; i < many; i++)
    for (let s = 0; s < Math.max(series, 1); s++)
      if (!d.chance(0.1)) values.push({ x: x(i), y: (round || type === "Streamgraph") && d.chance(0.95) ? Math.abs(amount()) : amount(), s: s % 2 ? `series ${s}` : NAMES[s] });
  const side = () => 160 + d.upto(900);
  const chart = { chartType: type, encodings: { x: "x" } };
  if (type !== "Histogram") chart.encodings.y = d.chance(0.3) ? { field: "y", aggregate: d.pick(["sum", "mean", "count"]), title: d.pick(NAMES) } : "y";
  if (series && type !== "Waterfall Chart") chart.encodings.color = "s";
  if (type === "Rose Chart") delete chart.encodings.color;
  if (type === "Pie Chart" || type === "Donut Chart") {
    chart.encodings = { size: chart.encodings.y, color: "x" };
    if (d.chance(0.3)) chart.chartProperties = { innerRadius: d.upto(200) };
  }
  if (type === "ECDF Plot" || type === "Density Plot") delete chart.encodings.y;
  if (type === "Range Area Chart") {
    for (const row of values) row.z = amount();
    chart.encodings.y2 = "z";
  }
  if (type === "Candlestick Chart") {
    for (const row of values) {
      const sorted = [0, 1, 2, 3].map(() => d.next() * power).sort((a, b) => a - b);
      [row.l, row.o, row.c, row.h] = d.chance(0.9) ? sorted : sorted.reverse();
    }
    chart.encodings = { x: "x", open: "o", high: "h", low: "l", close: "c" };
  }
  if (type.endsWith("Heatmap")) {
    const color = chart.encodings.y;
    chart.encodings = { x: "x", color, ...(type === "Heatmap" && { y: "s" }) };
  }
  const other = { "Gantt Chart": "x2", "Bullet Chart": "goal" }[type];
  if (other) {
    for (const row of values) row.z = amount();
    chart.encodings = { x: "y", [other]: "z", y: "x", ...(series && other === "x2" && { color: "s" }) };
  } else if (["Bar Chart", "Grouped Bar Chart", "Stacked Bar Chart", "Waterfall Chart", "Lollipop Chart", "Ranged Dot Plot", "Pyramid Chart"].includes(type) && d.chance(0.4)) {
    const { x, y } = chart.encodings;
    Object.assign(chart.encodings, { x: y, y: x });
  }
  if (d.chance(0.6)) chart.title = d.pick(NAMES);
  if (d.chance(0.5)) chart.baseSize = { width: side(), height: side() };
  if (d.chance(0.3)) chart.canvasSize = { width: side(), height: side() };
  return JSON.stringify({ data: { values }, semantic_types: { x: numbers ? "Number" : dates ? "Date" : "Category", y: "Number", z: "Number", s: "Category" }, chart_spec: chart });
}

const ODD = [null, true, "", "x", -1, 0, 1e308, -1e200, 1e-320, 9007199254740993, 1.5, [], {}, [[]], "9999-12-31", "0001-01-01", "2026-02-30", "\ud800", "sum", "temporal",
  "quantitative", "nominal", "Year", "Date", "Price", ...TYPES, ...NAMES];

/** Still JSON, but with up to three values swapped, dropped or doubled. This gets past the parser, where cuts do not. */
export function damagedValues(d, source) {
  const spec = JSON.parse(source);
  for (let n = 1 + d.upto(3); n > 0; n--) {
    let at = spec;
    for (;;) {
      const keys = Object.keys(at);
      if (!keys.length) break;
      const key = d.pick(keys);
      if (at[key] !== null && typeof at[key] === "object" && d.chance(0.85)) { at = at[key]; continue; }
      if (d.chance(0.15)) Array.isArray(at) ? at.splice(key, 1) : delete at[key];
      else if (d.chance(0.1)) Array.isArray(at) ? at.push(at[key]) : (at[d.pick(NAMES)] = at[key]);
      else at[key] = structuredClone(d.pick(ODD));
      break;
    }
  }
  return JSON.stringify(spec);
}

/** Bytes changed, added and taken out, so often not JSON, and not always UTF-8. */
export function damagedBytes(d, source) {
  const bytes = [...Buffer.from(source)];
  for (let n = 1 + d.upto(4); n > 0; n--) {
    const at = d.upto(bytes.length + 1);
    if (d.chance(0.5)) bytes[Math.min(at, bytes.length - 1)] = d.upto(256);
    else bytes.splice(at, d.upto(4), ...(d.chance(0.5) ? [d.pick([...Buffer.from('{}[]",:\\-.e0')])] : []));
  }
  return Uint8Array.from(bytes);
}
