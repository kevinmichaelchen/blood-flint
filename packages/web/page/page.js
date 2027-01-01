import { Renderer } from "./flint.js";

const [examples, spec, error, chart, notes] = ["examples", "spec", "error", "chart", "notes"].map((id) => document.getElementById(id));

const get = async (path) => {
  const reply = await fetch(path);
  if (!reply.ok) throw new Error(`${path}: ${reply.status} ${reply.statusText}`);
  return reply;
};

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** As `Response.text()` would, but it keeps a byte order mark and refuses what is not UTF-8, as the renderer does. */
async function textOf(reply) {
  const bytes = await reply.arrayBuffer();
  try {
    return decoder.decode(bytes);
  } catch {
    throw new Error("the input is not UTF-8 text");
  }
}

let renderer;
/** Every edit and every choice of an example raises this. What began under an older one must not touch the editor or the error. */
let generation = 0;
/** The example in the editor, and its text there before any edit. */
let opened = { name: "", text: "" };

function complain(message) {
  error.textContent = message;
  spec.setAttribute("aria-invalid", String(message !== ""));
}

let decoding = false, waiting;

/**
 * Shows a chart as an `<img>`. Browsers never run scripts, follow links or load anything for an SVG in an image, so
 * this is safe whatever the SVG holds. While one is decoded, only the newest of the others waits.
 */
export async function show(svg, said) {
  waiting = { svg, said, from: generation };
  if (decoding) return;
  decoding = true;
  while (waiting) {
    const next = waiting;
    waiting = undefined;
    try {
      await replace(next);
    } catch (e) {
      if (next.from === generation) complain(`The browser could not show the chart, which is a bug: ${e.message}`);
    }
  }
  decoding = false;
}

async function replace({ svg, said }) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    // A document that is only parsed runs nothing either.
    const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    img.alt = ["title", "desc"].map((tag) => root.querySelector(`:scope > ${tag}`)?.textContent).filter(Boolean).join(". ");
    img.src = url;
    // Waiting here means the last chart stays until the next one can be painted.
    await img.decode();
    chart.replaceChildren(img);
    notes.replaceChildren(...said.map((note) => Object.assign(document.createElement("li"), { textContent: note })));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function redraw() {
  // Before the renderer is here, the edit only has to be kept.
  if (!renderer) return;
  try {
    const drawn = renderer.draw(spec.value);
    complain(drawn.error ?? "");
    if (drawn.error === undefined) show(drawn.svg, drawn.notes);
  } catch (e) {
    complain(`The renderer failed, which is a bug: ${e.message}`);
  }
}

async function open(name) {
  const mine = ++generation;
  try {
    const text = await textOf(await get(`examples/${encodeURIComponent(name)}`));
    if (mine !== generation) return;
    spec.value = text;
    spec.scrollTop = 0;
    // Read back, as a text area changes line ends.
    opened = { name, text: spec.value };
    redraw();
  } catch (e) {
    if (mine !== generation) return;
    examples.value = opened.name;
    complain(`Could not open ${name}: ${e.message}`);
  }
}

spec.addEventListener("input", () => {
  generation++;
  // An example still on its way will not be opened now.
  examples.value = opened.name;
  redraw();
});

examples.addEventListener("change", () => {
  const edited = spec.value !== "" && spec.value !== opened.text;
  if (edited && !confirm(`Replace your edited spec with ${examples.value}?`)) examples.value = opened.name;
  else open(examples.value);
});

try {
  const [module, names] = await Promise.all([
    // Not compileStreaming, which needs a server that knows the type of a .wasm file.
    get("flint.wasm").then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)),
    get("examples.json").then((r) => r.json()),
  ]);
  renderer = new Renderer(module);
  examples.append(...names.map((name) => new Option(name)));
  // Anything typed while this loaded comes first.
  if (generation > 0 || spec.value !== "") {
    examples.value = "";
    redraw();
  } else {
    examples.value = "revenue.json";
    await open(examples.value);
  }
} catch (e) {
  complain(`The page could not start. ${e.message}`);
}
