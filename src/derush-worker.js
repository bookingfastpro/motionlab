import { analyzeVoice } from './derushEngine.js';

self.onmessage = async ({data:{mono,model}}) => {
  try {
    const scores = await analyzeVoice(mono, model, pct => self.postMessage({pct}));
    self.postMessage({scores,mono}, [scores.buffer,mono.buffer]);
  } catch (e) { self.postMessage({error:String(e),mono},[mono.buffer]); }
};
self.postMessage({ready:true});
