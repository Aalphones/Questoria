import { DestroyRef, Injectable, NgZone, inject, signal } from '@angular/core';

export type InputMode = 'touch' | 'keyboard' | 'gamepad';

/** Standard mapping is required: unidentified hardware cannot safely replace touch controls. */
export function standardGamepad(pads: ArrayLike<Gamepad | null>): Gamepad | null {
  return Array.from(pads).find(pad => pad?.connected && pad.mapping === 'standard') ?? null;
}

function readGamepads(): Gamepad | null {
  try {
    return typeof navigator !== 'undefined' && navigator.getGamepads
      ? standardGamepad(navigator.getGamepads()) : null;
  } catch { return null; }
}

/** Ignore resting stick noise. A new direction/button edge changes input mode, not a held button. */
export function gamepadActivity(pad: Gamepad): string {
  return [...pad.buttons.map(button => button.pressed ? 1 : 0),
    ...pad.axes.map(axis => axis > 0.55 ? 1 : axis < -0.55 ? -1 : 0)].join(',');
}

function isEditing(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"]');
}

@Injectable({ providedIn: 'root' })
export class InputModeService {
  private readonly coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  private readonly modeState = signal<InputMode>(this.coarse ? 'touch' : 'keyboard');
  readonly mode = this.modeState.asReadonly();
  private readonly forceTouch = signal(false);
  readonly touchOverride = this.forceTouch.asReadonly();
  private previous: InputMode = this.coarse ? 'touch' : 'keyboard';
  private connectedIndex: number | null = null;
  private activity = '';
  private frame = 0;

  constructor() {
    const destroy = inject(DestroyRef);
    const zone = inject(NgZone);
    const listeners = new AbortController();
    const options = { signal: listeners.signal, capture: true } as const;
    zone.runOutsideAngular(() => {
      window.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' || event.pointerType === 'pen') this.select('touch');
      }, options);
      window.addEventListener('keydown', event => {
        if (!event.isComposing && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !isEditing(event.target) &&
          !['Tab','Shift','Control','Alt','Meta'].includes(event.key)) this.select('keyboard');
      }, options);
      window.addEventListener('gamepadconnected', () => this.poll(), options);
      window.addEventListener('gamepaddisconnected', () => this.poll(), options);
      const tick = (): void => {
        if (!document.hidden) this.poll();
        this.frame = requestAnimationFrame(tick);
      };
      this.poll();
      this.frame = requestAnimationFrame(tick);
    });
    destroy.onDestroy(() => {
      listeners.abort();
      cancelAnimationFrame(this.frame);
    });
  }

  /** Only call from controls with a complete keyboard alternative. */
  showTouchControls(gamepadSupported = true): boolean {
    return this.forceTouch() || this.mode() === 'touch' ||
      (this.mode() === 'gamepad' && !gamepadSupported);
  }

  /** Accessible escape hatch for desktop mouse, unusual hardware, or player preference. */
  toggleTouchControls(): void {
    this.forceTouch.set(!this.forceTouch());
  }

  /** Each simulation tick can read the real standard pad without change detection. */
  gamepad(): Gamepad | null {
    return readGamepads();
  }

  private select(mode: InputMode): void {
    if (mode !== 'gamepad') this.previous = mode;
    if (this.modeState() !== mode) this.modeState.set(mode);
  }

  private poll(): void {
    const pad = readGamepads();
    if (!pad) {
      if (this.connectedIndex !== null && this.modeState() === 'gamepad') this.select(this.previous);
      this.connectedIndex = null;
      this.activity = '';
      return;
    }
    const activity = gamepadActivity(pad);
    if (pad.index !== this.connectedIndex) {
      this.connectedIndex = pad.index;
      this.select('gamepad');
    } else if (activity.split(',').some((value, index) => value !== '0' && value !== this.activity.split(',')[index])) {
      this.select('gamepad');
    }
    this.activity = activity;
  }
}

export { pulseHaptic } from './haptics';
