import { autoLook } from './autoLook.js';
// Qualité vidéo : ajustement automatique, stabilisation, ralenti fluide (fondu d'images ou flux optique).
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { state, emit, checkpoint, mediaOf, importFiles, clipEnd, newId, createTrack } from './state.js';
import { decodeMono } from './audio.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const once = (el,ev)=>new Promise((resolve,reject)=>{
  const finish=err=>{
    el.removeEventListener(ev,ready);
    el.removeEventListener('error',fail);
    clearTimeout(timer);
    if(err)reject(err);else resolve();
  };
  const ready=()=>finish(),fail=()=>finish(Error('Vidéo illisible'));
  const timer=setTimeout(fail,30000);
  el.addEventListener(ev,ready);
  el.addEventListener('error',fail);
});

async function openVideo(media) {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true; // iOS : jamais en plein écran
  v.preload = 'auto';
  v.src = media.previewUrl || media.url;
  await once(v, 'loadeddata');
  return v;
}
async function seek(v, t) {
  if (Math.abs(v.currentTime - t) < 1e-4) return;
  v.currentTime = t;
  await once(v, 'seeked');
}
const closeVideo = (v) => { v.removeAttribute('src'); v.load(); };

// ---------- ajustement automatique ----------
/** Analyse quelques images et règle exposition, contraste, balance des blancs et saturation. */
export async function autoAdjust(c) {
  const m = mediaOf(c);
  const W = 160;
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d', { willReadFrequently: true });
  const frames = [];
  if (m.type === 'image') {
    const img = new Image();
    img.src = m.url;
    await img.decode();
    cv.width = W; cv.height = Math.max(1, Math.round((W * img.naturalHeight) / img.naturalWidth));
    g.drawImage(img, 0, 0, cv.width, cv.height);
    frames.push(g.getImageData(0, 0, cv.width, cv.height).data);
  } else {
    const v = await openVideo(m);
    cv.width = W; cv.height = Math.max(1, Math.round((W * v.videoHeight) / v.videoWidth));
    for (const f of [0.2, 0.5, 0.8]) {
      await seek(v, c.in + (c.out - c.in) * f);
      g.drawImage(v, 0, 0, cv.width, cv.height);
      frames.push(g.getImageData(0, 0, cv.width, cv.height).data);
    }
    closeVideo(v);
  }
  const { auto, mean } = autoLook(frames);
  checkpoint();
  // réglage séparé : il ne touche pas à l'onglet Couleur et se désactive d'un clic
  c.quality = { ...(c.quality || {}), auto };
  delete c.quality.wb;
  emit();
  return { ...auto, mean: Math.round(mean) };
}

// ---------- stabilisation ----------

import { analysisSize, cameraTracker, grayOf, stabilizeTrajectory } from './stabilization.js';
import {sceneSize} from './sceneTracker.js';
import { subjectTracker } from './subjectTracker.js';
export { STAB_LEVELS, estimateMotion, grayOf, stabAt } from './stabilization.js';

const analyses=new WeakMap();
export function hasAnalysis(c) {
  const cached=analyses.get(c);
  return !!cached && cached.start===c.in && cached.end===c.out && cached.media===mediaOf(c);
}
function decodeFrames(blob,start,end,onProgress,signal,box) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./stabilize-worker.js',import.meta.url),{type:'module'});
    let timer;
    function finish(err,data){
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      worker.terminate();
      if(err)reject(err);else resolve(data);
    }
    const cancel=()=>finish(signal.reason);
    const watch=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(Error('Analyse sans réponse')),90000);};
    signal?.addEventListener('abort',cancel,{once:true});
    worker.onmessage=({data})=>{
      if(data.progress!=null){watch();onProgress?.(data.progress);}
      else finish(data.error?Error(data.error):null,data);
    };
    worker.onerror=()=>finish(Error('Analyse indisponible'));
    watch();
    worker.postMessage({blob,start,end,box});
  });
}

export async function trackSelection(media,start,end,box,onProgress,signal){
  if(typeof VideoDecoder!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&media.url?.startsWith('blob:')){
    try{
      const blob=await (await fetch(media.url,{signal})).blob();
      signal.throwIfAborted();
      return (await decodeFrames(blob,start,end,onProgress,signal,box)).path;
    }catch{signal.throwIfAborted();}
  }
  return (await seekAnalysis(media,start,end,onProgress,signal,box)).path;
}

async function seekAnalysis(media,start,end,onProgress,signal,box){
  const v=await openVideo(media);
  try{
    const scene=Array.isArray(box?.[0]);
    const [w,h]=(scene?sceneSize:analysisSize)(v.videoWidth,v.videoHeight);
    const cv=document.createElement('canvas');
    cv.width=w;cv.height=h;
    const g=cv.getContext('2d',{willReadFrequently:true});
    g.imageSmoothingQuality='high';
    const tracker=box?subjectTracker(w,h,box):cameraTracker(w,h);
    const fps=clamp(media.fps||60,1,box&&!scene?30:120);
    const n=Math.ceil((end-start)*fps);
    for(let i=0;i<n;i++){
      signal?.throwIfAborted();
      const t=start+i/fps;
      await seek(v,t);
      // Une recherche peut retourner la même trame deux fois, en particulier
      // à 59,94 i/s. Associer les pixels à leur vrai temps de présentation.
      let frame,stamp=t;
      if(scene&&typeof VideoFrame!=='undefined'){
        try{frame=new VideoFrame(v);}catch{/* vidéo HTML uniquement */}
      }
      try{
        if(frame&&Math.abs(frame.timestamp/1e6-t)<.15)stamp=Math.max(start,frame.timestamp/1e6);
        g.drawImage(frame||v,0,0,w,h);
      }finally{frame?.close();}
      tracker.push(stamp,grayOf(g,w,h));
      if(tracker.lost)break;
      onProgress?.((i+1)/n);
    }
    return {path:tracker.path,w,h,exact:false};
  }finally{closeVideo(v);}
}
export async function selectionFrame(media,t,canvas){
  const video=await openVideo(media);
  try{
    await seek(video,t);
    const k=Math.min(1,1080/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.round(video.videoWidth*k);canvas.height=Math.round(video.videoHeight*k);
    canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
  }finally{closeVideo(video);}
}

export async function stabilize(c,level='normale',onProgress,signal){
  const media=mediaOf(c),start=c.in,end=c.out;
  if(!hasAnalysis(c)){
    let analysis;
    if(typeof VideoDecoder!=='undefined' && typeof OffscreenCanvas!=='undefined' && media.url?.startsWith('blob:')){
      try{
        const blob=await (await fetch(media.url,{signal})).blob();
        signal?.throwIfAborted();
        analysis=await decodeFrames(blob,start,end,onProgress,signal);
      }catch{signal?.throwIfAborted();}
    }
    analysis??=await seekAnalysis(media,start,end,onProgress,signal);
    signal?.throwIfAborted();
    if(!state.clips.includes(c)||c.in!==start||c.out!==end||mediaOf(c)!==media)
      throw Error('Le clip a changé pendant l’analyse.');
    analyses.set(c,{...analysis,start,end,media});
  }
  const {path,w,h,exact}=analyses.get(c);
  const stab=stabilizeTrajectory(path,w,h,level);
  checkpoint();
  c.stab={...stab,exact};
  emit();
  return c.stab;
}

// ---------- ralenti fluide ----------
const FW = 240; // largeur de calcul du flux optique
const BS = 8; // taille des blocs

/** Flux optique par blocs entre deux images en niveaux de gris (déplacement de A vers B, en px de calcul). */
function opticalFlow(a, b, W, H) {
  const R = 10;
  const bw = Math.ceil(W / BS), bh = Math.ceil(H / BS);
  const fx = new Float32Array(bw * bh), fy = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const x0 = bx * BS, y0 = by * BS;
      const sad = (dx, dy) => {
        let s = 0;
        for (let j = 0; j < BS; j += 2) {
          const y = Math.min(H - 1, y0 + j), yb = Math.min(H - 1, Math.max(0, y + dy));
          for (let i = 0; i < BS; i += 2) {
            const x = Math.min(W - 1, x0 + i), xb = Math.min(W - 1, Math.max(0, x + dx));
            s += Math.abs(a[y * W + x] - b[yb * W + xb]);
          }
        }
        return s;
      };
      let best = sad(0, 0) - 8, mx = 0, my = 0; // préférence légère pour « rien ne bouge »
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          if (!dx && !dy) continue;
          const s = sad(dx, dy) + (Math.abs(dx) + Math.abs(dy)) * 0.6;
          if (s < best) { best = s; mx = dx; my = dy; }
        }
      }
      fx[by * bw + bx] = mx; fy[by * bw + bx] = my;
    }
  }
  // lissage : chaque bloc prend la médiane de ses voisins (enlève les vecteurs aberrants)
  const sx = new Float32Array(fx), sy = new Float32Array(fy);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const vx = [], vy = [];
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const xx = x + i, yy = y + j;
        if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
        vx.push(fx[yy * bw + xx]); vy.push(fy[yy * bw + xx]);
      }
      vx.sort((p, q) => p - q); vy.sort((p, q) => p - q);
      sx[y * bw + x] = vx[vx.length >> 1]; sy[y * bw + x] = vy[vy.length >> 1];
    }
  }
  return { fx: sx, fy: sy, bw, bh };
}

/** Image intermédiaire entre A et B (ImageData de même taille) au temps α (0 = A, 1 = B). */
function interpolate(A, B, out, alpha, flow, scale) {
  const { width: W, height: H } = out;
  const a = A.data, b = B.data, o = out.data;
  if (!flow) {
    for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * alpha;
    return;
  }
  const { fx, fy, bw, bh } = flow;
  const k = scale; // px de sortie par px de calcul
  for (let y = 0; y < H; y++) {
    const gyf = (y / k) / BS - 0.5;
    const gy0 = Math.max(0, Math.min(bh - 1, Math.floor(gyf))), gy1 = Math.min(bh - 1, gy0 + 1), ty = clamp(gyf - gy0, 0, 1);
    for (let x = 0; x < W; x++) {
      const gxf = (x / k) / BS - 0.5;
      const gx0 = Math.max(0, Math.min(bw - 1, Math.floor(gxf))), gx1 = Math.min(bw - 1, gx0 + 1), tx = clamp(gxf - gx0, 0, 1);
      const i00 = gy0 * bw + gx0, i01 = gy0 * bw + gx1, i10 = gy1 * bw + gx0, i11 = gy1 * bw + gx1;
      const vx = ((fx[i00] * (1 - tx) + fx[i01] * tx) * (1 - ty) + (fx[i10] * (1 - tx) + fx[i11] * tx) * ty) * k;
      const vy = ((fy[i00] * (1 - tx) + fy[i01] * tx) * (1 - ty) + (fy[i10] * (1 - tx) + fy[i11] * tx) * ty) * k;
      const ax = clamp(Math.round(x - alpha * vx), 0, W - 1), ay = clamp(Math.round(y - alpha * vy), 0, H - 1);
      const bx = clamp(Math.round(x + (1 - alpha) * vx), 0, W - 1), by = clamp(Math.round(y + (1 - alpha) * vy), 0, H - 1);
      const ia = (ay * W + ax) * 4, ib = (by * W + bx) * 4, io = (y * W + x) * 4;
      o[io] = a[ia] + (b[ib] - a[ia]) * alpha;
      o[io + 1] = a[ia + 1] + (b[ib + 1] - a[ia + 1]) * alpha;
      o[io + 2] = a[ia + 2] + (b[ib + 2] - a[ia + 2]) * alpha;
      o[io + 3] = 255;
    }
  }
}

async function pickEncoder(w, h) {
  const fps = 30;
  for (const [codec, muxCodec] of [['avc1.640028', 'avc'], ['avc1.4d401f', 'avc'], ['vp09.00.31.08', 'vp9']]) {
    const cfg = { codec, width: w, height: h, bitrate: Math.round(w * h * fps * 0.15), framerate: fps };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, muxCodec }; } catch { /* suivant */ }
  }
  throw new Error('Ce navigateur ne sait pas encoder de vidéo (utilise Chrome ou Edge)');
}

export const SMOOTH_MODES = { flow: 'Flux optique (le plus fluide)', blend: 'Fondu d\'images (plus rapide)' };

/**
 * Crée une version ralentie et fluide du clip : de nouvelles images sont calculées entre les images d'origine.
 * Le clip utilise ensuite cette nouvelle vidéo ; le son d'origine, ralenti, est gardé sur une piste audio.
 */
export async function smoothSlowmo(c, factor, mode, onProgress) {
  if (!('VideoEncoder' in window)) throw new Error('Ce navigateur ne sait pas encoder de vidéo (utilise Chrome ou Edge)');
  const m = mediaOf(c);
  const v = await openVideo(m);
  const SRC_FPS = 30, OUT_FPS = 30;
  const k0 = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
  const W = Math.round((v.videoWidth * k0) / 2) * 2, H = Math.round((v.videoHeight * k0) / 2) * 2;
  const fh = Math.max(8, Math.round((FW * H) / W));
  const { cfg, muxCodec } = await pickEncoder(W, H);
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({ target, video: { codec: muxCodec, width: W, height: H }, fastStart: 'in-memory' });
  let encErr = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
  enc.configure(cfg);

  const big = document.createElement('canvas'); big.width = W; big.height = H;
  const bg = big.getContext('2d', { willReadFrequently: true });
  const small = document.createElement('canvas'); small.width = FW; small.height = fh;
  const sg = small.getContext('2d', { willReadFrequently: true });
  const grab = async (idx) => {
    await seek(v, Math.min(c.out - 0.001, (idx + 0.5) / SRC_FPS));
    bg.drawImage(v, 0, 0, W, H);
    sg.drawImage(v, 0, 0, FW, fh);
    return { idx, img: bg.getImageData(0, 0, W, H), gray: grayOf(sg, FW, fh) };
  };

  const srcDur = c.out - c.in;
  const total = Math.max(2, Math.round((srcDur / factor) * OUT_FPS));
  const out = new ImageData(W, H);
  let A = null, B = null, flow = null;
  for (let j = 0; j < total; j++) {
    if (encErr) throw encErr;
    const tSrc = c.in + (j / OUT_FPS) * factor;
    const f = tSrc * SRC_FPS - 0.5;
    const ia = Math.max(0, Math.floor(f)), alpha = clamp(f - ia, 0, 1);
    if (!A || A.idx !== ia) {
      A = B && B.idx === ia ? B : await grab(ia);
      B = null; flow = null;
    }
    if (alpha > 0.02 && !B) {
      B = await grab(ia + 1);
      if (mode === 'flow') flow = opticalFlow(A.gray, B.gray, FW, fh);
    }
    if (alpha <= 0.02 || !B) out.data.set(A.img.data);
    else interpolate(A.img, B.img, out, alpha, mode === 'flow' ? flow : null, W / FW);
    bg.putImageData(out, 0, 0);
    const frame = new VideoFrame(big, { timestamp: Math.round((j * 1e6) / OUT_FPS), duration: Math.round(1e6 / OUT_FPS) });
    enc.encode(frame, { keyFrame: j % 60 === 0 });
    frame.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 5));
    onProgress?.(j / total);
  }
  await enc.flush();
  muxer.finalize();
  closeVideo(v);
  if (encErr) throw encErr;

  const name = `${m.name.replace(/\.\w+$/, '')} (ralenti ${factor}×).mp4`;
  const [id] = await importFiles([new File([target.buffer], name, { type: 'video/mp4' })]);
  if (!id) throw new Error('La vidéo créée est illisible');
  const nm = state.media.find((x) => x.id === id);

  const oldEnd = clipEnd(c);
  // le son d'origine, ralenti au même rythme, reste sur une piste audio
  const hasSound = c.volume > 0 && !!(await decodeMono(m, 8000));
  checkpoint();
  if (hasSound) {
    const newLen = srcDur / factor;
    let track = state.tracks.find((t) => t.kind === 'audio' &&
      !state.clips.some((o) => o.track === t.id && o.start < c.start + newLen && clipEnd(o) > c.start));
    if (!track) track = createTrack('audio');
    state.clips.push({ ...JSON.parse(JSON.stringify(c)), id: newId('c'), track: track.id, audioOnly: true, speed: factor, stab: null });
  }
  c.mediaId = id;
  c.in = 0;
  c.out = nm.duration;
  c.speed = 1;
  c.stab = null;
  c.smooth = { factor, mode };
  // les clips suivants de la piste se décalent
  const delta = clipEnd(c) - oldEnd;
  for (const o of state.clips) if (o !== c && o.track === c.track && o.start >= oldEnd - 1e-3) o.start += delta;
  emit();
  return { frames: total, duration: nm.duration, size: target.buffer.byteLength };
}
