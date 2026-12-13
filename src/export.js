// Export iOS : copie directe, montage simple ou composition native avec les originaux.
// Rendu complet WebCodecs pour les effets restants, puis MediaRecorder en dernier recours.
import { isNative, deliverFile, shareFile, haptic, keepAwake, hasNativeImport, audioBufferToWav, deliverVideoWithAudio, encodeNative, saveMovie } from './native.js';
import { exportPlan } from './exportPlan.js';
import { projectFonts } from './fontLibrary.js';
import { compositionPlan, compositionPayload, copyCandidate } from './movieComposition.js';
import { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } from 'mp4-muxer';
import { state, projectDuration } from './state.js';
import { mixProject, SR } from './audiomix.js';
import * as player from './player.js';
import { toast } from './ui.js';
import { encoderDeadline, waitForCapacity } from './encoderWatch.js';

const $ = (id) => document.getElementById(id);
const RES = [[720, '720p'], [1080, '1080p'], [1440, '2K'], [2160, '4K']];
const FPS = [24, 25, 30, 50, 60, 120];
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
// niveaux H.264 (High) : [code, macroblocs/s, macroblocs par image, débit max Mb/s]
const AVC_LEVELS = [
  [0x28, 245760, 8192, 25], [0x29, 245760, 8192, 62.5], [0x2a, 522240, 8704, 62.5], [0x32, 589824, 22080, 168],
  [0x33, 983040, 36864, 300], [0x34, 2073600, 36864, 300], [0x3c, 4177920, 139264, 300], [0x3d, 8355840, 139264, 300], [0x3e, 16711680, 139264, 800],
];
async function pickVideoCodec(w, h, fps, bitrate) {
  const fs = Math.ceil(w / 16) * Math.ceil(h / 16), mbps = fs * fps;
  const cands = [];
  for (const [lv, maxMbps, maxFs, maxBr] of AVC_LEVELS) {
    if (mbps <= maxMbps && fs <= maxFs && bitrate / 1e6 <= maxBr) { cands.push([`avc1.6400${lv.toString(16)}`, 'avc', 'H.264']); break; }
  }
  const hevc = ['hvc1.1.6.L186.B0', 'hevc', 'HEVC'];
  if (hasNativeImport && (Math.max(w,h) >= 3840 || fps > 60)) cands.unshift(hevc);
  else cands.push(hevc);
  if (!hasNativeImport) cands.push(['vp09.00.61.08', 'vp9', 'VP9'], ['av01.0.16M.08', 'av1', 'AV1']);
  const configs = cands.map(([codec, mux, label]) => {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality' };
    if (mux === 'avc') cfg.avc = { format: 'avc' };
    return { cfg, mux, label };
  });
  // Sur iPhone, essayer les deux codecs accélérés avant les réglages par défaut.
  for (const hardware of hasNativeImport ? [true, false] : [false]) {
    for (const { cfg, mux, label } of configs) {
      const choice = hardware ? { ...cfg, hardwareAcceleration: 'prefer-hardware' } : cfg;
      try {
        if ((await VideoEncoder.isConfigSupported(choice)).supported) return { cfg: choice, mux, label };
      } catch { /* suivant */ }
    }
  }
  return null;
}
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
  const dur = projectDuration();
  const mb = ((opt.rate + 0.2) * dur) / 8;
  $('expInfo').innerHTML = `<span><b>${w} × ${h}</b> px</span><span><b>${opt.fps}</b> i/s</span><span>≈ <b>${mb >= 1000 ? `${(mb / 1000).toFixed(1)} Go` : `${Math.max(1, Math.round(mb))} Mo`}</b></span>`;
  const note = [];
  if (opt.fps > 60) note.push('À 120 i/s, le mouvement n\'est plus fluide que si tes vidéos ont été filmées en 120 i/s (sinon les images sont répétées).');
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
  $('exportStatus').textContent = canEncode() || (hasNativeImport && (exportPlan(state) ||
    compositionPlan(state, ...player.canvasSize(state.aspect, opt.res), opt.fps))) ? '' : 'Export en temps réel limité à 1080p et 60 i/s.';
  $('exportStart').disabled = false;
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
    player.setResolution(720);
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
    await projectFonts(state.clips);
    controller.signal.throwIfAborted();
    const plan = hasNativeImport && (exportPlan(state) || compositionPlan(state, width, height, fps));
    let result, mix, size;
    if (plan) {
      $('exportEngine').textContent = plan.layers ? 'iOS · Composition native' : 'iOS · Montage simple';
      if (plan.mix) {
        mix = await mixProject(duration, p => progress(p * 0.05, 'Mixage audio'));
        if (!mix) throw new Error('Impossible de préparer la piste audio.');
      }
      controller.signal.throwIfAborted();
      try {
        const prep = p => progress(0.05 + p * 0.01, 'Préparation des calques', Math.round(p * 100) + ' %');
        if (plan.layers) prep(0);
        const payload = plan.layers ? await compositionPayload(plan, controller.signal, prep) : plan;
        controller.signal.throwIfAborted();
        progress(0.06, 'Démarrage de l’encodage iOS');
        const since = performance.now();
        let lastCodec;
        result = await encodeNative({ ...payload, width, height, fps, bitrate, allowCopy: copyCandidate(payload, opt.rateTouched) },
          mix && audioBufferToWav(mix), controller.signal, (p, copying, codec) => {
            if (codec && lastCodec !== codec) {
              if (lastCodec) $('exportStatus').textContent = 'Nouvel essai avec le codec ' + codec + '.';
              lastCodec = codec;
            }
            if (codec) $('exportEngine').textContent = (copying ? 'Copie directe · ' : 'iOS natif · ') + codec;
            rendering(p, since, copying);
          });
      } catch (error) {
        controller.signal.throwIfAborted();
        console.warn('Rendu natif indisponible', error);
        $('exportStatus').textContent = 'Rendu web de secours · ' + error.message;
        progress(0, 'Préparation du rendu');
      }
    }
    if (result) {
      size = result.size;
      saving();
      const out = await saveMovie(result.uri, fileName('mp4'));
      afterDelivery(out);
      window.studioLastExport = { size: result.size, type: 'video/mp4', codec: result.codec, w: width, h: height, fps, bitrate: opt.rate,
        engine: result.copied ? 'ios-copy' : plan.layers ? 'ios-composition' : 'ios', elapsedMs: Math.round(performance.now() - started) };
      $('exportEngine').textContent = (result.copied ? 'Copie directe · ' : 'iOS · ') + result.codec;
    } else if (canEncode()) size = await runEncode(mix);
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

// ---------- export image par image ----------
async function runEncode(preparedMix) {
  const duration = projectDuration();
  if (duration <= 0) return;
  const { res, fps } = opt;
  const bitrate = opt.rate * 1e6;
  const [W, H] = player.canvasSize(state.aspect, res);
  const status = (t) => { if (!cancelled) $('exportStage').textContent = t; };

  const video = await pickVideoCodec(W, H, fps, bitrate);
  if (!video) {
    throw new Error('Réglages indisponibles sur cet appareil. Essaie une résolution ou une fréquence plus basse.');
  }

  // gros fichier : on écrit directement sur le disque (choix de l'emplacement)
  const estMb = ((opt.rate + 0.2) * duration) / 8;
  let fileHandle = null, writable = null;
  if (estMb > 400 && window.showSaveFilePicker) {
    try {
      fileHandle = await window.showSaveFilePicker({ suggestedName: fileName('mp4'), types: [{ description: 'Vidéo MP4', accept: { 'video/mp4': ['.mp4'] } }] });
      writable = await fileHandle.createWritable();
    } catch (err) { cancelled = err.name === 'AbortError'; throw err; }
  }

  usingCanvas = true;
  $('exportEngine').textContent = (hasNativeImport ? 'Rendu web · ' : 'MotionLab · ') + video.label;
  player.setExporting(true);
  player.setResolution(res);
  try {
    status('Préparation du son…');
    const mix = preparedMix || await mixProject(duration, p => progress(p * 0.05, 'Mixage audio'));
    controller.signal.throwIfAborted();
    // app iOS : le son est ajouté ensuite par iOS (l'encodeur audio de la vue web y est absent ou peu fiable)
    const nativeAudio = !!(mix && hasNativeImport);
    const audio = mix && !nativeAudio ? await pickAudioCodec() : null;
    if (mix && !audio && !nativeAudio) toast("Ce navigateur ne sait pas encoder le son : la vidéo sera exportée sans son.", 'error', 6000);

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

    const total = Math.max(1, Math.ceil(duration * fps));
    const cv = player.canvasEl();
    const gop = Math.max(1, Math.round(fps * 2));
    const tStart = performance.now();
    for (let j = 0; j < total; j++) {
      if (cancelled) break;
      if (verr) throw verr;
      await player.renderAt(Math.min(duration - 1e-4, j / fps), controller.signal);
      controller.signal.throwIfAborted();
      const frame = new VideoFrame(cv, { timestamp: Math.round((j * 1e6) / fps), duration: Math.round(1e6 / fps) });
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
    let size;
    if (writable) {
      await writable.close();
      size = (await fileHandle.getFile()).size;
    } else {
      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      size = blob.size;
      if (isNative) status('Enregistrement dans Photos…');
      const out = nativeAudio
        ? await deliverVideoWithAudio(blob, audioBufferToWav(mix), fileName('mp4'), status)
        : await deliverFile(blob, fileName('mp4'), { video: true });
      afterDelivery(out);
      if (nativeAudio) size = null; // le MP4 intermédiaire ne contient pas encore le son
      window.studioLastExport = { size, type: blob.type, url: out.url, codec: video.label, w: W, h: H, fps, bitrate: opt.rate };
    }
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
  const res = Math.min(opt.res, 1080), fps = Math.min(opt.fps, 60);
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
