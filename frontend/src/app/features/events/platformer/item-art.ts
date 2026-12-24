import { PowerKind } from './level';

/** Nähkästchen, Kisten und Items als einfache Formen. Alle Maße in Kacheln. */

const FULL_TURN = Math.PI * 2;

/** Farben, die ein Bildschirm für diese Formen mitbringt. */
export interface ItemColors {
  readonly ink: string;
  readonly thread: string;
  readonly box: string;
  readonly boxOpen: string;
  readonly boxTrim: string;
  readonly crate: string;
  readonly crateEdge: string;
  readonly lampLit: string;
  readonly magnet: string;
  readonly metal: string;
  readonly shoes: string;
  readonly giant: string;
}

/** Ein Kästchen mit Deckel und Naht, geöffnet ist es leer und matt. @param top Obere Kante. */
export function paintBox(
  context: CanvasRenderingContext2D,
  colors: ItemColors,
  left: number,
  top: number,
  isOpen: boolean,
): void {
  context.fillStyle = isOpen ? colors.boxOpen : colors.box;
  context.beginPath();
  context.roundRect(left + 0.03, top + 0.03, 0.94, 0.94, 0.16);
  context.fill();
  context.strokeStyle = colors.ink;
  context.lineWidth = 0.06;
  context.stroke();

  if (isOpen) {
    context.fillStyle = colors.ink;
    context.globalAlpha = 0.45;
    context.fillRect(left + 0.16, top + 0.2, 0.68, 0.14);
    context.globalAlpha = 1;

    return;
  }

  context.strokeStyle = colors.boxTrim;
  context.lineWidth = 0.05;
  context.setLineDash([0.1, 0.08]);
  context.beginPath();
  context.roundRect(left + 0.13, top + 0.13, 0.74, 0.74, 0.1);
  context.stroke();
  context.setLineDash([]);

  // Ein Knopf als Verschluss: der helle Punkt fällt schon von Weitem auf.
  context.fillStyle = colors.thread;
  fillCircle(context, left + 0.5, top + 0.5, 0.22);
  context.fillStyle = colors.ink;
  fillButtonHoles(context, left + 0.5, top + 0.5, 0.07, 0.035);
}

export function paintCrate(
  context: CanvasRenderingContext2D,
  colors: ItemColors,
  left: number,
  top: number,
): void {
  context.fillStyle = colors.crate;
  context.fillRect(left, top, 1, 1);
  context.strokeStyle = colors.crateEdge;
  context.lineWidth = 0.09;
  context.strokeRect(left + 0.05, top + 0.05, 0.9, 0.9);
  context.beginPath();
  context.moveTo(left + 0.1, top + 0.9);
  context.lineTo(left + 0.9, top + 0.1);
  context.stroke();
}

/** @param centerX Mitte, @param feetY Unterkante des Items, es ist 0,8 Kacheln hoch. */
export function paintPower(
  context: CanvasRenderingContext2D,
  colors: ItemColors,
  power: PowerKind,
  centerX: number,
  feetY: number,
): void {
  // Ein heller Schein trennt das Item von der dunklen Wand.
  context.fillStyle = colors.lampLit;
  context.globalAlpha = 0.28;
  fillCircle(context, centerX, feetY - 0.4, 0.58);
  context.globalAlpha = 1;

  switch (power) {
    case 'magnet':
      paintMagnet(context, colors, centerX, feetY);
      break;
    case 'shoes':
      paintSneaker(context, colors, centerX, feetY);
      break;
    case 'giant':
      paintBigButton(context, colors, centerX, feetY - 0.4, 0.4);
      break;
  }
}

export function paintBigButton(
  context: CanvasRenderingContext2D,
  colors: ItemColors,
  centerX: number,
  centerY: number,
  radius: number,
): void {
  context.fillStyle = colors.giant;
  fillCircle(context, centerX, centerY, radius);
  context.strokeStyle = colors.boxTrim;
  context.lineWidth = radius * 0.14;
  context.beginPath();
  context.arc(centerX, centerY, radius * 0.72, 0, FULL_TURN);
  context.stroke();
  context.fillStyle = colors.ink;
  fillButtonHoles(context, centerX, centerY, radius * 0.24, radius * 0.12);
}

/** Vier Löcher wie an einem Mantelknopf. */
export function fillButtonHoles(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  offset: number,
  radius: number,
): void {
  for (const directionX of [-1, 1]) {
    for (const directionY of [-1, 1]) {
      fillCircle(context, centerX + directionX * offset, centerY + directionY * offset, radius);
    }
  }
}

export function fillCircle(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
): void {
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, FULL_TURN);
  context.fill();
}

function paintMagnet(
  context: CanvasRenderingContext2D,
  colors: ItemColors,
  centerX: number,
  feetY: number,
): void {
  const bendY = feetY - 0.44;

  context.lineCap = 'butt';
  context.lineWidth = 0.22;
  context.strokeStyle = colors.magnet;
  context.beginPath();
  context.moveTo(centerX - 0.24, feetY - 0.2);
  context.lineTo(centerX - 0.24, bendY);
  context.arc(centerX, bendY, 0.24, Math.PI, FULL_TURN);
  context.lineTo(centerX + 0.24, feetY - 0.2);
  context.stroke();
  context.fillStyle = colors.metal;
  context.fillRect(centerX - 0.35, feetY - 0.22, 0.22, 0.2);
  context.fillRect(centerX + 0.13, feetY - 0.22, 0.22, 0.2);
}

function paintSneaker(
  context: CanvasRenderingContext2D,
  colors: ItemColors,
  centerX: number,
  feetY: number,
): void {
  context.fillStyle = colors.shoes;
  context.beginPath();
  context.moveTo(centerX - 0.36, feetY - 0.6);
  context.lineTo(centerX - 0.04, feetY - 0.6);
  context.quadraticCurveTo(centerX + 0.02, feetY - 0.34, centerX + 0.26, feetY - 0.32);
  context.quadraticCurveTo(centerX + 0.42, feetY - 0.28, centerX + 0.4, feetY - 0.12);
  context.lineTo(centerX - 0.38, feetY - 0.12);
  context.fill();
  context.fillStyle = colors.metal;
  context.beginPath();
  context.roundRect(centerX - 0.41, feetY - 0.14, 0.84, 0.13, 0.06);
  context.fill();
  context.strokeStyle = colors.metal;
  context.lineWidth = 0.05;
  context.beginPath();

  for (const offset of [0, 0.1, 0.2]) {
    context.moveTo(centerX - 0.12 + offset, feetY - 0.44 + offset * 0.6);
    context.lineTo(centerX + 0.02 + offset, feetY - 0.52 + offset * 0.6);
  }

  context.stroke();
}
