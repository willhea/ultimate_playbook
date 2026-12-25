/** Loads the Rust engine (`npm run engine`) for the tests that compare it with this one. */
import { readFileSync } from 'node:fs';
import type { Play } from '../src/model/types';
import type { DefenseTiming } from '../src/model/defense';

interface Exports {
  memory: WebAssembly.Memory;
  engine_alloc(len: number): number;
  engine_answer(ptr: number, len: number): bigint;
  engine_free(ptr: number, len: number): void;
}

const WASM = new URL('../../engine/target/wasm32-unknown-unknown/release/ultimate_engine.wasm', import.meta.url);
const engine = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(WASM))).exports as unknown as Exports;

/** Ask the engine something (see `engine/src/api.rs` for what). Throws if it can't answer. */
export function ask<T>(request: { op: string; [field: string]: unknown }): T {
  const bytes = new TextEncoder().encode(JSON.stringify(request));
  const ptr = engine.engine_alloc(bytes.length);
  new Uint8Array(engine.memory.buffer, ptr, bytes.length).set(bytes);
  const packed = engine.engine_answer(ptr, bytes.length);
  const [at, len] = [Number(packed >> 32n), Number(packed & 0xffffffffn)];
  const text = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, at, len));
  engine.engine_free(at, len);
  const answer = JSON.parse(text) as { ok: T } | { error: string };
  if ('error' in answer) throw new Error(answer.error);
  return answer.ok;
}

/** Load a play, ask about it, and forget it again. */
export function withPlay<T>(play: Play, use: (handle: number) => T, timing?: DefenseTiming): T {
  const handle = ask<number>({ op: 'load', play, timing });
  try {
    return use(handle);
  } finally {
    ask({ op: 'unload', handle });
  }
}
