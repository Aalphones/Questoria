import {DOCUMENT} from '@angular/common';
import {DestroyRef,effect,inject,untracked} from '@angular/core';
import {AudioOutputService} from '../audio-output.service';
import {GameSound,type DynamicSoundVoice} from '../game-sound.service';
import {NarrationService} from '../narration.service';
import type {PhysicsCue} from './contact-feedback';
/** One live event owns these transient voices. Cancellation also invalidates pending buffer decodes. */
export class PhysicsAudio {
  private readonly sound=inject(GameSound);
  private readonly document=inject(DOCUMENT);
  private readonly output=inject(AudioOutputService);
  private readonly narration=inject(NarrationService);
  private readonly voices=new Set<DynamicSoundVoice>();
  private generation=0;
  private prepared:readonly string[]=[];
  constructor(){
    effect(()=>{if(!this.output.running()||!this.narration.soundOn())untracked(()=>this.stop());else untracked(()=>this.preloadPrepared());});
    const visibility=()=>{if(this.document.hidden)this.stop();};
    this.document.addEventListener('visibilitychange',visibility);
    inject(DestroyRef).onDestroy(()=>{this.stop();this.document.removeEventListener('visibilitychange',visibility);});
  }
  prepare(urls:readonly string[]):void{this.prepared=[...new Set(urls)].slice(0,12);this.preloadPrepared();}
  private preloadPrepared():void{if(this.output.running()&&this.narration.soundOn())for(const url of this.prepared)this.sound.preload(url);}
  play(cues:readonly PhysicsCue[],url?:(cue:PhysicsCue)=>string|undefined):void{
    if(this.document.hidden||!this.output.running()||!this.narration.soundOn())return;
    for(const v of this.voices)if(v.ended)this.voices.delete(v);
    for(const cue of cues){
      const gen=this.generation,requested=performance.now();
      const valid=()=>gen===this.generation&&!this.document.hidden&&performance.now()-requested<250;
      void this.sound.physicsVoice(cue,url?.(cue),valid).then(v=>{
        if(!v)return;
        if(!valid()){v.stop();return;}
        while(this.voices.size>=4){const oldest=this.voices.values().next().value;if(!oldest)break;oldest.stop();this.voices.delete(oldest);}
        this.voices.add(v);
      }).catch(()=>undefined);
    }
  }
  stop():void{this.generation++;for(const voice of this.voices)voice.stop();this.voices.clear();}
}
