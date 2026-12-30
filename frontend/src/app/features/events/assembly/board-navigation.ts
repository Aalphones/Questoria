/** Spatial button navigation shared by keyboard and standard-mapped gamepads.
 * Native button click is the only activation path, just as on touch.
 */
export class BoardNavigation {
  private timer: ReturnType<typeof setInterval> | undefined;
  private active = new Set<string>();

  constructor(private readonly host: HTMLElement) {}

  attach(): () => void {
    this.host.addEventListener('keydown', this.key);
    if (typeof navigator.getGamepads === 'function') this.timer=setInterval(() => this.pad(), 80);
    return () => {
      this.host.removeEventListener('keydown',this.key);
      clearInterval(this.timer);
    };
  }

  private key = (event: KeyboardEvent): void => {
    const vectors: Record<string, readonly number[]> = { ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1] };
    const vector = vectors[event.key];
    if (!vector || event.altKey || event.ctrlKey || event.metaKey) return;
    if (this.navigate(vector[0] ?? 0,vector[1] ?? 0)) event.preventDefault();
  };

  private buttons(): readonly HTMLButtonElement[] {
    return Array.from(this.host.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(
      el => el.getClientRects().length > 0 && !el.closest('[inert]') && getComputedStyle(el).visibility !== 'hidden',
    );
  }

  private navigate(dx: number,dy: number): boolean {
    const buttons = this.buttons();
    const current = buttons.find(el => el === document.activeElement);
    if (!current) { buttons[0]?.focus(); return !!buttons[0]; }
    const rect = current.getBoundingClientRect();
    const x = rect.left+rect.width/2, y = rect.top+rect.height/2;
    const candidates = buttons.filter(el => el !== current).map(el => {
      const area = el.getBoundingClientRect();
      const xx = area.left+area.width/2-x,yy=area.top+area.height/2-y;
      const along=xx*dx+yy*dy;
      return {el,along,cost:Math.abs(xx*dy-yy*dx)*2+along};
    }).filter(row => row.along>4).sort((a,b) => a.cost-b.cost);
    if (!candidates[0]) return false;
    candidates[0].el.focus();
    return true;
  }

  private pad(): void {
    if (document.hidden || (!this.host.contains(document.activeElement) &&
      document.activeElement !== document.body)) {
      this.active.clear();
      return;
    }
    const pad = Array.from(navigator.getGamepads()).find(p => p?.mapping === 'standard');
    if (!pad) return;
    const buttons = pad.buttons, [x=0,y=0] = pad.axes;
    const state = new Map([
      ['left',!!buttons[14]?.pressed || x<-.55], ['right',!!buttons[15]?.pressed || x>.55],
      ['up',!!buttons[12]?.pressed || y<-.55], ['down',!!buttons[13]?.pressed || y>.55],
      ['activate',!!buttons[0]?.pressed],
    ]);
    const next = new Set([...state].filter(([,pressed])=>pressed).map(([key])=>key));
    for (const key of next) {
      if (this.active.has(key)) continue;
      switch (key) {
        case 'left': this.navigate(-1,0); break;
        case 'right': this.navigate(1,0); break;
        case 'up': this.navigate(0,-1); break;
        case 'down': this.navigate(0,1); break;
        case 'activate': {
          const current = this.buttons().find(el => el === document.activeElement);
          if (current) current.click();
          else this.buttons()[0]?.focus();
          break;
        }
      }
    }
    this.active=next;
  }
}
