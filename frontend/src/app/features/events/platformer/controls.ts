import {ActionPad} from '../action-pad';
import {FloatingStick} from '../floating-stick';
import { pulseHaptic } from '../../../services/haptics';
import { Direction, PlatformerInput } from './physics';

type Action = 'left' | 'right' | 'jump' | 'context';

const ACTION_BY_KEY: ReadonlyMap<string, Action> = new Map<string, Action>([
  ['ArrowLeft', 'left'],
  ['KeyA', 'left'],
  ['ArrowRight', 'right'],
  ['KeyD', 'right'],
  ['Space', 'jump'],
  ['ArrowUp', 'jump'],
  ['KeyW', 'jump'],
  ['KeyE', 'context'],
]);

const PAUSE_KEY = 'Escape';

export interface AssistedRun {
  readonly enabled: boolean;
  readonly direction: Direction;
  readonly lastDirection: -1 | 1;
}

export const CLASSIC_RUN: AssistedRun = { enabled: false, direction: 0, lastDirection: 1 };

export interface ControlSurfaces {
  /** Links und rechts in einer Fläche: der Daumen rutscht hinüber, ohne abzusetzen. */
  readonly run: HTMLElement;
  readonly jump: HTMLElement;
  readonly context?: HTMLElement;
  readonly stage?: HTMLElement;
}

export interface ControlHandlers {
  /** Nur solange das zutrifft, gehören die Tasten dem Spiel. */
  readonly isPlaying: () => boolean;
  /** While the first images load, remember physically held movement keys only. */
  readonly isPreparing?: () => boolean;
  /** Escape, oder die Eingabe wurde dem Spiel weggenommen. */
  readonly pauseRequested: () => void;
  readonly touchDetected: () => void;
  readonly keyboardDetected: () => void;
  /** Jede echte Geste: erst danach darf der Browser Ton ausgeben. */
  readonly gestureMade: () => void;
  readonly assistChanged?: (state: AssistedRun) => void;
  readonly heroScreenX?: () => number;
}

/**
 * Tastatur und Finger auf einen Nenner gebracht. Jede gedrückte Taste und jeder Finger ist
 * eine eigene Quelle — Laufen und Springen gehen dadurch gleichzeitig, und beim Loslassen
 * einer Quelle bleibt die andere gültig.
 */
export class PlatformerControls {
  /** Quelle → Aktion in der Reihenfolge des Drückens. */
  private readonly held = new Map<string, Action>();
  /** Ein Tipp, der zwischen zwei Rechenschritten beginnt und endet, geht nicht verloren. */
  private readonly unreadJumps = new Set<string>();
  private readonly unreadContexts = new Set<string>();
  private readonly pointers = new Map<number, HTMLElement>();
  private readonly stick = new FloatingStick();
  private surfaces: ControlSurfaces | null = null;
  private assisted: AssistedRun = CLASSIC_RUN;
  private readonly padGate=new ActionPad();
  private padHeld: readonly boolean[] = [];
  private fingerMode = false;
  private stagePointer: {id:number; x:number; y:number; fingerX:number; jumpY:number; time:number; height:number; jumped:boolean} | null = null;

  constructor(private readonly handlers: ControlHandlers) {}

  /** Hängt alle Zuhörer ein und liefert die Funktion, die sie wieder löst. */
  attach(surfaces: ControlSurfaces): () => void {
    const listeners = new AbortController();
    const options: AddEventListenerOptions = { signal: listeners.signal };

    this.surfaces = surfaces;

    window.addEventListener('keydown', this.onKeyDown, options);
    window.addEventListener('keyup', this.onKeyUp, options);
    window.addEventListener('blur', this.interrupt, options);
    window.addEventListener('pointerdown', this.onAnyPointerDown, options);
    window.addEventListener('pointerup', this.onPointerUp, options);
    window.addEventListener('pointercancel', this.onPointerCancel, options);
    document.addEventListener('visibilitychange', this.onVisibilityChange, options);

    for (const surface of [surfaces.run, surfaces.jump, ...(surfaces.context ? [surfaces.context] : [])]) {
      const actionAt = (event: PointerEvent): Action => {
        if (surface === surfaces.jump) {
          return 'jump';
        }
        if (surface === surfaces.context) {
          return 'context';
        }

        return runActionAt(surface, event.clientX, this.held.get(pointerSource(event)));
      };

      surface.addEventListener(
        'pointerdown',
        (event: PointerEvent) => {
          if (!this.handlers.isPlaying() || event.button !== 0 || this.pointers.has(event.pointerId)) return;
          if(surface===surfaces.run&&!this.stick.begin(surface,event))return;
          event.preventDefault();
          this.pointers.set(event.pointerId, surface);
          // Nicht alle Mobilbrowser können in derselben Situation Capture übernehmen.
          // Window-Pointerup bleibt in diesem Fall der sichere Rückweg.
          try { surface.setPointerCapture(event.pointerId); } catch { /* release via window */ }
          if(surface!==surfaces.run)this.press(pointerSource(event), actionAt(event));
          if (event.pointerType !== 'mouse') pulseHaptic();
        },
        options,
      );
      surface.addEventListener(
        'pointermove',
        (event: PointerEvent) => {
          if(this.pointers.get(event.pointerId)!==surface)return;
          if(surface===surfaces.run)this.stick.move(surface,event);
          else this.slide(pointerSource(event),actionAt(event));
        },
        options,
      );
      surface.addEventListener(
        'pointerup',
        (event: PointerEvent) => this.releasePointer(event.pointerId, false),
        options,
      );
      surface.addEventListener('pointercancel', this.onPointerCancel, options);
      surface.addEventListener('lostpointercapture', this.onPointerCancel, options);
      // Langes Halten ruft auf dem Telefon sonst ein Menü auf und bricht den Zeiger ab.
      surface.addEventListener(
        'contextmenu',
        (event: MouseEvent) => event.preventDefault(),
        options,
      );
    }

    if (surfaces.stage) {
      surfaces.stage.addEventListener('pointerdown',this.stageDown,options);
      window.addEventListener('pointermove',this.stageMove,options);
      surfaces.stage.addEventListener('lostpointercapture',this.onPointerCancel,options);
      surfaces.stage.addEventListener('contextmenu',(event)=>event.preventDefault(),options);
    }

    return () => {
      listeners.abort();
      this.releaseAll();
    };
  }

  /** Die Eingabe für den nächsten Rechenschritt. */
  read(): PlatformerInput {
    const actions = [...this.held.values()];
    const isJumpHeld = this.unreadJumps.size > 0 || actions.includes('jump');
    const contextHeld = actions.includes('context');
    const contextPressed = this.unreadContexts.size > 0;

    this.unreadJumps.clear();
    this.unreadContexts.clear();

    const manual = runDirection(actions);
    if(this.stick.activeId!==null&&!this.assisted.enabled&&manual===0){
      const {x,y}=this.stick.axes();
      const direction:Direction=x<-.05?-1:x>.05?1:0;
      return {run:direction,runStrength:Math.abs(x),aimX:x,aimY:y,downHeld:y>.45,isJumpHeld,contextHeld,contextPressed};
    }
    if (this.fingerMode && this.stagePointer && manual === 0 && this.surfaces?.stage) {
      const bounds = this.surfaces.stage.getBoundingClientRect();
      const heroX = this.handlers.heroScreenX?.() ?? bounds.left + bounds.width/2;
      const follow = fingerDrive(this.stagePointer.fingerX - heroX, bounds.width);
      return { run: follow.direction, runStrength: follow.strength, isJumpHeld, contextHeld, contextPressed };
    }
    return { run: this.assisted.enabled ? this.assisted.direction : manual, isJumpHeld, contextHeld, contextPressed };
  }

  /** Standard controller: stick/D-pad, A jump, down stops assisted run, Start pauses. */
  updateGamepad(pad: Gamepad | null, active = true): void {
    const names = ['left', 'right', 'jump', 'stop', 'pause', 'context'] as const;
    const sample=this.padGate.read(pad,active);
    if(sample.lost){this.interrupt();return;}
    pad=sample.pad;
    if(!pad){
      if(this.padHeld.some(Boolean))this.stopAssistedRun();
      this.padHeld=[];
      for(const name of names){const source='pad-'+name;if(this.held.has(source))this.release(source);this.unreadJumps.delete(source);this.unreadContexts.delete(source);}
      return;
    }
    const pressed = (i: number): boolean => pad?.buttons[i]?.pressed ?? false;
    const axis = pad.axes[0] ?? 0;
    const keys = [axis < -0.5 || pressed(14), axis > 0.5 || pressed(15), pressed(0),
      (pad.axes[1] ?? 0) > 0.5 || pressed(13), pressed(9), pressed(2)];
    const previous = this.padHeld;
    this.padHeld = keys;
    for (let i = 0; i < names.length; i++) {
      const source = 'pad-' + names[i];
      if (!keys[i]) { if (this.held.has(source)) this.release(source); continue; }
      if (previous[i]) continue;
      if (i === 4) { this.interrupt(); return; }
      if (i === 3) { this.stopAssistedRun(); continue; }
      this.press(source, names[i] as Action);
      pulseHaptic(12, pad);
    }
  }

  releaseAll(): void {
    this.padGate.reset();
    this.padHeld = [];
    this.releaseStage(true);
    const pointers = [...this.pointers];
    this.pointers.clear();
    this.held.clear();
    this.unreadJumps.clear();
    this.unreadContexts.clear();
    for (const [pointerId, surface] of pointers) {
      this.stick.end(surface,pointerId);
      if(surface.hasPointerCapture(pointerId)) { try { surface.releasePointerCapture(pointerId); } catch { /* already released */ } }
    }
    this.stopAssistedRun();
    this.showHeld();
  }

  setFingerMode(enabled: boolean, resetInputs = true): void {
    if (this.fingerMode === enabled) return;
    // Automatic device detection follows the very input that triggered it. Do
    // not erase that fresh key, controller action or captured pointer. Explicit
    // mode changes still release every source.
    if (resetInputs) this.releaseAll();
    if (enabled && this.assisted.enabled) this.setAssistedMode(false);
    this.fingerMode = enabled;
  }

  /** Ein bewusst gewählter Modus, nie eine automatische Eingabe ohne Zustimmung. */
  setAssistedMode(enabled: boolean): void {
    if (enabled === this.assisted.enabled) return;
    this.releaseAll();
    if (enabled) this.fingerMode = false;
    this.assisted = {
      enabled,
      direction: enabled && this.handlers.isPlaying() ? 1 : 0,
      lastDirection: 1,
    };
    this.handlers.assistChanged?.(this.assisted);
  }

  reverseAssistedRun(): void {
    if (!this.assisted.enabled) return;
    this.setAutoDirection(this.assisted.lastDirection === 1 ? -1 : 1);
  }

  toggleAssistedRun(): void {
    if (!this.assisted.enabled) return;
    this.setAutoDirection(this.assisted.direction === 0 ? this.assisted.lastDirection : 0);
  }

  /** Vor Menü, Fragebereich und Sturz stehen bleiben; Fortsetzen stets durch den Spieler. */
  stopAssistedRun(): void {
    if (this.assisted.enabled) this.setAutoDirection(0);
  }

  private setAutoDirection(direction: Direction): void {
    if (!this.assisted.enabled || this.assisted.direction === direction ||
        (direction !== 0 && !this.handlers.isPlaying())) return;
    this.assisted = { enabled: true, direction,
      lastDirection: direction === 0 ? this.assisted.lastDirection : direction };
    this.handlers.assistChanged?.(this.assisted);
  }

  private press(source: string, action: Action): void {
    if (this.assisted.enabled && action !== 'jump' && action !== 'context') {
      this.setAutoDirection(action === 'left' ? -1 : 1);
      return;
    }
    // Erst entfernen: die zuletzt gedrückte Richtung steht dann hinten und gewinnt.
    this.held.delete(source);
    this.held.set(source, action);

    if (action === 'jump') {
      this.unreadJumps.add(source);
    }
    if (action === 'context') {
      this.unreadContexts.add(source);
    }

    this.showHeld();
  }

  private release(source: string): void {
    this.held.delete(source);
    this.showHeld();
  }

  private releasePointer(id: number, cancelled: boolean): void {
    const surface = this.pointers.get(id);
    if (!surface) return;
    this.pointers.delete(id);
    this.stick.end(surface,id);
    const source = `pointer-${id}`;
    if (cancelled) { this.unreadJumps.delete(source); this.unreadContexts.delete(source); }
    this.release(source);
    if(surface.hasPointerCapture(id)) { try { surface.releasePointerCapture(id); } catch { /* already released */ } }
  }

  private readonly stageDown=(event:PointerEvent):void=>{
    const stage=this.surfaces?.stage;
    if(!this.handlers.isPlaying() || !stage || this.stagePointer ||
      (event.pointerType==='mouse' && !this.fingerMode && !this.assisted.enabled) ||
      event.button!==0 || this.pointers.has(event.pointerId))return;
    event.preventDefault();
    this.stagePointer={id:event.pointerId,x:event.clientX,y:event.clientY,fingerX:event.clientX,
      jumpY:event.clientY,time:event.timeStamp,height:stage.getBoundingClientRect().height,jumped:false};
    try{stage.setPointerCapture(event.pointerId);}catch{/* Window release fallback. */}
  };

  private readonly stageMove=(event:PointerEvent):void=>{
    const tracking=this.stagePointer;
    if(!tracking || tracking.id!==event.pointerId)return;
    tracking.fingerX=event.clientX;
    const source=`stage-${tracking.id}`;
    if (tracking.jumped && event.clientY-tracking.jumpY>26) {
      // Lowering the same finger releases the jump; it can swipe again.
      this.release(source);
      tracking.jumped=false;
      tracking.x=event.clientX;
      tracking.y=event.clientY;
    }
    if (!tracking.jumped && (this.fingerMode ? isFingerLift(event.clientY-tracking.y, tracking.height) : isJumpSwipe(event.clientX-tracking.x,event.clientY-tracking.y,tracking.height))) {
      tracking.jumped=true;tracking.jumpY=event.clientY;
      this.press(source,'jump');
      if(event.pointerType!=='mouse')pulseHaptic(16);
    } else if (tracking.jumped) tracking.jumpY=Math.min(tracking.jumpY,event.clientY);
  };

  private releaseStage(cancelled:boolean,event?:PointerEvent):void {
    const tracking=this.stagePointer;
    if(!tracking || (event && event.pointerId!==tracking.id))return;
    this.stagePointer=null;
    const source=`stage-${tracking.id}`;
    if(cancelled) this.unreadJumps.delete(source);
    else if(event && !tracking.jumped && this.handlers.isPlaying()) {
      // Schnelle Wischer können auf älteren Mobilgeräten nur ein Down/Up-Paar
      // liefern. Auch sie nutzen exakt denselben gepufferten Sprungeingang.
      const dx=event.clientX-tracking.x,dy=event.clientY-tracking.y;
      if((this.fingerMode ? isFingerLift(dy,tracking.height) : isJumpSwipe(dx,dy,tracking.height)) ||
          (this.assisted.enabled && Math.hypot(dx,dy)<=10 && event.timeStamp-tracking.time<=600))this.press(source,'jump');
    }
    this.release(source);
    const stage=this.surfaces?.stage;
    if(stage?.hasPointerCapture(tracking.id)) {
      try{stage.releasePointerCapture(tracking.id);}catch{/* Already released. */}
    }
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.releaseStage(false,event);
    this.releasePointer(event.pointerId,false);
    this.handlers.gestureMade();
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    // Ein abgebrochener Sprungfinger darf nicht gleichzeitig den Laufdaumen
    // löschen oder das ganze Spiel pausieren. Nur echte Fokusverluste pausieren.
    const owned=this.pointers.has(event.pointerId) || this.stagePointer?.id===event.pointerId;
    this.releaseStage(true,event);
    this.releasePointer(event.pointerId,true);
    if (owned && this.assisted.enabled) this.stopAssistedRun();
  };

  /** Meldet den Flächen über `data-held`, welcher Knopf gerade eingedrückt aussieht. */
  private showHeld(): void {
    const actions = [...this.held.values()];

    this.surfaces?.run.setAttribute('data-held', latestRunAction(actions) ?? '');
    this.surfaces?.jump.setAttribute('data-held', actions.includes('jump') ? 'jump' : '');
    this.surfaces?.context?.setAttribute('data-held', actions.includes('context') ? 'context' : '');
  }

  private slide(source: string, action: Action): void {
    const current = this.held.get(source);

    if (current !== undefined && current !== action) {
      this.press(source, action);
    }
  }

  private readonly interrupt = (): void => {
    this.releaseAll();
    this.handlers.pauseRequested();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.interrupt();
    }
  };

  private readonly onAnyPointerDown = (event: PointerEvent): void => {
    this.handlers.gestureMade();

    if (event.pointerType === 'touch') {
      this.handlers.touchDetected();
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const playing = this.handlers.isPlaying();
    const action = ACTION_BY_KEY.get(event.code);
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
        (!playing && (!this.handlers.isPreparing?.() || (action !== 'left' && action !== 'right')))) {
      return;
    }

    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input,textarea,select,[contenteditable="true"]') && event.code !== PAUSE_KEY) return;
    if(event.code==='Space'&&target instanceof HTMLButtonElement)return;

    if (event.code === PAUSE_KEY) {
      event.preventDefault();
      this.interrupt();

      return;
    }

    if (this.assisted.enabled && (event.code === 'ArrowDown' || event.code === 'KeyS')) {
      event.preventDefault();
      this.stopAssistedRun();
      return;
    }
    if (action === undefined) {
      return;
    }

    event.preventDefault();

    if (!event.repeat) {
      this.handlers.gestureMade();
      this.handlers.keyboardDetected();
      this.press(event.code, action);
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.release(event.code);
  };
}

function pointerSource(event: PointerEvent): string {
  return `pointer-${event.pointerId}`;
}

/** Hochwischen in der freien Spielszene; kleine und rein seitliche Bewegungen zählen nicht. */
export function isJumpSwipe(dx:number,dy:number,height:number):boolean {
  const threshold=Math.min(48,Math.max(22,height*.075));
  return -dy>=threshold && -dy>=Math.abs(dx)*.8;
}

/** Der Bereich um die Mitte verhindert Richtungsflattern beim gehaltenen Daumen. */
export function runActionAt(surface: Pick<HTMLElement,'getBoundingClientRect'>, clientX: number, held?: Action): 'left'|'right' {
  const bounds = surface.getBoundingClientRect();
  const center=bounds.left+bounds.width/2;
  const hysteresis=Math.min(12,bounds.width*.055);
  if ((held==='left' || held==='right') && Math.abs(clientX-center)<hysteresis) return held;
  return clientX<center?'left':'right';
}

function latestRunAction(actions: readonly Action[]): Action | undefined {
  return actions.filter((action: Action) => action === 'left' || action === 'right').at(-1);
}

function runDirection(actions: readonly Action[]): Direction {
  const latest = latestRunAction(actions);

  if (latest === undefined) {
    return 0;
  }

  if (latest === 'left') {
    return -1;
  }

  return 1;
}

/** Upward component of a continuous finger motion; diagonal movement is intentional. */
export function isFingerLift(dy:number,height:number):boolean {
  return -dy>=Math.min(42,Math.max(20,height*.055));
}

/** Relative finger-to-hero distance, normalized to the actual playable
 * width. A neutral zone prevents overshooting when the hero reaches the finger. */
export function fingerDrive(delta: number, width: number): {direction:Direction;strength:number} {
  const deadZone=Math.max(12,width*.035);
  if (!Number.isFinite(delta) || width<=0 || Math.abs(delta)<=deadZone) return {direction:0,strength:0};
  const travel=Math.max(48,width*.25);
  return {direction:delta<0?-1:1,strength:Math.min(1,Math.max(.18,(Math.abs(delta)-deadZone)/travel))};
}
