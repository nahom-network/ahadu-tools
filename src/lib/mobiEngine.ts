import type { MobiBook, MobiWorkerResponse } from './mobiTypes';

export interface ParsedMobi extends MobiBook {
  elapsedMs: number;
}

/**
 * Run the WebAssembly MOBI core in a short-lived worker. One worker per file
 * keeps the UI responsive and guarantees the WASM memory is reclaimed as soon
 * as the book has been unpacked.
 */
export async function parseMobiFile(file: File): Promise<ParsedMobi> {
  const buffer = await file.arrayBuffer();
  const startedAt = performance.now();

  return new Promise<ParsedMobi>((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('../workers/mobi.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      reject(new Error('This browser could not start the WebAssembly worker.'));
      return;
    }

    const finish = () => worker.terminate();

    worker.onmessage = (event: MessageEvent<MobiWorkerResponse>) => {
      finish();
      if (event.data.error) {
        reject(new Error(event.data.error));
        return;
      }
      const result = event.data.result;
      if (!result) {
        reject(new Error('The conversion core returned no result.'));
        return;
      }
      if (!result.ok) {
        reject(new Error(result.error));
        return;
      }
      resolve({ ...result, elapsedMs: performance.now() - startedAt, sourceType: 'mobi' });
    };

    worker.onerror = () => {
      finish();
      reject(new Error('The WebAssembly worker stopped unexpectedly. Try again in a modern browser.'));
    };

    worker.postMessage({ id: 1, bytes: buffer }, [buffer]);
  });
}
