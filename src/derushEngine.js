import * as ort from 'onnxruntime-web/wasm';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { detectVoice } from './voiceDetector.js';

export async function analyzeVoice(mono, model, progress, active) {
  ort.env.wasm.numThreads = 1;
  // Le schéma capacitor:// ne garantit pas le type MIME du streaming WebAssembly.
  const read = async url => new Uint8Array(await (await fetch(url)).arrayBuffer());
  const [binary,weights] = await Promise.all([read(wasm),read(model)]);
  ort.env.wasm.wasmBinary = binary;
  return detectVoice(ort, weights, mono, progress, active);
}
