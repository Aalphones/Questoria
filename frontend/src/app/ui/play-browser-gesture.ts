/** Browser drag/callout policy for player surfaces only; explicit DnD and copy affordances survive. */
export function suppressPlayBrowserGesture(target: EventTarget | null, type: string): boolean {
  if (type !== 'contextmenu' && type !== 'dragstart') return false;
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  if (!element?.closest('[data-game-surface]')) return false;
  if (element.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), pre, code, samp, kbd, [data-selectable]")) return false;
  // Card Duel has real native drag & drop on explicitly draggable cards.
  // Plain pictures/links have browser drag defaults but are not game controls.
  return type !== 'dragstart' || !element.closest("[draggable='true']");
}
