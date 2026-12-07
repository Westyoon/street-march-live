'use strict';
const cfg = window.SHOW;
const el = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const stage = cfg.stage;
canvas.width = stage.width;
canvas.height = stage.height;
function fit() {
  const screen = el('screen');
  const limit = document.fullscreenElement ? screen.clientHeight : Infinity;
  const ratio = Math.min(screen.clientWidth/stage.width, limit/stage.height) * stage.scale;
  canvas.style.width = stage.width * ratio + 'px';
  canvas.style.height = stage.height * ratio + 'px';
  screen.style.setProperty('--stage-height',stage.height*ratio+'px');
}
el('screen').style.aspectRatio = stage.width+'/'+stage.height;
new ResizeObserver(fit).observe(el('screen'));
const images = new Map();
const silhouettes = new Map();
// Keep the street off this layer: source-atop then touches only people behind the caster.
const peopleLayer=document.createElement('canvas');
peopleLayer.width=canvas.width;
peopleLayer.height=canvas.height;
const people=peopleLayer.getContext('2d');
people.imageSmoothingEnabled=false;
function silhouette(img) {
  if(!silhouettes.has(img)) {
    const mask=document.createElement('canvas');
    mask.width=img.width;
    mask.height=img.height;
    const ink=mask.getContext('2d');
    ink.drawImage(img,0,0);
    ink.globalCompositeOperation='source-in';
    ink.fillStyle='#231a29';
    ink.fillRect(0,0,mask.width,mask.height);
    silhouettes.set(img,mask);
  }
  return silhouettes.get(img);
}
let background, ready = false, phase = 'free', leader, tracks = new Map(), session = 0, cue=null, songTime=0;
const ensemble = new Ensemble(cfg.audio);
let audio = null, audioUrl = '', audioName = '', assetWarning = '';
function message(text) {
  el('notice').textContent = text;
  el('notice').hidden = !text;
}
function mediaStatus() {
  el('media').textContent = [assetWarning || (stage.background ? '' : '배경 미등록 · 단색 무대'),
    audioName ? '음원 · '+audioName : '기본 합주 · 7악기와 녹음 보컬 · '+cfg.audio.roundSeconds+'초'].filter(Boolean).join(' / ');
}
function body(spec) {
  return {spec,slot:null,x:0,y:0,visible:false,selected:false,presence:0,walking:false,enteredAt:0};
}
const cast = cfg.actors.map(body);
const musicians=cast.filter(a=>a.spec.key!==cfg.audio.leaderKey);
const extras = cfg.extras.map(body);
const child=extras.find(a=>a.spec.child);
const all = [...cast,...extras];
function controls() {
  musicians.forEach(a => {
    a.button.setAttribute('aria-pressed',String(a.selected));
    a.button.disabled = !ready || phase !== 'free';
  });
  const count=musicians.filter(a=>a.selected).length;
  el('count').textContent=phase==='free' ? count+' / '+musicians.length+'명 · 모두 모이면 여성국극 등장' : '공연 중';
  canvas.dataset.phase = phase;
}
function toggle(a) {
  if (!ready || phase !== 'free') return;
  message('');
  a.selected=!a.selected;
  if(a.selected && !a.visible) {
    const taken=new Set(cast.filter(p=>p.visible).map(p=>p.slot));
    a.slot=stage.places.find(p=>!taken.has(p));
    [a.x,a.y]=a.slot;
    a.enteredAt=performance.now();
    a.visible=true;
  }
  controls();
  const key=a.spec.stem;
  if(!a.selected){ensemble.removeEntrance(key);return;}
  const token=session;
  ensemble.prepare([key]).then(()=>{
    if(token===session && phase==='free' && a.selected)ensemble.playEntrance(key);
  }).catch(()=>{
    if(token===session && phase==='free' && a.selected)
      message('등장 악기를 재생할 수 없어요. 소리 설정을 확인한 뒤 해당 인물을 다시 불러 주세요.');
  });
}
for (const a of musicians) {
  a.button = document.createElement('button');
  a.button.textContent = a.spec.key+' · '+a.spec.name+' ('+a.spec.part+')';
  a.button.onclick = () => toggle(a);
  el('keys').append(a.button);
}
function reset(reason='') {
  session++;
  ensemble.stop();
  phase = 'free'; leader = null; cue=null; songTime=0; tracks.clear();
  if (audio) {audio.pause(); if (audio.readyState) audio.currentTime = 0;}
  all.forEach(a=>Object.assign(a,body(a.spec)));
  el('credits').hidden=true;
  setLyric('');message(reason); controls();
}
function setTrack(url,name) {
  reset();
  if (audio) {audio.onended=null;audio.onerror=null;audio.removeAttribute('src');audio.load();}
  if (audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
  audioUrl=url; audioName=name;
  if(!url){audio=null;mediaStatus();return;}
  audio=new Audio();
  audio.preload='auto';audio.volume=cfg.audio.volume;
  audio.onerror=()=>{reset('음원을 읽을 수 없어요. 운영 설정에서 파일을 확인하세요.');};
  audio.onended=()=>{if(phase==='song' && audio.ended)beginCredits();};
  audio.src=url;mediaStatus();
}
el('track').onchange=e=>{
  const file=e.target.files[0];
  if(file) setTrack(URL.createObjectURL(file),file.name);
};
el('builtin').onclick=()=>{el('track').value='';setTrack('','');};
async function start() {
  if (!ready || phase!=='free')return;
  const duration=audio ? audio.duration : cfg.audio.roundSeconds;
  if(!Number.isFinite(duration) || duration<=0)
    return reset('음원의 재생 길이를 확인한 뒤 다시 시작해 주세요.');
  const token=session;
  cue=score(duration);
  tracks=planMarch(cast,extras,leader,cue,stage,cfg.motion);
  phase='prepare';message('');controls();
  try {
    if(audio){
      await audio.play();
      if(token!==session)return;
      ensemble.fadeEntrances(ensemble.context.currentTime,1.25);
    }
    else {
      await ensemble.prepare();
      if(token!==session)return;
      ensemble.play(cue);
    }
    if(token===session){phase='song';controls();}
  } catch {
    if(token===session)reset('음원 재생 실패 · 운영 설정에서 파일과 브라우저의 소리 설정을 확인하세요.');
  }
}
const idlePrompt=el('idle-prompt');
const caption=el('lyric');
function setLyric(line) {
  if(caption.textContent!==line)caption.textContent=line;
  caption.hidden=!line;
}
function updateFinale() {
  const clock=audio || ensemble;
  if(clock.ended) {beginCredits();return;}
  songTime=clock.currentTime*cue.rate;
  if(!audio && ensemble.context.currentTime<ensemble.startTime)return;
  const line=songTime>=cue.child ? 3 : Math.floor(songTime/5)%4;
  setLyric(cfg.lyrics[line]);
  for(const [a,track] of tracks) {
    Object.assign(a,marchPose(track,songTime));
    a.presence=1;
  }
}
const creditDuration=cfg.credits.reduce((sum,page)=>sum+page.seconds,0);
function beginCredits() {
  if(phase!=='song')return;
  phase='credits';
  leader=null;
  tracks.clear();
  all.forEach(a=>{a.visible=false;});
  setLyric('');
  el('credit-card').style.opacity=0;
  el('credits').hidden=false;
  ensemble.playCredits(creditDuration);
  controls();
}
function updateCredits() {
  let elapsed=ensemble.currentTime;
  const card=el('credit-card');
  for(const [index,page] of cfg.credits.entries()){
    if(elapsed<page.seconds){
      const number=String(index);
      if(card.dataset.page!==number){
        card.textContent=page.lines.join('\n');
        card.dataset.page=number;
        card.dataset.final=String(index===cfg.credits.length-1);
      }
      card.style.opacity=clamp01(Math.min(elapsed,page.seconds-elapsed)/.45);
      return;
    }
    elapsed-=page.seconds;
  }
  reset();
}
function updateGather(dt) {
  for(const a of cast) {
    if(!a.visible)continue;
    a.presence=clamp01(a.presence+(a.selected?1:-1)*dt/.7);
    if(a.presence===0 && !a.selected){a.visible=false;a.slot=null;}
  }
  if(musicians.every(a=>a.selected && a.presence===1) &&
     ensemble.previewNodes.size===musicians.length &&
     ensemble.context.currentTime>=ensemble.leadReadyAt) {
    leader=cast.find(a=>a.spec.key===cfg.audio.leaderKey);
    leader.slot=stage.leadPlace;
    [leader.x,leader.y]=leader.slot;
    leader.enteredAt=performance.now();
    leader.visible=true;
    start();
  }
}
function drawGroundShadow(a) {
  if(a.spec.castsShadow===false)return;
  const width=a.spec.width*(a.spec.crowd?cfg.motion.crowdScale:1);
  ctx.globalAlpha=cfg.groundShadow.opacity*a.presence;
  ctx.beginPath();
  ctx.ellipse(Math.round(a.x),Math.round(a.y-1),width*.25,Math.max(1.5,width*.045),0,0,Math.PI*2);
  ctx.fill();
}
function draw(a,time) {
  const spec=a.spec;
  // Each performer animates from their own entrance, including time standing in place.
  const ageMs=spec.crowd ? (songTime-tracks.get(a).enter)*1000 : time-a.enteredAt;
  const frame=animationFrame(spec,ageMs,cfg.motion.stepMs);
  const img=images.get(spec.frames[frame]);
  const crop=[0,0,img.width,img.height];
  const width=spec.width*(spec.crowd?cfg.motion.crowdScale:1);
  const h=width*crop[3]/crop[2];
  const lift=a.walking ? cfg.motion.walkLift*(1-Math.cos(songTime*Math.PI*2/1.25))/2 : 0;
  const left=Math.round(a.x-width*(spec.anchorX ?? .5)), top=Math.round(a.y-h-lift+5*(1-a.presence));
  people.save();
  people.globalAlpha=a.presence;
  const shadow=cfg.castShadow;
  if(spec.castsShadow!==false && shadow.opacity>0) {
    people.save();
    people.globalCompositeOperation='source-atop';
    people.globalAlpha=a.presence*shadow.opacity;
    people.drawImage(silhouette(img),...crop,left+shadow.x,top+shadow.y,width,h);
    people.restore();
  }
  people.drawImage(img,...crop,left,top,width,h);
  people.restore();
}
let last=0;
function render(time) {
  const dt=Math.min((time-last)/1000,.1);last=time;
  if(ready && phase==='free')updateGather(dt);
  if(phase==='song')updateFinale();
  if(leader)leader.presence=clamp01((time-leader.enteredAt)/650);
  if(phase==='credits')updateCredits();
  const hidePrompt=!ready || phase!=='free' || !el('notice').hidden || cast.some(a=>a.visible);
  if(idlePrompt.hidden!==hidePrompt)idlePrompt.hidden=hidePrompt;

  ctx.save();
  if(leader) {
    let focus=leader, zoom;
    if(phase==='prepare'){
      zoom=1;
    } else if(songTime>=cue.child){
      focus=child;
      zoom=easeCamera((songTime-cue.child)/(cue.empty-cue.child),cfg.motion.childZoom);
    } else {
      const progress=Math.min(songTime/cfg.motion.introSeconds,(cue.closeupEnd-songTime)/1.5);
      zoom=easeCamera(progress,cfg.motion.soloZoom);
    }
    if(zoom>1){
      const focusY=focus.y-focus.spec.height*.58;
      const cropX=Math.max(0,Math.min(stage.width-stage.width/zoom,focus.x-stage.width/(2*zoom)));
      const cropY=Math.max(0,Math.min(stage.height-stage.height/zoom,focusY-stage.height/(2*zoom)));
      ctx.scale(zoom,zoom);
      ctx.translate(-cropX,-cropY);
    }
  }
  ctx.fillStyle=stage.color;ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=false;
  if(background)ctx.drawImage(background,0,0,canvas.width,canvas.height);
  if(ready) {
    const visible=all.filter(a=>a.visible).sort((a,b)=>a.y-b.y);
    ctx.save();
    ctx.fillStyle=cfg.groundShadow.color;
    visible.forEach(drawGroundShadow);
    ctx.restore();
    people.clearRect(0,0,canvas.width,canvas.height);
    visible.forEach(a=>draw(a,time));
    ctx.drawImage(peopleLayer,0,0);
  }
  ctx.restore();
  requestAnimationFrame(render);
}
el('reset').onclick=()=>reset();
el('fullscreen').onclick=()=>el('screen').requestFullscreen().catch(()=>message('전체 화면을 열 수 없어요.'));
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.tagName==='INPUT')return;
  const a=musicians.find(a=>a.spec.key===e.key);
  if(!a && e.code!=='KeyR')return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='KeyR')reset();else toggle(a);
});
async function load(path) {
  const img=new Image();
  await new Promise((resolve,reject)=>{
    img.onload=resolve;img.onerror=()=>reject(Error('파일 확인 · '+path));
    img.src=path;
  });
  images.set(path,img);return img;
}
async function init() {
  controls();fit();mediaStatus();requestAnimationFrame(render);
  try {
    if(new Set(cast.map(a=>a.spec.key)).size!==cast.length)throw Error('호출 키가 중복됩니다.');
    if(stage.background) try {background=await load(stage.background);}catch(e){assetWarning=e.message;mediaStatus();}
    await Promise.all([...new Set(all.flatMap(a=>a.spec.frames))].map(load));
    for(const {spec} of all) {
      if(spec.crowd)spec.width=images.get(spec.frames[0]).width*figureScale;
      const width=spec.width*(spec.crowd?cfg.motion.crowdScale:1);
      spec.height=Math.max(...spec.frames.map(path=>{
        const img=images.get(path);
        return width*img.height/img.width;
      }));
    }
    if(cfg.audio.file)setTrack(cfg.audio.file,cfg.audio.file);
    ready=true;controls();
  } catch(e) {assetWarning=e.message;mediaStatus();message(e.message);}
}
init();
