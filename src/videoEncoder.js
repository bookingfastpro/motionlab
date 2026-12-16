import { encoderDeadline } from './encoderWatch.js';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
// niveaux H.264 (High) : [code, macroblocs/s, macroblocs par image, débit max Mb/s]
const AVC_LEVELS = [
  [0x28, 245760, 8192, 25], [0x29, 245760, 8192, 62.5], [0x2a, 522240, 8704, 62.5], [0x32, 589824, 22080, 168],
  [0x33, 983040, 36864, 300], [0x34, 2073600, 36864, 300], [0x3c, 4177920, 139264, 300], [0x3d, 8355840, 139264, 300], [0x3e, 16711680, 139264, 800],
];
export function videoChoices(w, h, fps, bitrate) {
  const fs = Math.ceil(w / 16) * Math.ceil(h / 16), mbps = fs * fps;
  const cands = [];
  for (const [lv, maxMbps, maxFs, maxBr] of AVC_LEVELS) {
    if (mbps <= maxMbps && fs <= maxFs && bitrate / 1e6 <= maxBr) { cands.push([`avc1.6400${lv.toString(16)}`, 'avc', 'H.264']); break; }
  }

  const pixels=w*h, perSecond=pixels*fps;
  const level = [[122880,3686400,30],[552960,33177600,93],[2228224,66846720,120],
    [2228224,133693440,123],[8912896,267386880,150],[8912896,534773760,153],
    [8912896,1069547520,156],[35651584,1069547520,180],[35651584,2139095040,183]]
    .find(([area,rate])=>pixels<=area && perSecond<=rate)?.[2] ?? 186;
  const tier = bitrate > ({120:12,123:20,150:25,153:40,156:60}[level] ?? 60)*1e6 ? 'H' : 'L';
  cands.push([`hvc1.1.6.${tier}${level}.B0`, 'hevc', 'H.265 (HEVC)'], ['av01.0.16M.08', 'av1', 'AV1'], ['vp09.00.61.08', 'vp9', 'VP9']);
  return cands.map(([codec, mux, label]) => {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality' };
    if (mux === 'avc') cfg.avc = { format: 'avc' };
    return { cfg, mux, label };
  });
}

// Un codec annoncé compatible peut échouer au premier encodage (pilote,
// mémoire, sessions occupées). Vérifier aussi la mise en conteneur MP4.
async function benchmark({cfg,mux}, canvas, signal) {
  const {width,height,framerate}=cfg;
  const target=new ArrayBufferTarget();
  const writer=new Muxer({target,video:{codec:mux,width,height,frameRate:framerate},
    fastStart:'in-memory',firstTimestampBehavior:'offset'});
  let failure, count=0;
  const encoder=new VideoEncoder({
    output(chunk,meta) {
      try { writer.addVideoChunk(chunk,meta); count++; }
      catch (err) { failure=err; }
    },
    error(err) { failure=err; }
  });
  const ctx=canvas.getContext('2d');
  let start;
  try {
    encoder.configure(cfg);
    // Exclure le chargement initial du pilote du temps comparé.
    const warmup=new VideoFrame(canvas,{timestamp:0,duration:Math.round(1e6/framerate)});
    try { encoder.encode(warmup,{keyFrame:true}); }
    finally { warmup.close(); }
    await encoderDeadline(encoder.flush(),signal,3000);
    if(failure || count!==1) return Infinity;
    start=performance.now();
    const n=width*height>4000000?4:6;
    for(let i=0;i<n;i++) {
      signal.throwIfAborted();
      ctx.fillStyle=i%2?'#e7be21':'#252839';
      ctx.fillRect(i*width/n,0,width/n,height);
      const frame=new VideoFrame(canvas,{timestamp:Math.round((i+1)*1e6/framerate),duration:Math.round(1e6/framerate)});
      try { encoder.encode(frame,{keyFrame:i===0}); }
      finally { frame.close(); }
    }
    await encoderDeadline(encoder.flush(),signal,3000);
    if(failure || count!==n+1) return Infinity;
    writer.finalize();
    return performance.now()-start;
  } finally {
    if(encoder.state!=='closed') encoder.close();
  }
}

export async function selectEncoder(choices,signal,support,measure,codec='auto') {
  // La préférence matérielle est une indication au navigateur, pas une preuve
  // que telle carte graphique ou tel pilote est utilisé.
  for(const mode of ['prefer-hardware','no-preference']) {
    const results=[];
    for(const choice of choices) {
      if(codec!=='auto' && codec!==choice.mux) continue;
      signal.throwIfAborted();
      const cfg={...choice.cfg,hardwareAcceleration:mode};
      const candidate={...choice,cfg};
      try {
        const check=await encoderDeadline(support(cfg),signal,1500);
        if(!check.supported || (mode==='prefer-hardware' && check.config?.hardwareAcceleration!==mode)) continue;
        signal.throwIfAborted();
        const ms=await measure(candidate);
        signal.throwIfAborted();
        if(Number.isFinite(ms)) results.push({candidate,ms});
      } catch {
        signal.throwIfAborted();
      }
    }
    if(results.length) {
      results.sort((a,b)=>a.ms-b.ms);
      const fastest=results[0];
      const hevc=results.find(r=>r.candidate.mux==='hevc');
      return hevc && hevc.ms<=fastest.ms*1.15 ? hevc.candidate : fastest.candidate;
    }
  }
  return null;
}

export async function pickVideoCodec(width,height,fps,bitrate,signal,codec='auto') {
  const choices=videoChoices(width,height,fps,bitrate);
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,width,height);
  gradient.addColorStop(0,'#2c5068');
  gradient.addColorStop(1,'#e98b5f');
  try {
    return await selectEncoder(choices,signal,cfg=>VideoEncoder.isConfigSupported(cfg),candidate=>{
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,width,height);
      return benchmark(candidate,canvas,signal);
    },codec);
  } finally {
    canvas.width=canvas.height=1;
  }
}
