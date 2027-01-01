// Draws Flint specs with `flint.wasm`. It needs nothing but WebAssembly, so it is the same file in a browser and in Node.

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

/** In bytes, as in `web.blood`. Checked here too, so that nothing larger is encoded or copied. */
const MAX_INPUT = 2_000_000;

/** The memory of a module can grow but not shrink, so one that took more than this is replaced. */
const KEEP = 32 * 2 ** 20;

/** The spec as UTF-8, or undefined if it is too long. */
function encode(spec) {
  // UTF-8 never has fewer bytes than a string has units, nor more than three for each.
  if (spec.length > MAX_INPUT) return undefined;
  if (typeof spec !== "string") return spec;
  const buffer = new Uint8Array(Math.min(spec.length * 3, MAX_INPUT));
  const { read, written } = encoder.encodeInto(spec, buffer);
  return read === spec.length ? buffer.subarray(0, written) : undefined;
}

/** @typedef {{ svg: string, notes: string[] } | { error: string }} Drawn */

export class Renderer {
  #module;
  #wasm;

  /** @param {WebAssembly.Module} module `flint.wasm`, compiled */
  constructor(module) {
    this.#module = module;
  }

  /**
   * Draws a spec. A bad one gives `{ error }`. It throws only if the renderer itself fails, and can be used again after.
   * @param {string | Uint8Array} spec at most 2,000,000 bytes of UTF-8
   * @returns {Drawn}
   */
  draw(spec) {
    const sent = encode(spec);
    if (!sent) return { error: `The spec is too long. The limit here is ${MAX_INPUT} bytes.` };
    let reply;
    try {
      this.#wasm ??= this.#start();
      const handle = this.#with(sent.length, (at) => {
        new Uint8Array(this.#wasm.memory.buffer, at, sent.length).set(sent);
        return this.#wasm.flint_draw(at, sent.length);
      });
      const length = this.#wasm.flint_length(handle) >>> 0;
      if (length === 0) throw new Error("The renderer gave no reply");
      reply = this.#with(length, (at) => {
        if (!this.#wasm.flint_read(handle, at, length)) throw new Error("The renderer lost its reply");
        return JSON.parse(decoder.decode(new Uint8Array(this.#wasm.memory.buffer, at, length)));
      });
      this.#wasm.flint_free(handle);
    } catch (e) {
      // What is left in memory after a failure in the middle is not to be trusted.
      this.#wasm = undefined;
      throw e;
    }
    if (this.memory > KEEP) this.#wasm = undefined;
    return reply.Chart ?? { error: reply.Error.message };
  }

  /** Bytes of memory it holds now. */
  get memory() {
    return this.#wasm?.memory.buffer.byteLength ?? 0;
  }

  #start() {
    const wasm = new WebAssembly.Instance(this.#module, {}).exports;
    wasm.__wasm_call_ctors?.();
    return wasm;
  }

  /** Lends `f` a place for this many bytes. */
  #with(length, f) {
    const size = Math.max(length, 1);
    const at = this.#wasm.blood_alloc(size, 16) >>> 0;
    if (at === 0) throw new Error("The renderer is out of memory");
    const out = f(at);
    this.#wasm.blood_free(at, size);
    return out;
  }
}
