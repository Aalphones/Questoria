/**
 * Zeichnung des Weltraums. Zu jeder Gitterzelle liefert `hash` immer dieselben Zahlen, deshalb sieht
 * der Himmel bei jedem Besuch gleich aus.
 */

interface StarLayer {
  readonly salt: number;
  readonly cellSize: number;
  readonly alpha: number;
  readonly size: number;
}

const STAR_LAYERS: readonly StarLayer[] = [
  { salt: 30, cellSize: 170, alpha: 0.3, size: 1.0 },
  { salt: 60, cellSize: 150, alpha: 0.4, size: 1.2 },
  { salt: 100, cellSize: 130, alpha: 0.5, size: 1.3 },
  { salt: 150, cellSize: 260, alpha: 0.18, size: 2.4 },
];

const NEBULA_CELL_SIZE = 500;
/** Nebelfarbtöne (HSL-Hue), Rechenwerte der Zeichnung. */
const NEBULA_HUES: readonly number[] = [28, 150, 200, 110, 300];

export function drawSpace(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (context === null || width === 0 || height === 0) {
    return;
  }

  const ratio = window.devicePixelRatio;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.scale(ratio, ratio);

  forEachCell(width, height, NEBULA_CELL_SIZE, (column: number, row: number): void => drawNebula(context, column, row));
  context.fillStyle = getComputedStyle(canvas).getPropertyValue('--color-space-star');
  for (const layer of STAR_LAYERS) {
    forEachCell(width, height, layer.cellSize, (column: number, row: number): void => drawStars(context, layer, column, row));
  }
}

function forEachCell(width: number, height: number, size: number, visit: (column: number, row: number) => void): void {
  for (let column = 0; column * size < width; column++) {
    for (let row = 0; row * size < height; row++) {
      visit(column, row);
    }
  }
}

function drawNebula(context: CanvasRenderingContext2D, column: number, row: number): void {
  const centerX = (column + hash(column, row, 12)) * NEBULA_CELL_SIZE;
  const centerY = (row + hash(column, row, 13)) * NEBULA_CELL_SIZE;
  const radius = 260 + hash(column, row, 14) * 320;
  const hue = NEBULA_HUES[Math.floor(hash(column, row, 11) * NEBULA_HUES.length)];
  const alpha = 0.05 + hash(column, row, 15) * 0.09;
  const gradient = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);

  gradient.addColorStop(0, `hsla(${hue}, 45%, 48%, ${alpha})`);
  gradient.addColorStop(1, `hsla(${hue}, 45%, 48%, 0)`);
  context.fillStyle = gradient;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
}

function drawStars(context: CanvasRenderingContext2D, layer: StarLayer, column: number, row: number): void {
  const count = 1 + Math.floor(hash(column, row, layer.salt) * 2);

  for (let star = 0; star < count; star++) {
    const salt = layer.salt + star * 5;
    const centerX = (column + hash(column, row, salt + 1)) * layer.cellSize;
    const centerY = (row + hash(column, row, salt + 2)) * layer.cellSize;
    const radius = layer.size * (0.6 + hash(column, row, salt + 3));

    context.globalAlpha = layer.alpha * (0.35 + hash(column, row, salt + 4) * 0.65);
    // Wenige Sterne bekommen ein Funkelkreuz.
    if (hash(column, row, salt + 5) > 0.93) {
      context.fillRect(centerX - radius * 2.2, centerY - 0.5, radius * 4.4, 1);
      context.fillRect(centerX - 0.5, centerY - radius * 2.2, 1, radius * 4.4);
    }
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

/** Zahl in [0, 1) aus zwei Gitterkoordinaten und einem Salz, das die Würfe einer Zelle trennt. */
function hash(first: number, second: number, salt: number): number {
  let value = Math.imul(first, 374761393) ^ Math.imul(second, 668265263) ^ Math.imul(salt, 2147483647);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  value ^= value >>> 16;

  return (value >>> 0) / 4294967296;
}
