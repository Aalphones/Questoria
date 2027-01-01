import { DestroyRef, Injectable, NgZone, inject, signal } from '@angular/core';
import { setHapticTouch } from './haptics';

export type InputMode = 'touch' | 'keyboard' | 'gamepad';
export type InputDevice = 'touch' | 'mouse' | 'keyboard' | 'gamepad';
export function standardGamepad(pads: ArrayLike<Gamepad | null>): Gamepad | null {
  return Array.from(pads).find(pad => pad?.connected && pad.mapping === 'standard') ?? null;
}
function readGamepads(): Gamepad[] {
  try {
    return typeof navigator !== 'undefined' && navigator.getGamepads
      ? Array.from(navigator.getGamepads()).filter((pad):pad is Gamepad=>!!pad?.connected&&pad.mapping==='standard') : [];
  } catch { return []; }
}
export function gamepadActivity(pad: Gamepad): string {
  return [...pad.buttons.map(button => button.pressed || Number(button.value??0)>.55 ? 1 : 0),
    ...pad.axes.map(axis => axis > 0.55 ? 1 : axis < -0.55 ? -1 : 0)].join(',');
}
const identity=(pad:Gamepad):string=>`${pad.index}:${pad.id}`;
/** Touch-first webviews can report an unknown primary pointer before the first event.
 * A hybrid desktop with a fine pointer still starts in mouse/keyboard mode. */
export function startsInTouchMode(coarse:boolean,fine:boolean,hoverNone:boolean,anyCoarse:boolean,touchPoints:number):boolean {
  return coarse || (!fine && touchPoints > 0 && (hoverNone || anyCoarse));
}
function isEditing(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"]');
}
@Injectable({ providedIn: 'root' })
export class InputModeService {
  private readonly coarse = typeof matchMedia !== 'undefined' && startsInTouchMode(
    matchMedia('(pointer: coarse)').matches,
    matchMedia('(any-pointer: fine)').matches,
    matchMedia('(hover: none)').matches,
    matchMedia('(any-pointer: coarse)').matches,
    typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints ?? 0,
  );
  private readonly modeState = signal<InputMode>(this.coarse ? 'touch' : 'keyboard');
  readonly mode = this.modeState.asReadonly();
  private readonly deviceState = signal<InputDevice>(this.coarse ? 'touch' : 'mouse');
  readonly device = this.deviceState.asReadonly();
  private readonly connectionState=signal(false);
  readonly controllerConnected=this.connectionState.asReadonly();
  private readonly forceTouch = signal(false);
  readonly touchOverride = this.forceTouch.asReadonly();
  private previous: InputDevice = this.device();
  private active:string|null=null;
  private activities=new Map<string,string>();
  private focused=true;
  private frame = 0;
  private idlePoll?: ReturnType<typeof setTimeout>;
  constructor() {
    const destroy = inject(DestroyRef);
    const zone = inject(NgZone);
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true } as const;
    zone.runOutsideAngular(() => {
      window.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' || event.pointerType === 'pen') this.select('touch');
        else if(event.pointerType==='mouse')this.select('mouse');
      }, options);
      window.addEventListener('keydown', event => {
        if (!event.isComposing && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !isEditing(event.target) &&
          !['Shift','Control','Alt','Meta'].includes(event.key)) this.select('keyboard');
      }, options);
      // Touch and mouse games do not need a standing animation-frame gamepad
      // scan when no standard controller exists. Native connection events wake
      // immediately; a slow fallback also discovers pads on older browsers.
      const cancelPoll = (): void => {
        if (this.frame) cancelAnimationFrame(this.frame);
        this.frame = 0;
        clearTimeout(this.idlePoll);
        this.idlePoll = undefined;
      };
      const schedule = (): void => {
        if (document.hidden || !this.focused || typeof navigator.getGamepads !== 'function') return;
        if (this.controllerConnected()) this.frame = requestAnimationFrame(tick);
        else this.idlePoll = setTimeout(tick, 250);
      };
      const tick = (): void => {
        this.frame = 0;
        this.idlePoll = undefined;
        if (document.hidden || !this.focused) return;
        this.poll();
        schedule();
      };
      const wake = (capture = false): void => {
        cancelPoll();
        this.poll(capture);
        schedule();
      };
      window.addEventListener('gamepadconnected', () => wake(), options);
      window.addEventListener('gamepaddisconnected', () => wake(), options);
      window.addEventListener('blur',()=>{this.focused=false;wake(true);},options);
      window.addEventListener('focus',()=>{this.focused=true;wake(true);},options);
      document.addEventListener('visibilitychange',()=>wake(true),options);
      wake();
    });
    destroy.onDestroy(() => {
      listeners.abort();
      cancelAnimationFrame(this.frame);
      clearTimeout(this.idlePoll);
    });
  }
  showTouchControls(gamepadSupported = true): boolean {
    return this.forceTouch() || this.mode() === 'touch' || (this.mode() === 'gamepad' && !gamepadSupported);
  }
  toggleTouchControls(): void {this.forceTouch.set(!this.forceTouch());}
  gamepad(): Gamepad | null {
    if(!this.focused||document.hidden)return null;
    return readGamepads().find(pad=>identity(pad)===this.active)??null;
  }
  private select(device: InputDevice): void {
    setHapticTouch(device==='touch');
    if(device!=='gamepad')this.previous=device;
    this.deviceState.set(device);
    this.modeState.set(device==='mouse'?'keyboard':device);
  }
  private poll(capture=false): void {
    const pads=readGamepads(),mapped=new Map(pads.map(p=>[identity(p),gamepadActivity(p)]));
    this.connectionState.set(pads.length>0);
    if(!pads.length){if(this.active&&this.mode()==='gamepad')this.select(this.previous);this.active=null;this.activities=mapped;return;}
    if(capture||document.hidden||!this.focused){this.activities=mapped;return;}
    if(!this.active||!mapped.has(this.active)){
      const first=pads[0]; const initial=!this.active;this.active=identity(first);
      if(initial)this.select('gamepad');
    }
    for(const [key,activity] of mapped){
      const previous=this.activities.get(key);
      if(previous!==undefined&&activity.split(',').some((value,index)=>value!=='0'&&value!==previous.split(',')[index])){
        this.active=key;this.select('gamepad');break;
      }
    }
    this.activities=mapped;
  }
}
export { pulseHaptic } from './haptics';
