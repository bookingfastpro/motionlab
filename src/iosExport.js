import { exportPlan } from './exportPlan.js';
import { compositionPlan, compositionPayload, copyCandidate } from './movieComposition.js';

// Le montage simple est le chemin court. La composition Metal constitue
// aussi la seconde tentative native si AVFoundation refuse la piste simple.
export async function iosExport(project, options, signal, io) {
  const {width,height,fps,bitrate,rateTouched}=options;
  let workspace, mix;
  const stage = async () => workspace ??= await io.workspace(signal);
  const used = new Set(project.clips.map(c=>c.mediaId));
  const media = [];
  try {
    for (const m of project.media) {
      if (!used.has(m.id)) continue;
      if (m.missing) throw Error('Média manquant : '+m.name);
      const fileAudio = m.type==='audio' && /\.(mp3|wav|m4a|aac|aif|aiff|caf)$/i.test(m.name);
      if ((m.type==='video' || fileAudio) && (!m.native || !m.file)) {
        io.status('Préparation de l’original');
        const file=await (await stage()).original(m);
        media.push({...m,native:true,file});
      } else media.push(m);
      signal.throwIfAborted();
    }
    const input={...project,media};
    const simple=exportPlan(input);
    if (simple?.mix) {
      // Les fondus ne nécessitent pas de décoder la bande son entière en WAV.
      const sound=compositionPlan(input,width,height,fps,true);
      if (sound && !sound.mix) Object.assign(simple,{mix:false,audio:sound.audio});
    }
    for (const fast of simple ? [true,false] : [false]) {
      signal.throwIfAborted();
      const plan=fast ? simple : compositionPlan(input,width,height,fps,true);
      if (!plan) throw Error('Vérifie les durées, les dimensions et les fichiers des clips avant l’export iOS.');
      if (plan.mix && !mix) {
        mix=await io.mix();
        if (!mix) throw Error('Impossible de préparer la piste audio.');
      }
      signal.throwIfAborted();
      let payload=plan;
      if (!fast) {
        io.status('Préparation des calques');
        payload=await compositionPayload(plan,signal,io.layerProgress,await stage());
        if (plan.patches.length) {
          await io.effects(plan.patches,workspace);
          payload.composition.patches=plan.patches;
        }
      }
      signal.throwIfAborted();
      io.status(fast ? 'Montage natif' : 'Composition Metal');
      try {
        const result=await io.encode({...payload,width,height,fps,bitrate,
          workspace:workspace?.path,allowCopy:fast && copyCandidate(payload,rateTouched)},
          plan.mix ? mix : null,signal);
        if (!result?.uri) throw Error('Le moteur iOS n’a produit aucun fichier.');
        return {...result,engine:result.copied?'ios-copy':fast?'ios':'ios-composition'};
      } catch (error) {
        signal.throwIfAborted();
        if (!fast) throw Error('Export iOS · '+error.message);
        console.warn('Montage simple refusé, nouvelle tentative avec Metal',error);
      }
    }
  } finally { await workspace?.release(); }
}
