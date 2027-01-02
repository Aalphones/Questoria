import {effect,inject,untracked} from '@angular/core';
import {AudioOutputService} from '../../services/audio-output.service';
import {GameSound,type DynamicSoundVoice} from '../../services/game-sound.service';
import {NarrationService} from '../../services/narration.service';

/** Loop authored environmental SFX on the shared, voice-ducked game bus.
 * Permission/gesture, pause and component lifetime remain authoritative. */
export function actionAmbience(url:()=>string|null,active:()=>boolean):void {
  const output=inject(AudioOutputService),sound=inject(GameSound),narration=inject(NarrationService);
  effect(onCleanup=>{
    const src=url(),playing=active(),context=output.running(),enabled=narration.soundOn();
    if(!src||!playing||!context||!enabled)return;
    let valid=true,voice:DynamicSoundVoice|null=null;
    onCleanup(()=>{valid=false;voice?.stop();});
    untracked(()=>void sound.dynamicVoice(src,true,1,.28,()=>valid).then(result=>{
      if(!valid)result?.stop();else voice=result;
    }));
  });
}
