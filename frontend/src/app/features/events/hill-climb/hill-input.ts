import {padButton} from '../action-pad';
import type {HillInput} from './hill.rules';
/** All modalities map to the same three existing replayable controls. */
export function readHillControls(keys:ReadonlySet<string>,pedals:HillInput,autoGas:boolean,pad:Gamepad|null):HillInput{
  const key=(...codes:string[])=>codes.some(c=>keys.has(c));
  const brake=pedals.brake||key('ArrowDown','ArrowLeft','KeyS','KeyA')||padButton(pad,6);
  return {gas:!brake&&(autoGas||pedals.gas||key('ArrowRight','ArrowUp','KeyD','KeyW')||padButton(pad,7)||padButton(pad,0)),
    brake,nitro:pedals.nitro||key('Space','ShiftLeft','ShiftRight')||padButton(pad,1)};
}
