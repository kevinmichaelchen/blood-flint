import { Renderer } from "./flint.js";

const [examples, spec, error, chart, notes] = ["examples", "spec", "error", "chart", "notes"].map((id) => document.getElementById(id));

const get = async (path) => {
  const reply = await fetch(path);
  if (!reply.ok) throw new Error(`${path}: ${reply.status} ${reply.statusText}`);
  return reply;
};

let asked = 0, shown = 0;

/**
 * Shows a chart as an `<img>`. Browsers never run scripts, follow links or load anything for an SVG in an image, so
 * this is safe whatever the SVG holds.
 */
export async function show(svg, said) {
  const turn = ++asked;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const img = new Image();
  // A document that is only parsed runs nothing either.
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  img.alt = ["title", "desc"].map((tag) => root.querySelector(`:scope > ${tag}`)?.textContent).filter(Boolean).join(". ");
  img.src = url;
  try {
    // Waiting here means the last chart stays until the next one can be painted.
    await img.decode();
    if (turn < shown) return;
    shown = turn;
    chart.replaceChildren(img);
    notes.replaceChildren(...said.map((note) => Object.assign(document.createElement("li"), { textContent: note })));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function complain(message) {
  error.textContent = message;
  spec.setAttribute("aria-invalid", String(message !== ""));
}

let renderer;

async function redraw() {
  try {
    const drawn = renderer.draw(spec.value);
    complain(drawn.error ?? "");
    if (!drawn.error) await show(drawn.svg, drawn.notes);
  } catch (e) {
    complain(`The renderer failed, which is a bug: ${e.message}`);
  }
}

async function open(name) {
  try {
    const text = await (await get(`examples/${encodeURIComponent(name)}`)).text();
    // Another one may have been picked while this was on its way.
    if (examples.value !== name) return;
    spec.value = text;
    spec.scrollTop = 0;
    await redraw();
  } catch (e) {
    complain(`Could not open the example. ${e.message}`);
  }
}

try {
  const [module, names] = await Promise.all([
    // Not compileStreaming, which needs a server that knows the type of a .wasm file.
    get("flint.wasm").then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)),
    get("examples.json").then((r) => r.json()),
  ]);
  renderer = new Renderer(module);
  examples.append(...names.map((name) => new Option(name, name, false, name === "revenue.json")));
  spec.addEventListener("input", redraw);
  examples.addEventListener("change", () => open(examples.value));
  await (spec.value ? redraw() : open(examples.value));
} catch (e) {
  complain(`The page could not start. ${e.message}`);
}
