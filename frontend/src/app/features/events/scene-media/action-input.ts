/**
 * Gemeinsame Aktionsübersetzung und Aktionsbesitz für Dialog, Interaktion,
 * Fokusnavigation und Pause. Immer nur eine Instanz verarbeitet eine Aktion;
 * beim Wechsel werden gedrückte Eingaben bis zur Freigabe gesperrt.
 */
export type InputMode = 'touch' | 'mouse' | 'keyboard' | 'gamepad';
export type ActionOwner = 'dialog' | 'interaction' | 'focus' | 'pause' | string;

export interface InputEventLike {
  readonly type: string;
  readonly pointerType?: string;
  readonly key?: string;
}

/** Nur echte Eingabe wechselt den Modus; Controlleranschluss oder Stickrauschen allein nicht. */
export function inputModeFromEvent(event: InputEventLike): InputMode | null {
  if (event.type === 'keydown') {
    if (event.key === 'Tab' || event.key === 'Shift' || event.key === 'Control' || event.key === 'Alt' || event.key === 'Meta') return 'keyboard';
    return 'keyboard';
  }
  if (event.type === 'pointerdown' || event.type === 'touchstart') {
    return event.pointerType === 'touch' || event.type === 'touchstart' ? 'touch' : 'mouse';
  }
  if (event.type === 'mousedown') return 'mouse';
  return null;
}

export function touchSurfacesVisible(mode: InputMode): boolean {
  return mode === 'touch';
}

export function pointerInputAccepted(mode: InputMode): boolean {
  return mode === 'touch' || mode === 'mouse';
}

export interface ActionState {
  readonly owner: ActionOwner | null;
  readonly mode: InputMode;
  readonly locked: boolean;
  readonly paused: boolean;
  readonly held: readonly string[];
}

export class ActionOwnership {
  private owner: ActionOwner | null = null;
  private mode: InputMode = 'mouse';
  private locked = false;
  private paused = false;
  private held = new Set<string>();
  private generation = 0;

  get state(): ActionState {
    return { owner: this.owner, mode: this.mode, locked: this.locked, paused: this.paused, held: [...this.held] };
  }

  /** Nur ein Besitzer gleichzeitig; ein zweiter Antrag wird abgewiesen. */
  claim(owner: ActionOwner): boolean {
    if (this.owner === owner) return true;
    if (this.owner !== null) return false;
    this.owner = owner;
    this.locked = false;
    this.held.clear();
    this.generation += 1;
    return true;
  }

  release(owner: ActionOwner): void {
    if (this.owner !== owner) return;
    this.owner = null;
    this.held.clear();
    this.generation += 1;
  }

  /** Moduswechsel sperrt Eingaben, bis der neue Handler sie freigibt. */
  setMode(mode: InputMode): boolean {
    if (this.mode === mode) return false;
    this.mode = mode;
    this.held.clear();
    this.locked = true;
    this.generation += 1;
    return true;
  }

  observeInput(event: InputEventLike): boolean {
    const mode = inputModeFromEvent(event);
    return mode === null ? false : this.setMode(mode);
  }

  lock(): void {
    this.locked = true;
    this.held.clear();
  }

  unlock(): void {
    this.locked = false;
  }

  pause(): void {
    this.paused = true;
    this.held.clear();
  }

  resume(): void {
    this.paused = false;
    this.locked = false;
    this.held.clear();
  }

  /** Trennung während einer Aktion: pausieren, Eingaben neutralisieren, Modus erst bei der nächsten echten Eingabe übernehmen. */
  disconnect(): void {
    this.paused = true;
    this.held.clear();
    this.locked = true;
    this.generation += 1;
  }

  press(action: string, owner: ActionOwner): boolean {
    if (this.owner !== owner || this.locked || this.paused || this.held.has(action)) return false;
    this.held.add(action);
    return true;
  }

  releaseAction(action: string, owner: ActionOwner): void {
    if (this.owner === owner) this.held.delete(action);
  }

  /** Führt eine Aktion genau einmal aus; gehaltene oder gesperrte Eingaben fallen durch. */
  perform(owner: ActionOwner, action: string, run: () => void): boolean {
    if (!this.press(action, owner)) return false;
    run();
    return true;
  }

  /** Ein Handlerwechsel macht alte Rückrufe ungültig. */
  get epoch(): number {
    return this.generation;
  }
}
