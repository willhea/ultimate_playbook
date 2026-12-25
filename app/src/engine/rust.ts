/**
 * The way to the engine, which is written in Rust (../../../engine) and runs as
 * WebAssembly. `npm run engine` builds it. Questions go in as JSON and answers come back
 * as JSON, straight away; `engine/src/api.rs` lists what can be asked. The rest of the app
 * uses the functions in `src/model`, not this.
 */
import wasm from './built.js';

interface Exports {
  memory: WebAssembly.Memory;
  engine_alloc(len: number): number;
  engine_answer(ptr: number, len: number): bigint;
  engine_free(ptr: number, len: number): void;
}

const bytes = Uint8Array.from(atob(wasm), (c) => c.charCodeAt(0));
const engine = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as unknown as Exports;

/** Ask the engine something. Throws, with the reason in words, if it can't answer. */
export function ask<T>(request: { op: string; [field: string]: unknown }): T {
  const question = new TextEncoder().encode(JSON.stringify(request));
  const ptr = engine.engine_alloc(question.length);
  new Uint8Array(engine.memory.buffer, ptr, question.length).set(question);
  const packed = engine.engine_answer(ptr, question.length);
  const [at, len] = [Number(packed >> 32n), Number(packed & 0xffffffffn)];
  const text = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, at, len));
  engine.engine_free(at, len);
  const answer = JSON.parse(text) as { ok: T } | { error: string };
  if ('error' in answer) throw new Error(answer.error);
  return answer.ok;
}
