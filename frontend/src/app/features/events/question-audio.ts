import type { WorldRelease } from '../../models/content.types';
import { ContentService } from '../../services/content.service';

/**
 * Die Aufnahme zur Frage, wenn der Content eine mitbringt — sonst `undefined`,
 * und der Vorlese-Knopf fällt auf die Computerstimme zurück.

 */
export function questionAudioUrlOf(
  content: ContentService,
  release: WorldRelease,
  audioPath: string | undefined,
): string | undefined {
  if (audioPath === undefined) {
    return undefined;
  }

  return content.assetUrl(release, audioPath);
}
