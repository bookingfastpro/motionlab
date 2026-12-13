// Silero VAD v5.1.2 (MIT) — github.com/snakers4/silero-vad
// Une fenêtre de contexte de 64 échantillons et l'état récurrent suivent chaque bloc.
export async function detectVoice(ort, model, mono, progress, active) {
  const session = await ort.InferenceSession.create(model, { executionProviders:['wasm'] });
  try {
    const scores = new Float32Array(Math.ceil(mono.length / 512));
    const data = new Float32Array(576);
    const input = new ort.Tensor('float32', data, [1,576]);
    const sr = new ort.Tensor('int64', BigInt64Array.of(16000n), []);
    let state = new ort.Tensor('float32', new Float32Array(256), [2,1,128]);
    let last = 0, lastYield = performance.now();
    for (let i=0; i<scores.length; i++) {
      if (active && performance.now()-lastYield > 10) {
        await new Promise(resolve => setTimeout(resolve,0));
        if (!active()) throw new Error('Dérush annulé');
        lastYield = performance.now();
      }
      data.copyWithin(0,512,576);
      if (i === scores.length-1) data.fill(0,64);
      data.set(mono.subarray(i*512,(i+1)*512),64);
      const {output, stateN} = await session.run({input,sr,state});
      scores[i] = output.data[0];
      state = stateN;
      const pct = Math.floor((i+1)*100/scores.length);
      if (pct > last) progress(last = pct);
    }
    return scores;
  } finally { await session.release(); }
}
