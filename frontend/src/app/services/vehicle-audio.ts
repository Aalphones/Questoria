import {DOCUMENT} from '@angular/common';
import {DestroyRef,effect,inject,untracked} from '@angular/core';
import {AudioOutputService} from './audio-output.service';
import {GameSound,type DynamicSoundVoice} from './game-sound.service';
import {MusicService} from './music.service';
import {NarrationService} from './narration.service';
import {driveSound,SILENT_DRIVING,type VehicleSoundProfile,type DrivingSoundFrame,type DrivingSoundState} from './vehicle-audio.rules';

/** An instance is owned by a single race component; never shared across routes. */
export class VehicleAudio {
  private readonly doc=inject(DOCUMENT);
  private readonly output=inject(AudioOutputService);
  private readonly narration=inject(NarrationService);
  private readonly sound=inject(GameSound);
  private readonly musicService=inject(MusicService);
  private musicId:string|null=null;
  private musicPaused=false;
  private state:DrivingSoundState={...SILENT_DRIVING};
  private motor:DynamicSoundVoice|null=null;
  private readonly shots=new Set<DynamicSoundVoice>();
  private profile:VehicleSoundProfile|undefined;
  private generation=0;
  private pending=false;
  private retryAt=0;
  private active=false;
  private readonly preloaded=new Set<string>();
  private readonly lastEvent=new Map<string,number>();
  constructor(private readonly assetUrl:(id:string)=>string){
    const hide=()=>{if(this.doc.hidden){this.stop();this.pauseMusic();}};
    this.doc.addEventListener('visibilitychange',hide);
    effect(()=>{if(!this.output.running()||!this.narration.soundOn())untracked(()=>this.stop());});
    inject(DestroyRef).onDestroy(()=>{this.stop();this.music(undefined,false);this.doc.removeEventListener('visibilitychange',hide);});
  }
  update(profile:VehicleSoundProfile|undefined,frame:DrivingSoundFrame,dt:number):void{
    if(profile!==this.profile){this.stop();this.profile=profile;}
    if(profile&&this.output.running()&&this.narration.soundOn())for(const id of [profile.loop_asset_id,profile.step_asset_id,profile.brake_asset_id,profile.landing_asset_id,profile.crash_asset_id]){
      if(!id)continue;const url=this.assetUrl(id);if(!this.preloaded.has(url)){this.preloaded.add(url);this.sound.preload(url);}
    }
    if(!profile||!frame.active||this.doc.hidden||!this.output.running()||!this.narration.soundOn()){if(this.active)this.stop();return;}
    this.active=true;
    const next=driveSound(profile.mode,this.state,frame,dt);this.state=next.state;
    if((profile.mode==='engine'||profile.mode==='rolling')&&profile.loop_asset_id){
      if(this.motor?.ended)this.motor=null;
      if(!this.motor&&!this.pending&&performance.now()>=this.retryAt){
        this.pending=true;const gen=this.generation;
        void this.sound.dynamicVoice(this.assetUrl(profile.loop_asset_id),true,this.state.rate,this.state.gain,()=>this.active&&gen===this.generation).then(voice=>{
          if(gen!==this.generation||!this.active){voice?.stop();return;}
          this.pending=false;this.motor=voice;if(!voice)this.retryAt=Infinity;
        });
      }
      this.motor?.update(this.state.rate,this.state.gain);
    }
    if(next.step&&profile.step_asset_id)this.shot(profile.step_asset_id,.9+Math.min(.25,Math.abs(frame.speed)/Math.max(1,frame.maxSpeed)*.25),Math.min(.6,.3+this.state.cadence*.035),80);
    if(next.brake&&profile.brake_asset_id)this.shot(profile.brake_asset_id,1,.42,400);
    for(const shot of this.shots)if(shot.ended)this.shots.delete(shot);
  }
  /** A race owns the existing music bus only when it has an authored track. */
  music(id:string|undefined,playing:boolean,paused=false):void{
    const next=playing?id??null:null;
    if(this.musicId!==next){
      if(this.musicId!==null)this.musicService.leaveCinematic();
      this.musicId=next;this.musicPaused=false;
      if(next)this.musicService.enterCinematic(this.assetUrl(next),.3);
    }
    if(this.musicId&&this.musicPaused!==paused){this.musicPaused=paused;this.musicService.pauseCinematic(paused);}
  }
  pauseMusic():void{if(this.musicId&&!this.musicPaused){this.musicPaused=true;this.musicService.pauseCinematic(true);}}
  finish(crash:boolean):void{
    const id=crash?this.profile?.crash_asset_id:undefined;this.stop();this.music(undefined,false);
    if(!id)return;const gen=this.generation,t=performance.now();
    void this.sound.dynamicVoice(this.assetUrl(id),false,1,.6,()=>gen===this.generation&&performance.now()-t<250&&!this.doc.hidden).then(voice=>{
      if(!voice)return;if(gen!==this.generation)voice.stop();else this.shots.add(voice);
    });
  }
  event(kind:'landing'|'crash',strength=1):void{
    const p=this.profile,id=kind==='landing'?p?.landing_asset_id:p?.crash_asset_id;
    if(id&&this.active)this.shot(id,1,Math.min(.7,.25+Math.max(0,strength)*.35),250);
  }
  stop():void{
    this.generation++;this.active=false;this.pending=false;this.retryAt=0;this.state={...SILENT_DRIVING};this.lastEvent.clear();
    this.motor?.stop();this.motor=null;
    for(const voice of this.shots)voice.stop();this.shots.clear();
  }
  private shot(id:string,rate:number,gain:number,gap:number):void{
    const t=performance.now(),gen=this.generation;
    if(t-(this.lastEvent.get(id)??-Infinity)<gap)return;this.lastEvent.set(id,t);
    void this.sound.dynamicVoice(this.assetUrl(id),false,rate,gain,()=>this.active&&gen===this.generation&&performance.now()-t<250).then(voice=>{
      if(!voice)return;if(gen!==this.generation||!this.active)voice.stop();else this.shots.add(voice);
    });
  }
}
