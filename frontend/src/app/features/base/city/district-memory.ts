const KEY_PREFIX = 'questoria.city-districts.v1.';

/**
 * Merkt sich je Welt, welche Viertel dieses Gerät schon offen gezeigt hat, und nennt die neuen.
 * Das ist nur Schmuck: Ohne Speicher oder beim ersten Besuch ist nichts neu.
 */
export function newlyOpened(storage: Storage | undefined, themeId: string, open: readonly string[]): string[] {
  const key = KEY_PREFIX + themeId;
  try {
    const seen: unknown = JSON.parse(storage?.getItem(key) ?? 'null');
    storage?.setItem(key, JSON.stringify(open));

    return Array.isArray(seen) ? open.filter((id: string) => !seen.includes(id)) : [];
  } catch {
    return [];
  }
}
