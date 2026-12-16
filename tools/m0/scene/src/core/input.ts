import { dt, type Controls } from './controller.ts';
import type { Vec } from './renderer.ts';
import type { Iso } from './iso.ts';

interface Pointer {
  x: number;
  y: number;
  startX: number;
  startY: number;
  started: number;
  stick: boolean;
  tap: boolean;
}

export function bindInput(
  canvas: HTMLCanvasElement,
  jumpButton: HTMLElement,
  stick: HTMLElement,
  iso: () => Iso | null,
  pick: (x: number, y: number) => Vec | null,
  action: (code: string) => void,
  signal: AbortSignal,
) {
  const keys = new Set<string>();
  const pointers = new Map<number, Pointer>();
  const held = (...codes: string[]): number => Number(codes.some((code) => keys.has(code)));
  let yaw = 0,
    jump = false;
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      keys.add(e.code);
      if (e.code === 'Space') jump = true;
      action(e.code);
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  jumpButton.addEventListener(
    'pointerdown',
    () => {
      jump = true;
    },
    { signal },
  );
  jumpButton.addEventListener(
    'click',
    (e) => {
      if (!e.detail) jump = true;
    },
    { signal },
  );
  canvas.addEventListener('wheel', (e) => iso()?.zoom(Math.exp(e.deltaY / 600)), { signal });
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      const x = e.clientX,
        y = e.clientY;
      if (pointers.size) for (const p of pointers.values()) p.tap = false;
      const left = !iso() && x < innerWidth / 2;
      pointers.set(e.pointerId, {
        x,
        y,
        startX: x,
        startY: y,
        started: e.timeStamp,
        stick: left,
        tap: !pointers.size,
      });
      if (left) {
        stick.hidden = false;
        stick.style.left = x + 'px';
        stick.style.top = y + 'px';
      }
      iso()?.point(pick(x, y));
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId),
        grid = iso(),
        x = e.clientX,
        y = e.clientY;
      if (!p) {
        grid?.point(pick(x, y));
        return;
      }
      if (Math.hypot(x - p.startX, y - p.startY) >= 8) p.tap = false;
      if (grid) {
        const other = [...pointers.values()].find((q) => q !== p);
        if (other)
          grid.zoom(
            Math.hypot(other.x - p.x, other.y - p.y) /
              Math.max(1, Math.hypot(other.x - x, other.y - y)),
          );
        else if (!p.tap) grid.pan(x - p.x, y - p.y);
        grid.point(pick(x, y));
      } else if (!p.stick) yaw -= (x - p.x) * 0.008;
      p.x = x;
      p.y = y;
    },
    { signal },
  );
  function release(e: PointerEvent): void {
    const p = pointers.get(e.pointerId);
    if (
      p?.tap &&
      e.type === 'pointerup' &&
      e.timeStamp - p.started < 300 &&
      Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 8
    )
      iso()?.point(pick(e.clientX, e.clientY), true);
    if (p?.stick) stick.hidden = true;
    pointers.delete(e.pointerId);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(type, release, { signal });
  function clear(): void {
    keys.clear();
    pointers.clear();
    stick.hidden = true;
    yaw = 0;
    jump = false;
  }
  window.addEventListener('blur', clear, { signal });
  return {
    clear,
    read(): Controls {
      let x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
      let z = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
      for (const p of pointers.values())
        if (p.stick) {
          const dx = p.x - p.startX,
            dz = p.y - p.startY,
            d = Math.hypot(dx, dz);
          const scale = Math.max(0, (d - 10) / 50) / Math.max(1, d);
          x += dx * scale;
          z += dz * scale;
          stick.style.setProperty('--x', (60 * dx) / Math.max(60, d) + 'px');
          stick.style.setProperty('--y', (60 * dz) / Math.max(60, d) + 'px');
        }
      const length = Math.max(1, Math.hypot(x, z));
      const result = {
        moveX: x / length,
        moveZ: z / length,
        jump,
        yawDelta: yaw + 2 * dt * (held('KeyQ') - held('KeyE')),
      };
      jump = false;
      yaw = 0;
      return result;
    },
  };
}
