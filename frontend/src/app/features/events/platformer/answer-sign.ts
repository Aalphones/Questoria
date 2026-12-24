import { ClimbColors } from './climb-colors';
import { AnswerBlock } from './gates';
import { ANSWER_STEPS } from './physics';

/** Das Schild am Antwortblock: Es hängt vom Rand nach unten, die Figur steht darauf. */

const SIGN_HEIGHT = 1.6;
const SIGN_RADIUS = 0.18;
const FRAME_WIDTH = 0.1;
const TEXT_MARGIN = 0.2;
const MAX_FONT_SIZE = 0.8;
const LINE_HEIGHT = 1.12;
/** Gemessen und gezeichnet wird in dieser Schriftgröße, winzige Größen rundet der Browser. */
const REFERENCE_PX = 100;
const FONT = `700 ${REFERENCE_PX}px 'Figtree', system-ui, sans-serif`;
const SHAKE_REACH = 0.14;

export type SignState = 'open' | 'wrong' | 'correct';

interface SignText {
  readonly lines: readonly string[];
  /** Schriftgröße in Kacheln. */
  readonly size: number;
}

export class AnswerSigns {
  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly colors: ClimbColors,
  ) {}

  /**
   * @param shake Anteil des Wackelns nach der falschen Antwort, 0 bis 1.
   * @param steps So lange steht die Figur schon auf diesem Block.
   */
  paint(block: AnswerBlock, label: string, state: SignState, shake: number, steps: number): void {
    const { context, colors } = this;
    const width = block.right - block.left + 1;
    const surfaces: Readonly<Record<SignState, readonly [string, string, string]>> = {
      open: [colors.paper, colors.primary, colors.onPaper],
      wrong: [colors.wrong, colors.danger, colors.onAnswer],
      correct: [colors.correct, colors.correctEdge, colors.onAnswer],
    };
    const [surface, frame, ink] = surfaces[state];

    context.save();
    context.translate(
      block.left + SHAKE_REACH * Math.sin(shake * Math.PI * 4) * (1 - shake),
      block.row,
    );
    context.fillStyle = surface;
    context.strokeStyle = frame;
    context.lineWidth = FRAME_WIDTH;
    context.beginPath();
    context.roundRect(
      FRAME_WIDTH / 2,
      FRAME_WIDTH / 2,
      width - FRAME_WIDTH,
      SIGN_HEIGHT - FRAME_WIDTH,
      SIGN_RADIUS,
    );
    context.fill();
    context.stroke();
    // Die Trittkante ist kräftiger, daran sieht man, wo es sich stehen lässt.
    context.fillStyle = frame;
    context.fillRect(0, 0, width, FRAME_WIDTH * 2);

    if (state === 'open' && steps > 0) {
      const share = Math.min(steps / ANSWER_STEPS, 1);

      context.fillRect(0, SIGN_HEIGHT - FRAME_WIDTH * 2, width * share, FRAME_WIDTH * 2);
    }

    context.fillStyle = ink;
    this.paintText(label, width);
    context.restore();
  }

  private paintText(label: string, width: number): void {
    const { context } = this;

    context.font = FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    const text = this.fit(label, width);
    const scale = text.size / REFERENCE_PX;

    context.translate(width / 2, (SIGN_HEIGHT + FRAME_WIDTH) / 2);
    context.scale(scale, scale);
    text.lines.forEach((line: string, index: number) => {
      const offset = (index - (text.lines.length - 1) / 2) * LINE_HEIGHT;

      context.fillText(line, 0, offset * REFERENCE_PX);
    });
  }

  /** Ein oder zwei Zeilen, je nachdem, was größer lesbar ist. */
  private fit(label: string, width: number): SignText {
    const words = label.split(' ');
    const splits = words.map((_: string, index: number): readonly string[] => {
      const lines = [words.slice(0, index).join(' '), words.slice(index).join(' ')];

      return lines.filter((line: string) => line !== '');
    });
    const texts = splits.map((lines: readonly string[]) => this.measure(lines, width));

    return texts.reduce((best: SignText, text: SignText) => (text.size > best.size ? text : best));
  }

  private measure(lines: readonly string[], width: number): SignText {
    const widest = Math.max(
      ...lines.map((line: string) => this.context.measureText(line).width / REFERENCE_PX),
    );
    const byWidth = (width - 2 * TEXT_MARGIN) / Math.max(widest, 0.01);
    const byHeight = (SIGN_HEIGHT - 2 * TEXT_MARGIN) / (lines.length * LINE_HEIGHT);

    return { lines, size: Math.min(byWidth, byHeight, MAX_FONT_SIZE) };
  }
}
