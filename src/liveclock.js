import { livePayload, previewTime } from './liveplan.js';

// Chaque lecture, y compris après un seek, a son propre jeton. Les retours
// tardifs d'AVPlayer ne doivent jamais reprendre un montage arrêté ou modifié.
export function liveClock(bridge, layout, now = () => performance.now()) {
  let run, serial = 0, stats = null, cold = true;
  const send = options => bridge.control(options).catch(() => {});
  function close() {
    if (!run) return;
    const old = run;
    run = null;
    old.abort.abort();
    old.listener?.remove().catch(() => {});
    if (old.sent) send({ id:old.id, action:'stop' });
  }
  async function open(plan, start, volume) {
    close();
    const id = 'play-' + (++serial);
    const current = run = { id, plan, volume, start, time:start, at:now(), began:now(),
      lastMove:now(), abort:new AbortController(), ready:false, running:false, cold };
    stats = { stalls:0, drops:0, latency:null, reason:'', cold };
    try {
      const payload = await livePayload(plan,current.abort.signal);
      if (run !== current) return;
      const listener = await bridge.listen(message => {
        if (run !== current || message.id !== id) return;
        const { time, event, running, stalls, drops } = message;
        if (event === 'error') { current.error = 'AVPlayer'; return; }
        if (event === 'end') { current.ended = true; return; }
        if (!Number.isFinite(time) || time < current.start-0.05 || time < current.time-0.005) return;
        // Une image issue du seek ne prouve pas que le décodage a démarré.
        if (!current.ready && current.cold && !running && time <= current.start) return;
        cold = false;
        const stamp = now();
        if (!current.ready) stats.latency = Math.round(stamp-current.began);
        if (!current.ready || time > current.time) current.lastMove = stamp;
        Object.assign(current,{ ready:true, time, at:stamp, running });
        Object.assign(stats,{ stalls, drops });
      });
      if (run !== current) { await listener.remove(); return; }
      current.listener = listener;
      current.sent = true;
      await bridge.open({ id, plan:payload, start, box:layout(), volume:current.volume, cold:current.cold });
    } catch (e) {
      if (run === current) current.error = e.message || 'initialisation';
    }
  }
  function tick(position) {
    if (!run) return null;
    const t = now();
    if (run.ended) return { end:true, time:run.plan.length };
    const deadline = run.ready ? 1600 : run.cold ? 8000 : 2800;
    if (run.error || t-run.lastMove > deadline) {
      stats.reason = run.error || 'délai de lecture';
      close();
      return { fallback:true };
    }
    if (!run.ready) return { waiting:true };
    const target = previewTime(run,t);
    return { time:Math.min(run.plan.length,Math.max(position,target)) };
  }
  return {
    open, close, tick,
    coldStart() { close(); cold = true; },
    get session() { return run; },
    get diagnostics() { return stats; },
    layout() { if (run?.sent) send({ id:run.id, action:'layout', box:layout() }); },
    volume(value) {
      if (!run) return;
      run.volume = value;
      if (run.sent) send({ id:run.id, action:'volume', volume:value });
    },
  };
}
