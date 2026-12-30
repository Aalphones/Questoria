/** Spatial focus navigation for workbench, atelier and tracing boards.
 * Native button click (or the same keyboard command on the canvas) is the
 * only activation path, just as on touch; gamepads do not evaluate tasks.
 */
export class BoardNavigation {
  private timer: ReturnType<typeof setInterval> | undefined;
  private active = new Set<string>();
  private drawingCanvas: HTMLElement | SVGElement | null = null;
  private drew = false;

  /** Boards can opt into SVG targets and a keyboard-controlled canvas. */
  constructor(private readonly host: HTMLElement, private readonly extended = false) {}

  attach(): () => void {
    this.host.addEventListener('keydown', this.key);
    if (typeof navigator.getGamepads === 'function') this.timer = setInterval(() => this.pad(), 80);
    return () => {
      this.host.removeEventListener('keydown', this.key);
      clearInterval(this.timer);
      this.drawingCanvas = null;
    };
  }

  private key = (event: KeyboardEvent): void => {
    const vectors: Record<string, readonly number[]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    };
    const vector = vectors[event.key];
    if (!vector || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName))) return;
    if (this.navigate(vector[0] ?? 0, vector[1] ?? 0)) event.preventDefault();
  };

  private targets(): readonly (HTMLElement | SVGElement)[] {
    const selector = this.extended
      ? 'button:not(:disabled), [data-board-target]:not([aria-disabled="true"]), [data-board-canvas]:not([aria-disabled="true"])'
      : 'button:not(:disabled)';
    return Array.from(this.host.querySelectorAll<HTMLElement | SVGElement>(selector)).filter(
      el => el.getClientRects().length > 0 && !el.closest('[inert]') && getComputedStyle(el).visibility !== 'hidden',
    );
  }

  private navigate(dx: number, dy: number): boolean {
    const buttons = this.targets();
    const current = buttons.find(el => el === document.activeElement);
    if (!current) { buttons[0]?.focus(); return !!buttons[0]; }
    const rect = current.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const candidates = buttons.filter(el => el !== current).map(el => {
      const area = el.getBoundingClientRect();
      const xx = area.left + area.width / 2 - x, yy = area.top + area.height / 2 - y;
      const along = xx * dx + yy * dy;
      return { el, along, cost: Math.abs(xx * dy - yy * dx) * 2 + along };
    }).filter(row => row.along > 4).sort((a, b) => a.cost - b.cost);
    if (!candidates[0]) return false;
    candidates[0].el.focus();
    return true;
  }

  private command(target: HTMLElement | SVGElement, type: 'keydown' | 'keyup', key: string, shiftKey = false): void {
    target.dispatchEvent(new KeyboardEvent(type, { key, shiftKey, bubbles: true, cancelable: true }));
  }

  private releaseCanvas(activate: boolean): void {
    const canvas = this.drawingCanvas;
    this.drawingCanvas = null;
    if (canvas && this.host.contains(canvas)) {
      if (this.drew) this.command(canvas, 'keyup', 'Shift');
      else if (activate && canvas === document.activeElement) this.command(canvas, 'keydown', 'Enter');
    }
    this.drew = false;
  }

  private activate(target: HTMLElement | SVGElement): void {
    if (target instanceof HTMLElement) target.click();
    else this.command(target, 'keydown', 'Enter');
  }

  private pad(): void {
    if (document.hidden || (!this.host.contains(document.activeElement) &&
      document.activeElement !== document.body)) {
      this.releaseCanvas(false);
      this.active.clear();
      return;
    }
    let pad: Gamepad | null | undefined;
    try { pad = Array.from(navigator.getGamepads()).find(p => p?.mapping === 'standard'); }
    catch { this.releaseCanvas(false); this.active.clear(); return; }
    if (!pad) {
      this.releaseCanvas(false);
      this.active.clear();
      return;
    }
    const buttons = pad.buttons, [x = 0, y = 0] = pad.axes;
    const state = new Map([
      ['left', !!buttons[14]?.pressed || x < -.55], ['right', !!buttons[15]?.pressed || x > .55],
      ['up', !!buttons[12]?.pressed || y < -.55], ['down', !!buttons[13]?.pressed || y > .55],
      ['activate', !!buttons[0]?.pressed], ['back', !!buttons[1]?.pressed],
    ]);
    const next = new Set([...state].filter(([, pressed]) => pressed).map(([key]) => key));
    const current = this.targets().find(el => el === document.activeElement);
    const canvas = this.extended && current?.hasAttribute('data-board-canvas') ? current : null;

    if (!canvas || canvas !== this.drawingCanvas || !next.has('activate')) this.releaseCanvas(!!canvas);
    if (canvas && next.has('back') && !this.active.has('back')) {
      this.releaseCanvas(false);
      this.targets().find(el => el !== canvas)?.focus();
      this.active = next;
      return;
    }
    if (canvas) {
      if (next.has('activate') && !this.active.has('activate')) {
        this.drawingCanvas = canvas;
        this.drew = false;
      }
      const directions: Record<string, string> = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
      for (const [direction, key] of Object.entries(directions)) {
        if (!next.has(direction)) continue;
        const drawing = this.drawingCanvas === canvas && next.has('activate');
        if (drawing) this.drew = true;
        this.command(canvas, 'keydown', key, drawing);
      }
    } else {
      for (const key of next) {
        if (this.active.has(key)) continue;
        switch (key) {
          case 'left': this.navigate(-1, 0); break;
          case 'right': this.navigate(1, 0); break;
          case 'up': this.navigate(0, -1); break;
          case 'down': this.navigate(0, 1); break;
          case 'activate': {
            const target = this.targets().find(el => el === document.activeElement);
            if (target) {
              if (this.extended && target.hasAttribute('data-board-canvas')) this.command(target, 'keydown', 'Enter');
              else this.activate(target);
            } else this.targets()[0]?.focus();
            break;
          }
        }
      }
    }
    this.active = next;
  }
}
