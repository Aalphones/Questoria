import { inject } from '@angular/core';
import { InputModeService } from '../../services/input-mode.service';
import { pulseHaptic } from '../../services/haptics';

/** Per explicit player action only, never on a preview, held input or simulation frame. */
export function learningHaptic():(duration?:number)=>void{
  const input=inject(InputModeService);
  return (duration=12):void=>pulseHaptic(duration,input.mode()==='gamepad'?input.gamepad():undefined);
}
