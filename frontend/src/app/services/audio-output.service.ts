import { DOCUMENT } from '@angular/common';
import { DestroyRef, Service, inject, signal } from '@angular/core';

/** `pointerdown` allein gilt auf Berührbildschirmen noch nicht als Freigabe. */
const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'click'] as const;

/**
 * Der eine `AudioContext` für Musik und Geräusche. Er entsteht erst bei der ersten Berührung,
 * vorher lässt ihn der Browser nicht klingen. Kennt der Browser ihn nicht, bleibt das Spiel stumm.
 */
@Service()
export class AudioOutputService {
  private readonly document = inject(DOCUMENT);
  private readonly listeners: ((context: AudioContext) => void)[] = [];
  private context: AudioContext | null = null;
  private readonly runningContext = signal<AudioContext | null>(null);
  /** Der Kontext, solange er klingt; vorher `null`. */
  readonly running = this.runningContext.asReadonly();

  constructor() {
    const wake = (): void => this.wake();
    for (const gesture of GESTURES) {
      this.document.addEventListener(gesture, wake, { capture: true });
    }
    inject(DestroyRef).onDestroy(() => {
      for (const gesture of GESTURES) {
        this.document.removeEventListener(gesture, wake, { capture: true });
      }
      void this.context?.close().catch(() => undefined);
    });
  }

  /** Läuft bei jeder Berührung noch in ihr selbst, wie es manche Browser zum Freischalten verlangen. */
  onGesture(listener: (context: AudioContext) => void): void {
    this.listeners.push(listener);
  }

  private wake(): void {
    const context = this.open();
    if (context === null) return;
    if (context.state !== 'running') {
      void context.resume().catch(() => undefined);
    }
    for (const listener of this.listeners) listener(context);
  }

  private open(): AudioContext | null {
    if (this.context !== null) return this.context;
    const contextCtor = this.document.defaultView?.AudioContext;
    if (contextCtor === undefined) return null;

    try {
      const context = new contextCtor();
      const follow = (): void =>
        this.runningContext.set(context.state === 'running' ? context : null);
      context.addEventListener('statechange', follow);
      follow();
      this.context = context;
      return context;
    } catch {
      // Ohne Tonausgabe läuft das Spiel weiter.
      return null;
    }
  }
}
