import { Renderer } from "./flint.js";

const [examples, trouble, spec, error, chart, notes] = ["examples", "trouble", "spec", "error", "chart", "notes"].map((id) => document.getElementById(id));

const get = async (path, signal) => {
  const reply = await fetch(path, { signal });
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
/** The example opened last, and its text in the editor before any edit. */
let opened = { name: "", text: "" };
/** Stops the example on its way, if there is one. */
let latest = new AbortController();

/** Every edit and every choice, even one then cancelled, comes here first. */
function overtake() {
  latest.abort();
  latest = new AbortController();
  trouble.textContent = "";
  return latest.signal;
}

/** Once edited, the text is no longer the example, so that the example can be chosen again. */
const list = () => { examples.value = spec.value === opened.text ? opened.name : ""; };

function complain(message) {
  error.textContent = message;
  spec.setAttribute("aria-invalid", String(message !== ""));
}

/** Milliseconds to wait for the browser to decode a chart. Tests shorten it. */
export const patience = { decode: 5000 };

let decoding = false, waiting;

/**
 * Shows a chart as an `<img>`. Browsers never run scripts, follow links or load anything for an SVG in an image, so
 * this is safe whatever the SVG holds. While one is decoded, only the newest of the others waits.
 */
export async function show(svg, said) {
  waiting = { svg, said, text: spec.value };
  if (decoding) return;
  decoding = true;
  while (waiting) {
    const next = waiting;
    waiting = undefined;
    try {
      await replace(next);
    } catch (e) {
      // Otherwise it is not the chart of what the editor holds now.
      if (!waiting && next.text === spec.value) complain(`The browser could not show the chart: ${e.message}`);
    }
  }
  decoding = false;
}

async function replace({ svg, said }) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  let timer;
  try {
    const img = new Image();
    // A document that is only parsed runs nothing either.
    const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    img.alt = ["title", "desc"].map((tag) => root.querySelector(`:scope > ${tag}`)?.textContent).filter(Boolean).join(". ");
    img.src = url;
    // Waiting here means the last chart stays until the next one can be painted.
    await Promise.race([img.decode(), new Promise((_, failed) => { timer = setTimeout(failed, patience.decode, new Error("it took too long")); })]);
    chart.replaceChildren(img);
    notes.replaceChildren(...said.map((note) => Object.assign(document.createElement("li"), { textContent: note })));
  } finally {
    clearTimeout(timer);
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
  const signal = overtake();
  try {
    const text = await textOf(await get(`examples/${encodeURIComponent(name)}`, signal));
    signal.throwIfAborted();
    spec.value = text;
    spec.scrollTop = 0;
    // Read back, as a text area turns CR and CRLF into LF. So for a file with lone CRs, the line in an error can differ
    // from the command-line tool's, which is accepted.
    opened = { name, text: spec.value };
    redraw();
  } catch (e) {
    if (signal.aborted) return;
    list();
    trouble.textContent = `Could not open ${name}: ${e.message}`;
  }
}

spec.addEventListener("input", () => {
  overtake();
  list();
  redraw();
});

examples.addEventListener("change", () => {
  const name = examples.value;
  overtake();
  const edited = spec.value !== "" && spec.value !== opened.text;
  if (edited && !confirm(`Replace your edited spec with ${name}?`)) list();
  else open(name);
});

const start = latest.signal;
try {
  const [module, names] = await Promise.all([
    // Not compileStreaming, which needs a server that knows the type of a .wasm file.
    get("flint.wasm").then((r) => r.arrayBuffer()).then((b) => WebAssembly.compile(b)),
    get("examples.json").then((r) => r.json()),
  ]);
  renderer = new Renderer(module);
  examples.append(...names.map((name) => new Option(name)));
  // Anything typed while this loaded comes first.
  if (start.aborted || spec.value !== "") {
    list();
    redraw();
  } else {
    examples.value = "revenue.json";
    await open(examples.value);
  }
} catch (e) {
  error.textContent = `The page could not start. ${e.message}`;
}
