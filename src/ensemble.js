'use strict';
// Instrument and synth stems follow the common downbeat. Each recorded singer enters on their first word.
class Ensemble {
  constructor(config) {
    this.config=config;
    this.previewNodes=new Map();
    this.buffers=new Map();
    this.pending=new Map();
    this.showNodes=[];
    this.startTime=null;
  }
  load(id) {
    if(this.buffers.has(id))return;
    if(!this.pending.has(id)){
      const encoded=typeof id==='number' ? window.MARCH_STEMS[String(id).padStart(2,'0')] : window.MARCH_VOCALS[id];
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      this.pending.set(id,this.context.decodeAudioData(bytes.buffer)
        .then(buffer=>this.buffers.set(id,buffer)).finally(()=>this.pending.delete(id)));
    }
    return this.pending.get(id);
  }
  async prepare(ids) {
    if(!this.context) {
      this.context=new AudioContext();
      this.master=this.context.createGain();
      this.master.gain.value=this.config.volume;
      const limiter=this.context.createDynamicsCompressor();
      this.master.connect(limiter);
      limiter.connect(this.context.destination);
    }
    const unlocked=this.context.resume();
    const needed=ids ?? [...Object.keys(window.MARCH_STEMS).map(Number),...Object.keys(window.MARCH_VOCALS)];
    await Promise.all([unlocked,...needed.map(id=>this.load(id))]);
  }
  source(id,when,offset,level,rate=1,loop=true,attack=.025) {
    const source=this.context.createBufferSource(), gain=this.context.createGain();
    source.buffer=this.buffers.get(id);
    source.playbackRate.value=rate;
    source.loop=loop;
    if(loop)source.loopEnd=20;
    source.connect(gain);
    gain.connect(this.master);
    gain.gain.setValueAtTime(0,when);
    gain.gain.linearRampToValueAtTime(level,when+attack);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(when,offset);
    return {source,gain};
  }
  stopNode(node) {
    const now=this.context.currentTime;
    node.gain.gain.cancelScheduledValues(now);
    node.gain.gain.setTargetAtTime(0,now,.008);
    node.source.stop(now+.04);
  }
  playEntrance(key) {
    if(this.previewNodes.has(key))return;
    const now=this.context.currentTime;
    if(!this.previewNodes.size)this.previewStart=now;
    const phase=(now-this.previewStart)%20;
    const buffer=this.buffers.get(key);
    const samples=buffer.getChannelData(0);
    // A visitor can call an instrument during a written rest. Give it a short
    // attack from its own recording, then join the other players on their beat.
    const start=Math.floor(phase*buffer.sampleRate);
    const lookahead=Math.floor(.12*buffer.sampleRate);
    let audible=false;
    for(let n=0;n<lookahead;n+=2){
      if(Math.abs(samples[(start+n)%samples.length])>.025){audible=true;break;}
    }
    const nodes=[];
    let pickup=0;
    if(!audible){
      const attack=samples.findIndex(v=>Math.abs(v)>.025);
      if(attack>=0){
        pickup=.38;
        const hit=this.source(key,now,Math.max(0,attack/buffer.sampleRate-.012),.68,1,false);
        hit.gain.gain.setValueAtTime(.68,now+pickup-.06);
        hit.gain.gain.linearRampToValueAtTime(0,now+pickup);
        hit.source.stop(now+pickup);
        nodes.push(hit);
      }
    }
    nodes.push(this.source(key,now+pickup,(phase+pickup)%20,.68));
    this.previewNodes.set(key,nodes);
    // The last caller may join in the middle of a long written rest. Allow
    // at least two bars together and half a second of sounding notes in their part.
    if(this.previewNodes.size===7){
      let sounded=0,elapsed=0;
      const step=Math.round(buffer.sampleRate*.05);
      const offset=Math.floor((phase+pickup)*buffer.sampleRate);
      for(let n=0;n<samples.length && sounded<.5;n+=step){
        for(let j=0;j<step;j+=4){
          if(Math.abs(samples[(offset+n+j)%samples.length])>.025){
            sounded+=.05;break;
          }
        }
        elapsed=(n+step)/buffer.sampleRate;
      }
      this.leadReadyAt=now+Math.max(this.config.bandHoldSeconds,pickup+elapsed+.35);
    }
  }
  removeEntrance(key) {
    for(const node of this.previewNodes.get(key) ?? [])this.stopNode(node);
    this.previewNodes.delete(key);
  }
  fadeEntrances(start,seconds) {
    for(const nodes of this.previewNodes.values()){
      // A short entrance accent, if any, has ended by this point.
      const loop=nodes[nodes.length-1];
      loop.gain.gain.setValueAtTime(.68,start);
      loop.gain.gain.linearRampToValueAtTime(0,start+seconds);
      loop.source.stop(start+seconds);
      this.showNodes.push(loop);
    }
    this.previewNodes.clear();
  }
  stop() {
    for(const key of this.previewNodes.keys())this.removeEntrance(key);
    for(const node of this.showNodes)this.stopNode(node);
    this.showNodes=[];
    this.startTime=null;
  }
  play(cue) {
    const bar=2.5; // four beats at 96 BPM
    const bars=Math.ceil((this.context.currentTime+.06-this.previewStart)/bar);
    const start=this.previewStart+bars*bar;
    const crossfade=.4/cue.rate;
    this.fadeEntrances(start,crossfade);
    this.startTime=start;
    const add=(id,from,to,offset,level,loop=true,fade=.08,attack=.025)=>{
      const end=start+to/cue.rate;
      const node=this.source(id,start+from/cue.rate,offset,level,cue.rate,loop,attack);
      node.gain.gain.setValueAtTime(level,end-fade/cue.rate);
      node.gain.gain.linearRampToValueAtTime(0,end);
      node.source.stop(end);
      this.showNodes.push(node);
      return node;
    };
    const mix=this.config.mix;
    // On whole verses the solo is the same uninterrupted take as the lead.
    if(Math.abs(cue.length/20-Math.round(cue.length/20))<1e-8) {
      const lead=add('Track1',0,cue.length,0,mix.lead);
      const gain=lead.gain.gain;
      const solo=start+cue.child/cue.rate;
      gain.setValueAtTime(mix.lead,solo);
      gain.linearRampToValueAtTime(mix.child,solo+.5/cue.rate);
      gain.setValueAtTime(mix.child,start+(cue.length-.08)/cue.rate);
    } else {
      add('Track1',0,cue.child,0,mix.lead);
      add('Track1',cue.child,cue.length,15,mix.child,false);
    }
    for(let id=1;id<=7;id++){
      const node=add(id,0,cue.child,0,mix.leadBand,true,.65,crossfade);
      const gain=node.gain.gain;
      gain.setValueAtTime(mix.leadBand,start+cue.closeupEnd/cue.rate);
      gain.linearRampToValueAtTime(mix.band,start+(cue.closeupEnd+2.5)/cue.rate);
      gain.setValueAtTime(mix.band,start+(cue.child-.65)/cue.rate);
    }
    // The original synth canon is already phase-shifted; the real takes are not.
    add(8,cue.response,cue.child,cue.response%20,mix.guide,true,.65);
    mix.answers.forEach((level,i)=>{
      const from=cue.response+i*5;
      add('Track'+(2+i),from,cue.child,0,level,true,.65);
      if(i===2)add('보컬5',from,cue.child,0,mix.low,true,.65);
      add(9+i,from,cue.child,from%20,mix.guide,true,.65);
    });
  }
  playCredits(duration) {
    this.stop();
    const start=this.context.currentTime+.04;
    this.startTime=start;
    const end=start+duration;
    for(let id=1;id<=7;id++){
      const level=this.config.mix.band;
      const node=this.source(id,start,0,level);
      node.gain.gain.setValueAtTime(level,end-Math.min(2,duration/2));
      node.gain.gain.linearRampToValueAtTime(0,end);
      node.source.stop(end);
      this.showNodes.push(node);
    }
  }
  get currentTime() {return Math.max(0,this.context.currentTime-this.startTime);}
  get ended() {return this.currentTime>=this.config.roundSeconds;}
}
