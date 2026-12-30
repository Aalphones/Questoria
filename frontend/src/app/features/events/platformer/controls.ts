import { Direction, PlatformerInput } from './physics';

type Action = 'left' | 'right' | 'jump';

const ACTION_BY_KEY: ReadonlyMap<string, Action> = new Map<string, Action>([
  ['ArrowLeft', 'left'],
  ['KeyA', 'left'],
  ['ArrowRight', 'right'],
  ['KeyD', 'right'],
  ['Space', 'jump'],
  ['ArrowUp', 'jump'],
  ['KeyW', 'jump'],
]);

const PAUSE_KEY = 'Escape';

export interface ControlSurfaces {
  /** Links und rechts in einer Fläche: der Daumen rutscht hinüber, ohne abzusetzen. */
  readonly run: HTMLElement;
  readonly jump: HTMLElement;
}

export interface ControlHandlers {
  /** Nur solange das zutrifft, gehören die Tasten dem Spiel. */
  readonly isPlaying: () => boolean;
  /** Escape, oder die Eingabe wurde dem Spiel weggenommen. */
  readonly pauseRequested: () => void;
  readonly touchDetected: () => void;
  readonly keyboardDetected: () => void;
  /** Jede echte Geste: erst danach darf der Browser Ton ausgeben. */
  readonly gestureMade: () => void;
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
  private readonly pointers = new Map<number, HTMLElement>();
  private surfaces: ControlSurfaces | null = null;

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

    for (const surface of [surfaces.run, surfaces.jump]) {
      const actionAt = (event: PointerEvent): Action => {
        if (surface === surfaces.jump) {
          return 'jump';
        }

        return runActionAt(surface, event.clientX, this.held.get(pointerSource(event)));
      };

      surface.addEventListener(
        'pointerdown',
        (event: PointerEvent) => {
          if (!this.handlers.isPlaying() || event.button !== 0 || this.pointers.has(event.pointerId)) return;
          event.preventDefault();
          this.pointers.set(event.pointerId, surface);
          // Nicht alle Mobilbrowser können in derselben Situation Capture übernehmen.
          // Window-Pointerup bleibt in diesem Fall der sichere Rückweg.
          try { surface.setPointerCapture(event.pointerId); } catch { /* release via window */ }
          this.press(pointerSource(event), actionAt(event));
        },
        options,
      );
      surface.addEventListener(
        'pointermove',
        (event: PointerEvent) => { if(this.pointers.get(event.pointerId)===surface) this.slide(pointerSource(event), actionAt(event)); },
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

    return () => {
      listeners.abort();
      this.releaseAll();
    };
  }

  /** Die Eingabe für den nächsten Rechenschritt. */
  read(): PlatformerInput {
    const actions = [...this.held.values()];
    const isJumpHeld = this.unreadJumps.size > 0 || actions.includes('jump');

    this.unreadJumps.clear();

    return { run: runDirection(actions), isJumpHeld };
  }

  releaseAll(): void {
    const pointers = [...this.pointers];
    this.pointers.clear();
    this.held.clear();
    this.unreadJumps.clear();
    for (const [pointerId, surface] of pointers) {
      if(surface.hasPointerCapture(pointerId)) { try { surface.releasePointerCapture(pointerId); } catch { /* already released */ } }
    }
    this.showHeld();
  }

  private press(source: string, action: Action): void {
    // Erst entfernen: die zuletzt gedrückte Richtung steht dann hinten und gewinnt.
    this.held.delete(source);
    this.held.set(source, action);

    if (action === 'jump') {
      this.unreadJumps.add(source);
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
    const source = `pointer-${id}`;
    if (cancelled) this.unreadJumps.delete(source);
    this.release(source);
    if(surface.hasPointerCapture(id)) { try { surface.releasePointerCapture(id); } catch { /* already released */ } }
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.releasePointer(event.pointerId,false);
    this.handlers.gestureMade();
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    // Ein abgebrochener Sprungfinger darf nicht gleichzeitig den Laufdaumen
    // löschen oder das ganze Spiel pausieren. Nur echte Fokusverluste pausieren.
    this.releasePointer(event.pointerId,true);
  };

  /** Meldet den Flächen über `data-held`, welcher Knopf gerade eingedrückt aussieht. */
  private showHeld(): void {
    const actions = [...this.held.values()];

    this.surfaces?.run.setAttribute('data-held', latestRunAction(actions) ?? '');
    this.surfaces?.jump.setAttribute('data-held', actions.includes('jump') ? 'jump' : '');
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
    if (!this.handlers.isPlaying() || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    const target = event.target;
    if (target instanceof HTMLElement && target.closest('button,input,textarea,select,[contenteditable="true"]') &&
        event.code !== PAUSE_KEY) return;

    if (event.code === PAUSE_KEY) {
      event.preventDefault();
      this.interrupt();

      return;
    }

    const action = ACTION_BY_KEY.get(event.code);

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

/** Der Bereich um die Mitte verhindert Richtungsflattern beim gehaltenen Daumen. */
export function runActionAt(surface: Pick<HTMLElement,'getBoundingClientRect'>, clientX: number, held?: Action): 'left'|'right' {
  const bounds = surface.getBoundingClientRect();
  const center=bounds.left+bounds.width/2;
  const hysteresis=Math.min(12,bounds.width*.055);
  if ((held==='left' || held==='right') && Math.abs(clientX-center)<hysteresis) return held;
  return clientX<center?'left':'right';
}

function latestRunAction(actions: readonly Action[]): Action | undefined {
  return actions.filter((action: Action) => action !== 'jump').at(-1);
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
