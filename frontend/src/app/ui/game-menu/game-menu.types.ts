import { IconName } from '../icon/icon-paths';

/** Zusätzlicher Weg in der Pause. Danach geht das Spiel weiter. */
export interface PauseWay {
  readonly label: string;
  readonly icon: IconName;
  readonly run: () => void;
}
