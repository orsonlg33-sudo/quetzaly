/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web';
import { PaddleOcrService } from 'ppu-paddle-ocr/web';
import wasmUrl from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';

export type WorkerRequest = { id: number; kind: 'load' } | { id: number; kind: 'read'; image: ArrayBuffer };
export type WorkerReply = { id: number; ok: true; ms: number; text: string } | { id: number; ok: false; error: string };

// Everything comes from this site; the library would otherwise fetch its engine from a CDN
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.origin).href };
ort.env.wasm.numThreads = 1;

let service: PaddleOcrService | null = null;

async function file(name: string): Promise<ArrayBuffer> {
  const res = await fetch(`/scan-test/models/${name}`);
  if (!res.ok) throw new Error(`Could not download ${name} (${res.status})`);
  return res.arrayBuffer();
}

async function load() {
  if (service) return;
  const [detection, recognition, charactersDictionary] = await Promise.all([
    file('det.onnx'),
    file('rec-latin.onnx'),
    file('latin-dict.txt'),
  ]);
  const next = new PaddleOcrService({
    model: { detection, recognition, charactersDictionary },
    session: { executionProviders: ['wasm'] },
  });
  await next.initialize();
  service = next;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  const start = performance.now();
  try {
    await load();
    // noCache: the ten-scan test repeats one image, and a remembered answer would be a false pass
    const text = request.kind === 'read' ? (await service!.recognize(request.image, { noCache: true })).text : '';
    self.postMessage({ id: request.id, ok: true, ms: Math.round(performance.now() - start), text } satisfies WorkerReply);
  } catch (err) {
    self.postMessage({ id: request.id, ok: false, error: String(err) } satisfies WorkerReply);
  }
};
