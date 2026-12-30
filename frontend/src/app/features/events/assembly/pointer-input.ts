/** A local single-pointer lease. Never lets a second finger steal or release a running gesture. */
export class PointerInput {
  private id: number | null = null;
  private owner: Element | null = null;
  get active(): boolean { return this.id !== null; }
  start(event: PointerEvent, element = event.currentTarget as Element): boolean {
    if (this.active || !event.isPrimary || event.button !== 0 || !element) return false;
    this.id = event.pointerId; this.owner = element;
    try { element.setPointerCapture(event.pointerId); }
    catch { this.release(); return false; }
    return true;
  }
  owns(event: PointerEvent): boolean { return this.id === event.pointerId; }
  release(): void {
    const id = this.id, owner = this.owner;
    this.id = null; this.owner = null;
    if (id === null || !owner) return;
    try { if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id); } catch { /* detached/ended pointer */ }
  }
}

/** Input slop expressed in CSS pixels, stable across DPR and authored logical coordinates. */
export function touchSlop(size: number, pixels = 13, cap = .085): number {
  return Math.min(cap, Math.max(0, pixels / Math.max(1, size)));
}

export function inRect(x:number,y:number,rect:{left:number;top:number;right:number;bottom:number},slop=0):boolean {
  return x>=rect.left-slop && x<=rect.right+slop && y>=rect.top-slop && y<=rect.bottom+slop;
}

export function swipeAxis(dx:number,dy:number,slop=8): 'horizontal'|'vertical'|null {
  if (Math.hypot(dx,dy)<slop) return null;
  if (Math.abs(dx)>Math.abs(dy)*1.15) return 'horizontal';
  if (Math.abs(dy)>Math.abs(dx)*1.15) return 'vertical';
  return null;
}
