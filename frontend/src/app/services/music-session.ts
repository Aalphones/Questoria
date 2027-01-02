/** Scoped instrumental mixer using the existing shared AudioOutput/GameSound bus.
 * No generated notes or loops: every source is an authorized authored sample. */
export type MusicLane = 'keys' | 'beat' | 'scratch';
export interface BeatPattern { readonly bpm: number; readonly lanes: readonly { readonly url: string; readonly hits: readonly number[] }[]; }
const limits: Record<MusicLane, number> = {keys:16, beat:12, scratch:2};
const levels: Record<MusicLane, number> = {keys:.22, beat:.20, scratch:.24};
const clamp = (n:number,min:number,max:number):number => Math.max(min,Math.min(max,n));

export const MUSIC_RECORDING_MIME = 'audio/webm;codecs=opus';
export const MUSIC_RECORDING_MAX_BYTES = 2 * 1024 * 1024;
export const MUSIC_RECORDING_MAX_MS = 90_000;
interface MixerCapture {
  recorder:MediaRecorder;
  destination:MediaStreamAudioDestinationNode;
  chunks:Blob[];
  bytes:number;
  cancelled:boolean;
  completed:boolean;
  timer?:ReturnType<typeof setTimeout>;
  resolve:(blob:Blob|null)=>void;
  onFinished?:(blob:Blob|null)=>void;
}

export class MusicSession {
  private readonly bus:GainNode;
  private readonly compressor:DynamicsCompressorNode;
  private readonly voices=new Map<AudioBufferSourceNode,{lane:MusicLane;gain:GainNode}>();
  private readonly loaded=new Map<string,AudioBuffer>();
  private readonly pending=new Map<string,Promise<AudioBuffer|null>>();
  private readonly reversed=new Map<AudioBuffer,AudioBuffer>();
  private beatTimer:ReturnType<typeof setInterval>|undefined;
  private beatToken=0;
  private beat:BeatPattern|null=null;
  private step=0;
  private next=0;
  private tempo=100;
  private lastScratch=-Infinity;
  private scratchOffset=0;
  private scratchGeneration=0;
  private closed=false;
  private capture:MixerCapture|null=null;
  private lastCapture:Promise<Blob|null>=Promise.resolve(null);
  get recording():boolean{return this.capture?.recorder.state==='recording';}
  recordingAvailable():boolean {
    return this.active&&typeof MediaRecorder!=='undefined'&&typeof this.context.createMediaStreamDestination==='function'
      &&typeof MediaRecorder.isTypeSupported==='function'&&MediaRecorder.isTypeSupported(MUSIC_RECORDING_MIME);
  }
  /** Capture the post-mixer compressor only; never request microphone access
   * or include global narration/music, and do not route playback into it. */
  startRecording(onFinished?:(blob:Blob|null)=>void):boolean {
    if(!this.recordingAvailable()||!this.canPlay()||this.capture)return false;
    let destination:MediaStreamAudioDestinationNode|undefined;
    try{
      destination=this.context.createMediaStreamDestination();
      const recorder=new MediaRecorder(destination.stream,{mimeType:MUSIC_RECORDING_MIME,audioBitsPerSecond:96_000});
      let resolve!:(blob:Blob|null)=>void;
      this.lastCapture=new Promise(r=>resolve=r);
      const capture:MixerCapture={recorder,destination,chunks:[],bytes:0,cancelled:false,completed:false,resolve,onFinished};
      this.capture=capture;
      recorder.ondataavailable=event=>{
        if(capture.completed||capture.cancelled||!event.data.size)return;
        capture.bytes+=event.data.size;
        if(capture.bytes>MUSIC_RECORDING_MAX_BYTES){this.cancelRecording();return;}
        capture.chunks.push(event.data);
      };
      recorder.onstop=()=>this.completeRecording(capture);
      recorder.onerror=()=>{capture.cancelled=true;this.completeRecording(capture);};
      this.compressor.connect(destination);
      recorder.start(250);
      capture.timer=setTimeout(()=>{if(this.capture===capture)void this.finishRecording();},MUSIC_RECORDING_MAX_MS);
      return true;
    }catch{
      if(this.capture){this.capture.cancelled=true;this.completeRecording(this.capture);}
      else if(destination){for(const track of destination.stream.getTracks())track.stop();}
      return false;
    }
  }
  finishRecording():Promise<Blob|null>{
    const c=this.capture;
    if(c?.recorder.state==='recording'){clearTimeout(c.timer);try{c.recorder.stop();}catch{c.cancelled=true;this.completeRecording(c);}}
    return this.lastCapture;
  }
  cancelRecording():void{
    const c=this.capture;if(!c)return;
    c.cancelled=true;clearTimeout(c.timer);
    try{if(c.recorder.state!=='inactive')c.recorder.stop();}catch{/* disconnect below */}
    this.completeRecording(c);
  }
  private completeRecording(c:MixerCapture):void{
    if(c.completed)return;c.completed=true;clearTimeout(c.timer);
    c.recorder.ondataavailable=null;c.recorder.onstop=null;c.recorder.onerror=null;
    try{this.compressor.disconnect(c.destination);}catch{/* already disconnected */}
    for(const track of c.destination.stream.getTracks())track.stop();
    const blob=!c.cancelled&&c.bytes>0&&c.bytes<=MUSIC_RECORDING_MAX_BYTES?new Blob(c.chunks,{type:MUSIC_RECORDING_MIME}):null;
    c.chunks=[];if(this.capture===c)this.capture=null;c.resolve(blob);c.onFinished?.(blob);
  }

  get active():boolean{return !this.closed;}
  constructor(private readonly context:AudioContext, output:AudioNode, private readonly load:(url:string)=>Promise<AudioBuffer|null>, private readonly allowed:()=>boolean, private readonly onClose:()=>void){
    this.bus=context.createGain();this.bus.gain.value=.65;
    this.compressor=context.createDynamicsCompressor();this.compressor.threshold.value=-10;this.compressor.knee.value=6;this.compressor.ratio.value=12;this.compressor.attack.value=.003;this.compressor.release.value=.12;
    this.bus.connect(this.compressor);this.compressor.connect(output);
  }
  setVolume(value:number):void{if(this.active&&Number.isFinite(value))this.bus.gain.setTargetAtTime(.65*clamp(value,0,100)/100,this.context.currentTime,.018);}
  setTempo(bpm:number):void{if(Number.isFinite(bpm))this.tempo=clamp(bpm,60,180);}
  prepare(urls:readonly string[]):void{for(const url of new Set(urls))void this.buffer(url);}
  private buffer(url:string):Promise<AudioBuffer|null>{
    if(this.closed)return Promise.resolve(null);
    const cached=this.loaded.get(url);if(cached)return Promise.resolve(cached);
    const pending=this.pending.get(url);if(pending)return pending;
    const job=this.load(url).then(b=>{
      if(!this.active||!b||b.duration<=0||b.duration>6||b.numberOfChannels>2||b.length*b.numberOfChannels>600000)return null;
      this.loaded.set(url,b);return b;
    }).catch(()=>null).finally(()=>this.pending.delete(url));
    this.pending.set(url,job);return job;
  }
  private release(source:AudioBufferSourceNode,stop:boolean):void{
    const voice=this.voices.get(source);if(!voice)return;
    this.voices.delete(source);
    if(stop){try{source.stop();}catch{/* already ended */}}
    source.disconnect();voice.gain.disconnect();
  }
  private stopLane(lane:MusicLane):void{for(const [source,voice] of this.voices)if(voice.lane===lane)this.release(source,true);}
  private canPlay():boolean{return this.active&&this.allowed()&&this.context.state==='running';}
  private play(b:AudioBuffer,lane:MusicLane,when:number,rate=1,offset=0,duration?:number):AudioBufferSourceNode|null{
    if(!this.canPlay())return null;
    const same=[...this.voices].filter(([,v])=>v.lane===lane);
    for(const [old] of same.slice(0,Math.max(0,same.length-limits[lane]+1)))this.release(old,true);
    const start=Math.max(this.context.currentTime,when),length=Math.min(duration??b.duration,b.duration-offset);
    if(length<=0)return null;
    const source=this.context.createBufferSource(),gain=this.context.createGain();
    source.buffer=b;source.playbackRate.value=rate;
    // Short ramps avoid a click when a scratch grain or note tail ends.
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(levels[lane],start+Math.min(.008,length/rate/3));
    gain.gain.setValueAtTime(levels[lane],start+Math.max(Math.min(.008,length/rate/3),length/rate-.025));
    gain.gain.linearRampToValueAtTime(0,start+length/rate);
    source.connect(gain);gain.connect(this.bus);this.voices.set(source,{lane,gain});
    source.addEventListener('ended',()=>this.release(source,false),{once:true});
    try{source.start(start,offset,length);return source;}catch{this.release(source,false);return null;}
  }
  note(url:string,semitones=0): (cancel?:boolean)=>void {
    const rate=2**(clamp(semitones,-12,12)/12);
    const requested=this.context.currentTime;
    let source:AudioBufferSourceNode|null=null,released=false,cancelled=false,start=0;
    void this.buffer(url).then(b=>{
      if(!b||cancelled||!this.canPlay()||this.context.currentTime-requested>.3)return;
      start=this.context.currentTime;
      source=this.play(b,'keys',start,rate,0,Math.min(released?.12*rate:6,b.duration));
    });
    return (cancel=false)=>{
      if(cancelled)return;
      released=true;cancelled=cancel;
      if(!source)return;
      if(cancel){this.release(source,true);return;}
      const voice=this.voices.get(source);if(!voice)return;
      const end=Math.max(start+.075,this.context.currentTime+.01);
      voice.gain.gain.cancelScheduledValues(end);
      voice.gain.gain.setTargetAtTime(0,end,.012);
      try{source.stop(end+.05);}catch{/* sample already finished */}
    };
  }
  async startBeat(pattern:BeatPattern):Promise<boolean>{
    this.stopBeat();const token=this.beatToken;this.tempo=clamp(pattern.bpm,60,180);
    const buffers=await Promise.all(pattern.lanes.map(lane=>this.buffer(lane.url)));
    if(!this.canPlay()||token!==this.beatToken||buffers.some(b=>!b))return false;
    this.beat=pattern;this.step=0;this.next=this.context.currentTime+.035;
    this.schedule();this.beatTimer=setInterval(()=>this.schedule(),25);return true;
  }
  private schedule():void{
    if(!this.canPlay()||!this.beat){this.stopBeat();return;}
    const now=this.context.currentTime;
    // Never replay a backlog after a delayed browser timer or suspended tab.
    if(this.next<now-.10){this.next=now+.025;}
    let scheduled=0;
    while(this.next<now+.12&&scheduled++<8){
      for(const lane of this.beat.lanes){
        const b=this.loaded.get(lane.url);
        if(b&&lane.hits.includes(this.step))this.play(b,'beat',this.next,1,0,Math.min(2,b.duration));
      }
      this.next+=60/this.tempo/4;this.step=(this.step+1)%16;
    }
  }
  stopBeat():void{this.beatToken++;clearInterval(this.beatTimer);this.beatTimer=undefined;this.beat=null;this.stopLane('beat');}
  scratch(url:string,delta:number,milliseconds:number):void{
    if(!Number.isFinite(delta)||!Number.isFinite(milliseconds)||Math.abs(delta)<.5||milliseconds<=0||!this.canPlay())return;
    const now=this.context.currentTime;if(now-this.lastScratch<.045)return;this.lastScratch=now;
    const token=this.scratchGeneration;
    const backwards=delta<0,rate=clamp(Math.abs(delta)/milliseconds*2,.5,2.5);
    void this.buffer(url).then(original=>{
      if(!original||!this.canPlay()||token!==this.scratchGeneration||this.context.currentTime-now>.20)return;
      const b=backwards?this.reverse(original):original;
      const grain=Math.min(.14*rate,b.duration);
      this.scratchOffset=(this.scratchOffset+delta*.007+original.duration*100)%original.duration;
      const offset=clamp(backwards?b.duration-this.scratchOffset-grain:this.scratchOffset,0,Math.max(0,b.duration-grain));
      this.play(b,'scratch',this.context.currentTime,rate,offset,grain);
    });
  }
  private reverse(buffer:AudioBuffer):AudioBuffer{
    const cached=this.reversed.get(buffer);if(cached)return cached;
    const reversed=this.context.createBuffer(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
    for(let i=0;i<buffer.numberOfChannels;i++){
      const input=buffer.getChannelData(i),output=reversed.getChannelData(i);
      for(let j=0;j<input.length;j++)output[j]=input[input.length-1-j];
    }
    this.reversed.set(buffer,reversed);return reversed;
  }
  stopScratch():void{this.scratchGeneration++;this.stopLane('scratch');this.lastScratch=-Infinity;}
  stop():void{
    if(this.closed)return;this.cancelRecording();this.closed=true;this.stopBeat();this.stopScratch();
    for(const source of [...this.voices.keys()])this.release(source,true);
    this.bus.disconnect();this.compressor.disconnect();this.loaded.clear();this.pending.clear();this.reversed.clear();this.onClose();
  }
}
