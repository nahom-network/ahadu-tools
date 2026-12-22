/// <reference lib="webworker" />

import wasmUrl from '../wasm/mobi_core.wasm?url';
import type { MobiResult, MobiWorkerRequest, MobiWorkerResponse } from '../lib/mobiTypes';

interface CoreExports {
  memory: WebAssembly.Memory;
  alloc: (len: number) => number;
  parse_mobi: (ptr: number, len: number) => number;
  free_result: (ptr: number, len: number) => void;
  core_version: () => number;
}

let corePromise: Promise<CoreExports> | null = null;

async function loadCore(): Promise<CoreExports> {
  if (!corePromise) {
    corePromise = (async () => {
      const response = await fetch(wasmUrl);
      if (!response.ok) throw new Error(`WebAssembly core failed to load (${response.status}).`);
      const bytes = await response.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      const exports = instance.exports as unknown as CoreExports;
      if (
        typeof exports.alloc !== 'function' ||
        typeof exports.parse_mobi !== 'function' ||
        typeof exports.free_result !== 'function'
      ) {
        throw new Error('The WebAssembly core has an unexpected shape.');
      }
      return exports;
    })();
  }
  return corePromise;
}

function parseWithCore(core: CoreExports, buffer: ArrayBuffer): MobiResult {
  const input = new Uint8Array(buffer);
  if (input.length === 0) return { ok: false, error: 'That file is empty.' };
  if (input.length > 100 * 1024 * 1024) {
    return { ok: false, error: 'That book is larger than 100 MB, which is beyond what this browser tab can handle comfortably.' };
  }

  const ptr = core.alloc(input.length);
  if (!ptr) return { ok: false, error: 'The browser ran out of memory while loading the conversion core.' };
  new Uint8Array(core.memory.buffer, ptr, input.length).set(input);

  let outPtr = 0;
  try {
    outPtr = core.parse_mobi(ptr, input.length);
    if (!outPtr) return { ok: false, error: 'The conversion core did not return a result.' };
    const view = new DataView(core.memory.buffer);
    const jsonLength = view.getUint32(outPtr, true);
    if (jsonLength === 0 || jsonLength > 512 * 1024 * 1024) {
      return { ok: false, error: 'The conversion core returned an unreadable result.' };
    }
    const jsonBytes = new Uint8Array(core.memory.buffer, outPtr + 4, jsonLength).slice();
    const json = new TextDecoder('utf-8').decode(jsonBytes);
    return JSON.parse(json) as MobiResult;
  } catch {
    return { ok: false, error: 'The WebAssembly core hit a snag while unpacking this book. It may be damaged or use a rare variant.' };
  } finally {
    if (outPtr) {
      const jsonLength = new DataView(core.memory.buffer).getUint32(outPtr, true);
      core.free_result(outPtr, 4 + jsonLength);
    }
  }
}

self.onmessage = async (event: MessageEvent<MobiWorkerRequest>) => {
  const { id, bytes } = event.data;
  let response: MobiWorkerResponse;
  try {
    const core = await loadCore();
    const result = parseWithCore(core, bytes);
    response = { id, result };
  } catch (error) {
    response = { id, error: error instanceof Error ? error.message : 'The WebAssembly core could not be loaded.' };
  }
  self.postMessage(response);
};
