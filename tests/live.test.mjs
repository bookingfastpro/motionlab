import test from 'node:test';
import assert from 'node:assert/strict';
import { liveClock } from '../src/liveclock.js';
import { livePayload, livePlan } from '../src/liveplan.js';

const project = () => {
  const clip = { id:'first', start:0, speed:1, in:0, out:2, track:'V', mediaId:'v', volume:1, scale:1, opacity:1, x:0, y:0 };
  return {
    tracks:[{id:'top'},{id:'V'},{id:'music'}], background:'#123456',
    media:[{id:'v',native:true,type:'video',file:'4K.mov',width:3840,height:2160,proxyFile:'proxy.mp4',previewUrl:'local'},
      {id:'m',native:true,type:'audio',file:'song.mp3'}],
    clips:[clip,{...clip,id:'b',start:2,trans:{type:'slideLeft',dur:0.6}},
      {...clip,id:'m',mediaId:'m',track:'music',in:3,out:20,fadeIn:1,fadeOut:2,volume:0.4}],
  };
};
const plan = p => livePlan(p,360,640);
const payload = p => livePayload(plan(p),new AbortController().signal);

test('Un montage mixte 30 et 59,94 conserve sa durée et calcule les animations à 60 i/s', async () => {
  const p = project();
  p.media[0].fps = 30;
  assert.equal(plan(p).fps,30);
  p.media.push({...p.media[0],id:'fast',fps:59.94,proxyFile:'fast.proxy60.mp4'});
  assert.equal(plan(p).fps,30);
  Object.assign(p.clips[1],{mediaId:'fast',animLoop:{type:'pulse'}});
  const data = await payload(p);
  assert.equal(data.fps,60);
  assert.equal(data.visual[1].poses.length,120);
  assert.equal(data.visual[1].end,4);
  assert.equal(data.audio.find(a=>a.file==='song.mp3').to,20);
  p.media.at(-1).proxyFps = 30;
  assert.equal(plan(p).fps,30);
});

test('Une seule composition garde le MP3 au-delà des images et préserve le point de coupe', async () => {
  const p = project();
  const data = await payload(p);
  assert.equal(data.length,17);
  assert.equal(data.audio.length,3);
  assert.deepEqual(data.visual.map(l=>l.file),['proxy.mp4','proxy.mp4']);
  assert.equal(data.visual[1].transition,'slideLeft');
  assert.equal(data.visual[1].overlap,0.6);
  assert.equal(data.audio.find(a=>a.start===2).from,0);
  assert.equal(data.audio.find(a=>a.file==='song.mp3').fadeOut,2);
  assert.ok(!JSON.stringify(data).includes('4K.mov'));
  p.clips.splice(0,2);
  assert.equal((await payload(p)).visual.length,0);
});
test('Les cadres muets gardent leurs poses et les titres restent éditables', async () => {
  const p = project();
  const a = {...p.clips[0],frame:{w:0.5,h:1,z0:1,z1:1.5},volume:0,start:4};
  p.clips.push(a,{...a,track:'top',x:0.25},{...a,text:'Titre',mediaId:null,track:'top',start:0});
  const data = await payload(p);
  assert.equal(data.visual.length,4);
  assert.equal(data.visual[2].poses.length,60);
  assert.notDeepEqual(data.visual[2].poses[0],data.visual[2].poses.at(-1));
  assert.equal(data.audio.length,3);
  assert.equal(plan(p).titles.length,1);
});
test('Aucun effet ignoré et aucune lecture du rush 4K pendant la préparation', () => {
  for (const change of [{stab:{}},{trans:{type:'custom'}},{denoise:0.4},{mask:'circle'},{removeBg:true}]) {
    const p = project();
    Object.assign(p.clips[1],change);
    assert.equal(plan(p),null);
  }
  const p = project();
  delete p.media[0].previewUrl;
  assert.equal(plan(p),null);
});
function mock() {
  let now = 0;
  const events = [], controls = [], opened = [];
  const clock = liveClock({
    listen:async fn => { events.push(fn); return { remove:async()=>{} }; },
    open:async o=>opened.push(o), control:async o=>controls.push(o),
  },()=>({width:200}),()=>now);
  return {clock,events,controls,opened,advance:ms=>{ now+=ms; }};
}
test('Arrêt immédiat, reprise et événement tardif ne relancent jamais le lecteur précédent', async () => {
  const {clock,events,controls,opened,advance} = mock();
  const p = plan(project());
  const pending = clock.open(p,0,1);
  clock.close();
  await pending;
  assert.equal(opened.length,0);
  await clock.open(p,0,1);
  await clock.open(p,2,0.4);
  assert.equal(controls[0].action,'stop');
  events[0]({id:opened[0].id,event:'end'});
  assert.equal(clock.tick(2).waiting,true);
  events[1]({id:opened[1].id,time:2,event:'ready',running:true});
  advance(40);
  assert.equal(clock.tick(2).time,2.04);
  advance(500);
  assert.equal(clock.tick(2).time,2.15);
  clock.volume(0);
  assert.equal(controls.at(-1).volume,0);
  advance(1500);
  assert.equal(clock.tick(2).fallback,true);
  assert.equal(controls.at(-1).action,'stop');
  assert.equal(clock.session,null);
});
test('Réouverture et veille : patienter à froid sans basculer au premier seek', async () => {
  const {clock, events, opened, advance, controls} = mock();
  const p = plan(project());
  await clock.open(p, 0, 1);
  assert.equal(opened[0].cold, true);
  events[0]({id:opened[0].id, time:0, running:false});
  advance(3400);
  assert.deepEqual(clock.tick(0), {waiting:true});
  events[0]({id:opened[0].id, time:0.1, running:true});
  assert.equal(clock.tick(0).time, 0.1);
  await clock.open(p, 1.8, 1);
  assert.equal(opened[1].cold, false);
  clock.coldStart();
  advance(7200000);
  assert.equal(controls.at(-1).action, 'stop');
  assert.equal(clock.tick(1.8), null);
  events[1]({id:opened[1].id, time:3, running:true});
  await clock.open(p, 1.8, 1);
  assert.equal(opened[2].cold, true);
  assert.equal(opened[2].start, 1.8);
  assert.deepEqual(opened[2].plan, opened[0].plan);
  advance(8100);
  assert.deepEqual(clock.tick(1.8), {fallback:true});
});
test('Un verrouillage pendant la préparation annule la demande en cours', async () => {
  const {clock, opened} = mock();
  const p = plan(project());
  const pending = clock.open(p, 1.6, 1);
  clock.coldStart();
  await pending;
  assert.equal(opened.length, 0);
  await clock.open(p, 1.6, 1);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].cold, true);
});
test('Le lecteur natif signale sa fin ou rend la main en cas d’erreur', async () => {
  for (const event of ['error','end']) {
    const {clock,events,opened} = mock();
    await clock.open(plan(project()),1,1);
    events[0]({event,id:opened[0].id});
    assert.deepEqual(clock.tick(1),event==='end'?{end:true,time:17}:{fallback:true});
  }
});
