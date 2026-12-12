// Export vidéo. Mode principal : chaque image est calculée puis encodée (WebCodecs) dans un MP4,
// ce qui permet la 4K, 120 i/s et un débit choisi. Secours : enregistrement en temps réel (MediaRecorder).
import { isNative, deliverFile, shareFile, haptic, keepAwake, hasNativeImport, audioBufferToWav, deliverVideoWithAudio } from './native.js';
import { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget } from 'mp4-muxer';
import { state, projectDuration } from './state.js';
import { mixProject, SR } from './audiomix.js';
import * as player from './player.js';
import { toast } from './ui.js';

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
  cands.push(['hvc1.1.6.L186.B0', 'hevc', 'H.265'], ['vp09.00.61.08', 'vp9', 'VP9'], ['av01.0.16M.08', 'av1', 'AV1']);
  for (const [codec, mux, label] of cands) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, bitrateMode: 'variable', latencyMode: 'quality' };
    if (mux === 'avc') cfg.avc = { format: 'avc' };
    try {
      if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, mux, label };
    } catch { /* suivant */ }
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
  if (opt.res >= 2160) note.push('La 4K demande un ordinateur récent : l\'export peut être long.');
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
  $('exportModal').hidden = false;
  $('exportBar').style.width = '0';
  $('exportProgress').hidden = true;
  $('exportOptions').hidden = false;
  $('exportStatus').textContent = canEncode() ? '' : 'Ce navigateur n\'a pas d\'encodeur vidéo : l\'export se fera en temps réel, avec des réglages limités. Utilise Chrome ou Edge pour la 4K et 120 i/s.';
  $('exportStart').disabled = false;
  renderOptions();
}
$('exportCancel').onclick = () => {
  if (running) { cancelled = true; $('exportStatus').textContent = 'Annulation…'; return; }
  $('exportModal').hidden = true;
};
$('exportStart').onclick = () => (canEncode() ? runEncode() : runRealtime());

/** App iOS : après l'enregistrement, propose « Partager » (TikTok, Instagram, Messages…). */
function afterDelivery(out) {
  lastShare = out;
  $('exportShare').hidden = !(isNative && out.uri);
}
$('exportShare').onclick = () => lastShare?.uri && shareFile(lastShare.uri, 'Ma vidéo MotionLab').catch((e) => toast(`Partage impossible : ${e.message}`, 'error'));

const fileName = (ext) => `motionlab-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`;
const fmtTime = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s` : `${Math.max(1, Math.round(s))} s`);

let lastShare = null; // fichier exporté à repartager (app iOS)
function beginUi() {
  running = true;
  keepAwake(true);
  lastShare = null;
  $('exportShare').hidden = true;
  cancelled = false;
  $('exportOptions').hidden = true;
  $('exportProgress').hidden = false;
  $('exportStart').disabled = true;
  $('exportCancel').textContent = 'Annuler';
}
function endUi() {
  running = false;
  keepAwake(false);
  $('exportStart').disabled = false;
  $('exportCancel').textContent = 'Fermer';
  player.endPrecise();
  player.setExporting(false);
  player.setResolution(720);
  player.seek(0);
}

// ---------- export image par image ----------
async function runEncode() {
  const duration = projectDuration();
  if (duration <= 0) return;
  const { res, fps } = opt;
  const bitrate = opt.rate * 1e6;
  const [W, H] = player.canvasSize(state.aspect, res);
  const status = (t) => { $('exportStatus').textContent = t; };
  const bar = (p) => { $('exportBar').style.width = `${Math.round(p * 100)}%`; };

  const video = await pickVideoCodec(W, H, fps, bitrate);
  if (!video) {
    toast(`Ton ordinateur ne sait pas encoder du ${W} × ${H} à ${fps} i/s. Essaie une résolution ou une fréquence plus basse.`, 'error', 6000);
    return;
  }

  // gros fichier : on écrit directement sur le disque (choix de l'emplacement)
  const estMb = ((opt.rate + 0.2) * duration) / 8;
  let fileHandle = null, writable = null;
  if (estMb > 400 && window.showSaveFilePicker) {
    try {
      fileHandle = await window.showSaveFilePicker({ suggestedName: fileName('mp4'), types: [{ description: 'Vidéo MP4', accept: { 'video/mp4': ['.mp4'] } }] });
      writable = await fileHandle.createWritable();
    } catch { return; } // fenêtre fermée
  }

  beginUi();
  player.pause();
  player.setExporting(true);
  player.setResolution(res);
  const t0 = performance.now();
  try {
    status('Préparation du son…');
    const mix = await mixProject(duration, (p) => bar(p * 0.05));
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
      await aenc.flush();
      aenc.close();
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
    venc.configure(video.cfg);

    const total = Math.max(1, Math.ceil(duration * fps));
    const cv = player.canvasEl();
    const gop = Math.max(1, Math.round(fps * 2));
    const tStart = performance.now();
    for (let j = 0; j < total; j++) {
      if (cancelled) break;
      if (verr) throw verr;
      await player.renderAt(Math.min(duration - 1e-4, j / fps));
      const frame = new VideoFrame(cv, { timestamp: Math.round((j * 1e6) / fps), duration: Math.round(1e6 / fps) });
      venc.encode(frame, { keyFrame: j % gop === 0 });
      frame.close();
      while (venc.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 2));
      if (j % 3 === 0 || j === total - 1) {
        const p = (j + 1) / total;
        bar(0.05 + p * 0.95);
        const el = (performance.now() - tStart) / 1000;
        const left = p > 0.02 ? (el / p) * (1 - p) : null;
        status(`Image ${j + 1} / ${total}${left != null ? ` · encore ~${fmtTime(left)}` : ''}`);
      }
    }
    if (cancelled) {
      venc.close();
      if (writable) await writable.abort?.().catch(() => {});
      status('Export annulé.');
      toast('Export annulé');
      return;
    }
    status('Finalisation du fichier…');
    await venc.flush();
    venc.close();
    if (verr) throw verr;
    pushAudioUntil(Infinity);
    muxer.finalize();

    const secs = (performance.now() - t0) / 1000;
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
      window.studioLastExport = { size, type: blob.type, url: out.url, codec: video.label, w: W, h: H, fps, bitrate: opt.rate };
    }
    bar(1);
    status(`Terminé en ${fmtTime(secs)} : ${W} × ${H}, ${fps} i/s, ${video.label}, ${(size / 1e6).toFixed(1)} Mo.`);
    haptic('success');
    toast(lastShare?.savedToPhotos ? 'Vidéo enregistrée dans Photos' : 'Vidéo exportée');
  } catch (err) {
    console.error(err);
    status(`Erreur : ${err.message}`);
    toast(`Export impossible : ${err.message}`, 'error', 6000);
  } finally {
    endUi();
  }
}

// ---------- secours : enregistrement en temps réel ----------
const TYPES = [
  ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm', 'webm'],
];
async function runRealtime() {
  const type = TYPES.find(([t]) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type) { toast('Ce navigateur ne sait pas exporter de vidéo. Utilise Chrome ou Edge.', 'error'); return; }
  const [mime, ext] = type;
  const res = Math.min(opt.res, 1080), fps = Math.min(opt.fps, 60);
  const duration = projectDuration();
  beginUi();
  player.pause();
  player.setExporting(true);
  player.setResolution(res);
  player.seek(0);
  $('exportStatus').textContent = 'Préparation…';
  await player.waitReady();
  const stream = new MediaStream([...player.canvasEl().captureStream(fps).getVideoTracks(), ...player.audioStream().getAudioTracks()]);
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: opt.rate * 1e6, audioBitsPerSecond: 192000 });
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((r) => (recorder.onstop = r));
  recorder.start(1000);
  player.play();
  $('exportStatus').textContent = 'Export en temps réel… garde cet onglet visible.';
  const timer = setInterval(() => {
    $('exportBar').style.width = `${Math.min(100, (state.time / duration) * 100)}%`;
    if ((cancelled || !state.playing) && recorder.state === 'recording') recorder.stop();
  }, 100);
  await stopped;
  clearInterval(timer);
  stream.getVideoTracks().forEach((t) => t.stop());
  player.pause();
  endUi();
  if (cancelled) { $('exportStatus').textContent = 'Export annulé.'; return; }
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  const out = await deliverFile(blob, fileName(ext), { video: true });
  afterDelivery(out);
  $('exportBar').style.width = '100%';
  $('exportStatus').textContent = `Terminé : ${(blob.size / 1e6).toFixed(1)} Mo.`;
  haptic('success');
  window.studioLastExport = { size: blob.size, type: blob.type, url: out.url };
}
