import type { ProgressState } from '../../models/game-state.types';

export interface MapCanvasTile {
  readonly id: string;
  readonly row: number;
  readonly col: number;
  readonly url: string;
}

export interface MapCanvasPoint {
  readonly id: string;
  readonly tileId: string;
  readonly x: number;
  readonly y: number;
  readonly state: ProgressState;
}
