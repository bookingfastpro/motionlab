import { pickVideoCodec, videoChoices } from './videoEncoder.js';
import { firstFrameAt, videoFrameTiming } from './frameTiming.js';
// Export iOS : copie directe, montage simple ou composition native avec les originaux.
// WebCodecs et MediaRecorder sont réservés au navigateur.
import { isNative, deliverFile, shareFile, haptic, keepAwake, hasNativeImport, audioBufferToWav, encodeNative, saveMovie, exportWorkspace } from './native.js';
import { iosExport } from './iosExport.js';
import { projectFonts } from './fontLibrary.js';

import { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } from 'mp4-muxer';
import { state, projectDuration, mediaOf, clipType } from './state.js';
import { desktopAvailable, desktopEncode, directClip } from './desktopExport.js';
import { mixProject, SR } from './audiomix.js';
import * as player from './player.js';
import { toast } from './ui.js';
import { encoderDeadline, waitForCapacity } from './encoderWatch.js';

const $ = (id) => document.getElementById(id);
const RES = [[720, '720p'], [1080, '1080p'], [1440, '2K'], [2160, '4K']];
const FPS = [24, 25, 30, 50, 60, 120];
const CODECS = [['auto','Auto'],['avc','H.264'],['hevc','H.265'],['av1','AV1'],['vp9','VP9']];
let codecChoice = 'auto';
let nvenc = false;
let nvencProbe;
const useNVENC = () => nvenc && $('expEngineChoice').value !== 'web' && ['auto','hevc'].includes(codecChoice);
$('expEngineChoice').onchange = () => {
  if ($('expEngineChoice').value==='nvenc') codecChoice='hevc';
  renderOptions();
};
let codecTimer, codecRevision = 0;
function showCodecSupport(w,h) {
  const revision = ++codecRevision;
  clearTimeout(codecTimer);
  const hint = $('expCodecHint');
  hint.hidden = true;
  if (useNVENC()) {
    hint.hidden = false;
    hint.textContent = 'NVIDIA NVENC · H.265 (HEVC) · MP4 local';
    return;
  }
  if (codecChoice !== 'auto' && codecChoice !== 'hevc') return;
  const fps = opt.fps, bitrate = opt.rate * 1e6;
  const supports = async (rate,mode) => {
    const {cfg} = videoChoices(w,h,rate,bitrate).find(item=>item.mux==='hevc');
    try { return (await VideoEncoder.isConfigSupported({...cfg,hardwareAcceleration:mode})).supported; }
    catch { return false; }
  };
  codecTimer = setTimeout(async()=>{
    const hw = await supports(fps,'prefer-hardware');
    const available = hw || await supports(fps,'no-preference');
    const lower = !available && fps>30 && await supports(30,'prefer-hardware');
    if (revision !== codecRevision) return;
    hint.textContent = available ? 'H.265 annoncé compatible par le navigateur.'
      : 'H.265 indisponible pour ces réglages dans ce navigateur.' +
        (lower ? ' À résolution et débit identiques, essaie 30 i/s.' : '') +
        (codecChoice === 'auto' ? ' Auto comparera les autres codecs.' : '');
    hint.hidden = available && codecChoice === 'auto';
  },150);
}
const opt = { res: 1080, fps: 30, rate: 12, rateTouched: false };
let running = false;
let cancelled = false;
const canEncode = () => 'VideoEncoder' in window && 'VideoFrame' in window;

/** Débit conseillé (Mb/s) : ~12 Mb/s en 1080p30, proportionnel aux pixels, un peu moins que proportionnel aux i/s. */
function recommended(res, fps) {
  const [w, h] = player.canvasSize(state.aspect, res);
  return Math.round(Math.max(5, Math.min(100, 12 * ((w * h) / 2073600) * Math.pow(fps / 30, 0.75))));
}

// ---------- choix du codec ----------
async function pickAudioCodec() {
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const cfg = { codec, sampleRate: SR, numberOfChannels: 2, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg, mux }; } catch { /* suivant */ }
  }
  return null;
}

// ---------- fenêtre ----------
function segHtml(id, items, cur) {
  return items.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(cur) ? 'on' : ''}">${l}</button>`).join('');
}
function renderOptions() {
  const chooseCodec = (nvenc || canEncode()) && !hasNativeImport;
  $('expEngineRow').hidden = !nvenc;
  $('expCodecRow').hidden = !chooseCodec;
  if (chooseCodec) {
    $('expCodec').innerHTML = segHtml('expCodec', CODECS, codecChoice);
    for (const button of $('expCodec').querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.dataset.v === codecChoice));
      button.onclick = () => {
        codecChoice = button.dataset.v;
        if ($('expEngineChoice').value==='nvenc' && codecChoice!=='hevc') $('expEngineChoice').value='auto';
        renderOptions();
      };
    }
  }
  $('expRes').innerHTML = segHtml('expRes', RES, opt.res);
  $('expFps').innerHTML = segHtml('expFps', FPS.map((f) => [f, f]), opt.fps);
  const rec = recommended(opt.res, opt.fps);
  if (!opt.rateTouched) opt.rate = rec;
  const r = $('expRate');
  r.value = opt.rate;
  r.style.setProperty('--a', '0%');
  r.style.setProperty('--b', `${((opt.rate - 5) / 95) * 100}%`);
  $('expRateVal').value = opt.rate;
  $('expRec').textContent = `Conseillé : ${rec} Mb/s`;
  $('expRec').classList.toggle('is-rec', opt.rate === rec);
  const [w, h] = player.canvasSize(state.aspect, opt.res);
  if (chooseCodec) showCodecSupport(w,h);
  const dur = projectDuration();
  const mb = ((opt.rate + 0.2) * dur) / 8;
  $('expInfo').innerHTML = `<span><b>${w} × ${h}</b> px</span><span><b>${opt.fps}</b> i/s</span><span>≈ <b>${mb >= 1000 ? `${(mb / 1000).toFixed(1)} Go` : `${Math.max(1, Math.round(mb))} Mo`}</b></span>`;
  const note = [];
  if (chooseCodec && !useNVENC()) note.push(codecChoice === 'auto'
    ? 'Priorité matérielle. À vitesse proche, MotionLab privilégie le H.265 (HEVC).'
    : 'Le codec choisi sera testé avant l’export. Aucun changement automatique de codec.');
  if (!canEncode() && !hasNativeImport && !useNVENC()) note.push('Export en temps réel limité à 60 i/s. La fluidité dépend de cet appareil.');
  else if (opt.fps > 30) note.push(`Animations et transitions calculées à ${opt.fps} i/s. Les rushs filmés à une cadence inférieure conservent leurs images d’origine.`);
  if (opt.res >= 2160) note.push('La 4K demande plus de temps et d’espace de stockage.');
  $('expNote').textContent = note.join(' ');
  $('expNote').hidden = !note.length;
  document.querySelectorAll('#expRes [data-v]').forEach((b) => { b.onclick = () => { opt.res = +b.dataset.v; renderOptions(); }; });
  document.querySelectorAll('#expFps [data-v]').forEach((b) => { b.onclick = () => { opt.fps = +b.dataset.v; renderOptions(); }; });
}
$('expRate').oninput = (e) => { opt.rate = +e.target.value; opt.rateTouched = true; renderOptions(); };
$('expRateVal').onchange = (e) => { opt.rate = Math.max(5, Math.min(100, Math.round(+e.target.value || 5))); opt.rateTouched = true; renderOptions(); };
$('expRec').onclick = () => { opt.rateTouched = false; renderOptions(); };

export function openExport() {
  if (running) { $('exportModal').hidden = false; return; }
  player.pause();
  const preview = $('exportPreview');
  [preview.width, preview.height] = player.canvasSize(state.aspect, 320);
  $('exportFrame').style.setProperty('--ratio', preview.width / preview.height);
  player.exportPoster(preview);
  const seconds = Math.ceil(projectDuration());
  $('exportDuration').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  $('exportFormat').textContent = state.aspect;
  $('exportTitle').textContent = 'Exporter la vidéo';
  $('exportModal').dataset.phase = 'options';
  $('exportShare').hidden = true;
  $('exportCancel').disabled = false;
  $('exportCancel').textContent = 'Fermer';
  $('exportModal').hidden = false;
  $('exportProgress').hidden = true;
  $('exportOptions').hidden = false;
  $('exportStatus').textContent = hasNativeImport ? 'Encodage natif iOS · Codec automatique' : canEncode() ? '' : 'Export en temps réel limité à 1080p et 60 i/s.';
  $('exportStart').disabled = false;
  if (!isNative && !nvenc) {
    nvencProbe ??= desktopAvailable().then(available=>{
      nvenc=available;
      nvencProbe=null;
      if (!running && !$('exportModal').hidden) renderOptions();
    });
  }
  renderOptions();
}
$('exportCancel').onclick = () => {
  if (running) { cancelled = true; controller.abort(); $('exportCancel').disabled = true; $('exportStage').textContent = 'Annulation…'; return; }
  $('exportModal').hidden = true;
};
$('exportStart').onclick = startExport;

/** App iOS : après l'enregistrement, propose « Partager » (TikTok, Instagram, Messages…). */
function afterDelivery(out) {
  lastShare = out;
  $('exportShare').hidden = !(isNative && out.uri);
}
$('exportShare').onclick = () => lastShare?.uri && shareFile(lastShare.uri, 'Ma vidéo MotionLab').catch((e) => toast(`Partage impossible : ${e.message}`, 'error'));

const fileName = (ext) => `motionlab-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;
const fmtTime = seconds => {
  const s = Math.max(1, Math.round(seconds));
  return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
};

let lastShare = null; // fichier exporté à repartager (app iOS)
let controller, started, previousTime, lastPaint, usingCanvas, encoder;
// Le trait part du milieu du bord supérieur, quel que soit le format du montage.
new ResizeObserver(([{ contentRect: { width, height } }]) => {
  if (!width || !height) return;
  const w = width + 12, h = height + 12;
  const r = Math.min(20, w / 2, h / 2);
  const arc = 'A' + r + ' ' + r + ' 0 0 1 ';
  const path = `M${w / 2} 0 H${w-r} ${arc}${w} ${r} V${h-r} ${arc}${w-r} ${h}
    H${r} ${arc}0 ${h-r} V${r} ${arc}${r} 0 Z`;
  $('exportTrack').setAttribute('d', path);
  $('exportBar').setAttribute('d', path);
}).observe($('exportFrame'));

function celebrateExport() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const frame = $('exportFrame');
  const colors = ['#ffd54a', '#fff6db', '#70efc5', '#c4afff', '#ff9778'];
  for (let i = 0; i < 32; i++) {
    const spark = document.createElement('i');
    spark.className = 'export-spark';
    spark.style.background = colors[i % colors.length];
    frame.append(spark);
    const a = i * Math.PI * 2 / 32;
    const travel = 42 + (i * 37 % 80);
    const x = Math.cos(a) * travel, y = Math.sin(a) * travel;
    const burst = spark.animate([
      { transform: 'scale(0)', opacity: 0 },
      { transform: `translate(${x*.55}px,${y*.55}px) rotate(${i*43}deg)`, opacity: 1, offset: .28 },
      { transform: `translate(${x}px,${y+28}px) rotate(${i*43+160}deg) scale(.3)`, opacity: 0 },
    ], { duration: 750 + i % 4 * 100, delay: 160 + i % 3 * 40, easing: 'ease-out', fill: 'both' });
    burst.onfinish = burst.oncancel = () => spark.remove();
  }
}

function progress(p, stage, remaining = '') {
  if (cancelled) return;
  const percent = p >= 1 ? 100 : Math.min(99, Math.floor(p * 100));
  $('exportStage').textContent = stage;
  $('exportEta').textContent = remaining;
  $('exportPercent').textContent = percent + ' %';
  $('exportBar').style.strokeDashoffset = 100 - percent;
  $('exportBar').style.opacity = percent ? 1 : 0;
  $('exportMeter').setAttribute('aria-valuenow', percent);
}
function rendering(p, since, copying = false) {
  const now = performance.now();
  if (cancelled || (now - lastPaint < 100 && p < 1)) return;
  lastPaint = now;
  const elapsed = (now - since) / 1000;
  const eta = elapsed > 1 && p > 0.02 && p < 0.99 ? 'Encore ≈ ' + fmtTime(elapsed * (1 - p) / p) : '';
  progress(0.06 + p * 0.88, copying ? 'Copie sans réencodage vidéo' : 'Encodage vidéo', eta);
}
function saving() {
  controller.signal.throwIfAborted();
  $('exportCancel').disabled = true;
  progress(0.97, isNative ? 'Enregistrement dans Photos' : 'Enregistrement');
}
function beginUi() {
  running = true;
  controller = new AbortController();
  started = performance.now();
  lastPaint = 0;
  previousTime = state.time;
  usingCanvas = false;
  player.pause();
  $('exportModal').dataset.phase = 'running';
  $('exportTitle').textContent = 'Export en cours';
  $('exportFormat').textContent = RES.find(([r]) => r === opt.res)[1] + ' · ' + opt.fps + ' i/s';
  $('exportEngine').textContent = '';
  $('exportStatus').textContent = isNative ? 'Garde MotionLab ouvert pendant l’export.' : 'Garde cet onglet ouvert pendant l’export.';
  keepAwake(true);
  lastShare = null;
  $('exportShare').hidden = true;
  cancelled = false;
  progress(0, 'Préparation');
  $('exportOptions').hidden = true;
  $('exportProgress').hidden = false;
  $('exportStart').disabled = true;
  $('exportCancel').textContent = 'Annuler';
  $('exportCancel').disabled = false;
  $('exportProgress').closest('.modal-box').scrollTop = 0;
}
function endUi() {
  running = false;
  keepAwake(false);
  $('exportCancel').disabled = false;
  $('exportStart').disabled = false;
  $('exportCancel').textContent = 'Fermer';
  if (usingCanvas) {
    player.pause();
    player.endPrecise();
    player.setExporting(false);
    player.setResolution(player.PREVIEW_SHORT);
    player.seek(previousTime);
  }
}

async function startExport() {
  const duration = projectDuration();
  if (running || !duration) return;
  beginUi();
  const [width, height] = player.canvasSize(state.aspect, opt.res);
  const { fps } = opt, bitrate = opt.rate * 1e6;
  try {
    if (nvencProbe && $('expEngineChoice').value!=='web' && ['auto','hevc'].includes(codecChoice)) {
      progress(0,'Détection de NVIDIA NVENC');
      await nvencProbe;
    }
    await projectFonts(state.clips);
    controller.signal.throwIfAborted();
    let size;
    if (hasNativeImport) {
      $('exportEngine').textContent = 'iOS · AVFoundation';
      const result = await iosExport(state, {width,height,fps,bitrate,rateTouched:opt.rateTouched}, controller.signal, {
        workspace: exportWorkspace,
        status: label => progress(0.06,label),
        mix: async () => {
          const mix = await mixProject(duration, p => progress(p * 0.05, 'Mixage audio'));
          return mix && audioBufferToWav(mix);
        },
        layerProgress: p => progress(0.05 + p * 0.01,'Préparation des calques',Math.round(p*100)+' %'),
        effects: async (ranges,workspace) => {
          // Un effet non disponible dans Core Image ne doit pas imposer
          // le décodage web de toutes les autres séquences.
          const count = ranges.reduce((n,[a,b])=>n+b-a,0);
          let done = 0;
          usingCanvas = true;
          player.setExporting(true);
          player.setResolution(opt.res);
          try {
            for (const [a,b] of ranges) for (let frame=a;frame<b;frame++) {
              controller.signal.throwIfAborted();
              progress(.06,'Préparation des effets spéciaux', (++done)+' / '+count);
              await player.renderAt(frame/fps,controller.signal);
              const jpeg=player.canvasEl().toDataURL('image/jpeg',.98).split(',')[1];
              if (!jpeg) throw Error('Image de l’effet indisponible.');
              await workspace.frame(frame,jpeg);
            }
          } finally {
            player.endPrecise();
            player.setExporting(false);
            player.setResolution(player.PREVIEW_SHORT);
            player.seek(previousTime);
            usingCanvas=false;
          }
        },
        encode: (payload,wav,signal) => {
          const since = performance.now();
          $('exportEngine').textContent = payload.composition ? 'iOS · Composition Metal' : 'iOS · Montage natif';
          return encodeNative(payload,wav,signal,(p,copying,codec)=>{
            if (codec) $('exportEngine').textContent = (copying ? 'Copie directe · ' : 'iOS natif · ') + codec;
            rendering(p,since,copying);
          });
        },
      });
      controller.signal.throwIfAborted();
      size = result.size;
      saving();
      const out = await saveMovie(result.uri, fileName('mp4'));
      afterDelivery(out);
      window.studioLastExport = { size: result.size, type: 'video/mp4', codec: result.codec, w: width, h: height, fps, bitrate: opt.rate,
        engine: result.engine, elapsedMs: Math.round(performance.now() - started) };
      $('exportEngine').textContent = (result.copied ? 'Copie directe · ' : 'iOS · ') + result.codec;
    } else if (useNVENC()) size = await runDesktop(width,height,fps,bitrate,duration);
    else if (canEncode()) size = await runEncode();
    else size = await runRealtime();
    controller.signal.throwIfAborted();
    $('exportModal').dataset.phase = 'done';
    $('exportTitle').textContent = 'Vidéo exportée !';
    progress(1, lastShare?.savedToPhotos ? 'Enregistrée dans Photos' : 'Export terminé');
    $('exportStatus').textContent = 'Terminé en ' + fmtTime((performance.now() - started) / 1000)
      + (size ? ' · ' + (size < 100000 ? Math.ceil(size / 1000) + ' ko' :
        (size / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' Mo') : '');
    haptic('success');
    celebrateExport();
  } catch (err) {
    if (window.motionLabWindows && err.name==='AbortError') cancelled=true;
    $('exportModal').dataset.phase = 'options';
    $('exportProgress').hidden = true;
    $('exportOptions').hidden = false;
    $('exportTitle').textContent = cancelled ? 'Export annulé' : 'Export interrompu';
    $('exportFormat').textContent = state.aspect;
    $('exportStatus').textContent = cancelled ? '' : err.message;
    if (!cancelled) console.error(err);
  } finally {
    if (encoder && encoder.state !== 'closed') encoder.close();
    encoder = null;
    endUi();
  }
}

async function runDesktop(width,height,fps,bitrate,duration) {
  const source=directClip(state.clips,mediaOf,clipType,width,height,duration,state.background);
  const signal=controller.signal;
  $('exportEngine').textContent='NVIDIA NVENC · H.265';
  let context;
  const name=fileName('mp4');
  let handle;
  if (bitrate*duration/8>400e6 && window.showSaveFilePicker) {
    try { handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:'Vidéo MP4',accept:{'video/mp4':['.mp4']}}]}); }
    catch (err) {cancelled=err.name==='AbortError';throw err;}
  }
  return desktopEncode({width,height,fps,bitrate,duration,source,signal,progress,
    async mix(){
      progress(.01,'Préparation du son');
      const buffer=await mixProject(duration,p=>progress(.01+p*.03,'Mixage audio'));
      return buffer && audioBufferToWav(buffer);
    },
    async render(t){
      if (!context) {
        usingCanvas=true;
        player.setExporting(true,true);
        player.setResolution(opt.res);
        context=player.canvasEl().getContext('2d');
      }
      await player.renderAt(t,signal);
      return new Promise((resolve,reject)=>context.canvas.toBlob(blob=>{
        if(blob) resolve(blob);
        else reject(Error('Impossible de préparer cette image.'));
      },'image/png'));
    },
    async save(response,gpuLut){
      let url;
      const size=Number(response.headers.get('Content-Length'));
      if (handle){
        const writable=await handle.createWritable();
        await response.body.pipeTo(writable,{signal});
        saving();
      } else {
        const blob=await response.blob();
        saving();
        const out=await deliverFile(blob,name,{video:true});
        afterDelivery(out);
        url=out.url;
      }
      window.studioLastExport={size,url,type:'video/mp4',codec:'H.265 (HEVC)',engine:'NVIDIA NVENC',
        direct:!!source,gpuLut,w:width,h:height,fps,bitrate:bitrate/1e6,elapsedMs:Math.round(performance.now()-started)};
      return size;
    }
  });
}

// ---------- export image par image ----------
async function runEncode() {
  const duration = projectDuration();
  if (duration <= 0) return;
  const { res, fps } = opt;
  const bitrate = opt.rate * 1e6;
  const [W, H] = player.canvasSize(state.aspect, res);
  const status = (t) => { if (!cancelled) $('exportStage').textContent = t; };

  // gros fichier : on écrit directement sur le disque (choix de l'emplacement)
  const estMb = ((opt.rate + 0.2) * duration) / 8;
  let fileHandle = null, writable = null;
  if (estMb > 400 && window.showSaveFilePicker) {
    try {
      fileHandle = await window.showSaveFilePicker({ suggestedName: fileName('mp4'), types: [{ description: 'Vidéo MP4', accept: { 'video/mp4': ['.mp4'] } }] });
      writable = await fileHandle.createWritable();
    } catch (err) { cancelled = err.name === 'AbortError'; throw err; }
  }

  try {
    status('Test des encodeurs…');
    const video = await pickVideoCodec(W, H, fps, bitrate, controller.signal, codecChoice);
    controller.signal.throwIfAborted();
    if (!video && codecChoice !== 'auto') {
      const name = CODECS.find(([id])=>id===codecChoice)[1];
      throw new Error(`${name} indisponible dans ce navigateur pour ces réglages. Essaie Auto ou réduis la résolution ou la cadence.`);
    }
    if (!video) throw new Error('Aucun encodeur disponible pour ces réglages. Essaie une résolution ou une fréquence plus basse.');
    usingCanvas = true;
    const engine = video.cfg.hardwareAcceleration === 'prefer-hardware' ? 'Priorité GPU' : 'Navigateur';
    $('exportEngine').textContent = engine + ' · ' + video.label;
    player.setExporting(true);
    player.setResolution(res);
    status('Préparation du son…');
    const mix = await mixProject(duration, p => progress(p * 0.05, 'Mixage audio'));
    controller.signal.throwIfAborted();
    // app iOS : le son est ajouté ensuite par iOS (l'encodeur audio de la vue web y est absent ou peu fiable)
    const audio = mix ? await pickAudioCodec() : null;
    if (mix && !audio) toast("Ce navigateur ne sait pas encoder le son : la vidéo sera exportée sans son.", 'error', 6000);

    const target = writable ? new FileSystemWritableFileStreamTarget(writable) : new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: video.mux, width: W, height: H, frameRate: fps },
      audio: audio ? { codec: audio.mux, numberOfChannels: 2, sampleRate: SR } : undefined,
      fastStart: writable ? false : 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    // son : encodé d'abord, puis glissé dans le fichier au rythme des images
    const audioChunks = [];
    if (audio) {
      let aerr = null;
      const aenc = new AudioEncoder({ output: (chunk, meta) => audioChunks.push([chunk, meta]), error: (e) => { aerr = e; } });
      aenc.configure(audio.cfg);
      const L = mix.getChannelData(0), R = mix.getChannelData(1);
      const step = 4800;
      for (let i = 0; i < mix.length; i += step) {
        const n = Math.min(step, mix.length - i);
        const data = new Float32Array(n * 2);
        data.set(L.subarray(i, i + n), 0);
        data.set(R.subarray(i, i + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / SR) * 1e6), data });
        aenc.encode(ad);
        ad.close();
      }
      try { await encoderDeadline(aenc.flush(), controller.signal, 30000); }
      finally { if (aenc.state !== 'closed') aenc.close(); }
      if (aerr) throw aerr;
    }
    let ai = 0;
    const pushAudioUntil = (us) => {
      while (ai < audioChunks.length && audioChunks[ai][0].timestamp <= us) { muxer.addAudioChunk(...audioChunks[ai]); ai++; }
    };

    let verr = null;
    const venc = new VideoEncoder({
      output: (chunk, meta) => { pushAudioUntil(chunk.timestamp); muxer.addVideoChunk(chunk, meta); },
      error: (e) => { verr = e; },
    });
    encoder = venc;
    venc.configure(video.cfg);

    const total = Math.max(1, firstFrameAt(duration, fps));
    const cv = player.canvasEl();
    const gop = Math.max(1, Math.round(fps * 2));
    const tStart = performance.now();
    for (let j = 0; j < total; j++) {
      if (cancelled) break;
      if (verr) throw verr;
      await player.renderAt(j / fps, controller.signal);
      controller.signal.throwIfAborted();
      const frame = new VideoFrame(cv, videoFrameTiming(j, fps));
      venc.encode(frame, { keyFrame: j % gop === 0 });
      frame.close();
      if (venc.encodeQueueSize > 4) await waitForCapacity(venc, controller.signal);
      if (verr) throw verr;
      if (j % 3 === 0 || j === total - 1) {
        rendering((j + 1) / total, tStart);
      }
    }
    controller.signal.throwIfAborted();
    progress(0.95, 'Finalisation du fichier');
    await encoderDeadline(venc.flush(), controller.signal, 30000);
    venc.close();
    if (verr) throw verr;
    pushAudioUntil(Infinity);
    muxer.finalize();

    saving();
    let size, url;
    if (writable) {
      await writable.close();
      size = (await fileHandle.getFile()).size;
    } else {
      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      size = blob.size;
      if (isNative) status('Enregistrement dans Photos…');
      const out = await deliverFile(blob, fileName('mp4'), { video: true });
      afterDelivery(out);
      url = out.url;
    }
    window.studioLastExport = { url, size, type: 'video/mp4', engine, codec: video.label, w: W, h: H, fps, bitrate: opt.rate };
    return size;
  } catch (err) {
    if (writable) await writable.abort?.().catch(() => {});
    throw err;
  }
}

// ---------- secours : enregistrement en temps réel ----------
const TYPES = [
  ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm', 'webm'],
];
async function runRealtime() {
  const type = TYPES.find(([t]) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('Aucun encodeur compatible sur cet appareil.');
  const [mime, ext] = type;
  if (opt.fps > 60) throw new Error('Ce navigateur enregistre en temps réel. Choisis 60 i/s ou moins, ou utilise un navigateur avec WebCodecs.');
  const res = Math.min(opt.res, 1080), fps = opt.fps;
  const duration = projectDuration();
  usingCanvas = true;
  $('exportEngine').textContent = 'Temps réel · ' + ext.toUpperCase();
  $('exportFormat').textContent = res + 'p · ' + fps + ' i/s';
  player.setExporting(true);
  player.setResolution(res);
  player.seek(0);
  $('exportStatus').textContent = 'Préparation…';
  await player.waitReady();
  controller.signal.throwIfAborted();
  const stream = new MediaStream([...player.canvasEl().captureStream(fps).getVideoTracks(), ...player.audioStream().getAudioTracks()]);
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: opt.rate * 1e6, audioBitsPerSecond: 192000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((resolve, reject) => {
    recorder.onstop = resolve;
    recorder.onerror = e => reject(e.error || new Error('Enregistrement interrompu.'));
  });
  recorder.start(1000);
  player.play();
  $('exportStatus').textContent = 'Export en temps réel… garde cet onglet visible.';
  const since = performance.now();
  const timer = setInterval(() => {
    rendering(state.time / duration, since);
    if ((cancelled || !state.playing) && recorder.state === 'recording') recorder.stop();
  }, 100);
  try { await stopped; } finally {
    clearInterval(timer);
    stream.getVideoTracks().forEach((t) => t.stop());
    player.pause();
  }
  saving();
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  const out = await deliverFile(blob, fileName(ext), { video: true });
  afterDelivery(out);
  window.studioLastExport = { size: blob.size, type: blob.type, url: out.url };
  return blob.size;
}
