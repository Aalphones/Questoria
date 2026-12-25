import { IconName } from '../icon/icon-paths';

/** Zusätzlicher Weg des Bildschirms. Danach schließt das Menü, und das Spiel geht weiter. */
export interface PauseWay {
  readonly label: string;
  readonly icon: IconName;
  readonly run: () => void;
}
