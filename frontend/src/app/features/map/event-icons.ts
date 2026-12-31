import { EventType, SCORED_EVENT_TYPES } from '../../models/content.types';

export interface EventIcon {
  readonly name: string;
  /** SVG-Pfad in einem Quadrat von 24 Einheiten, gefüllt gezeichnet. */
  readonly path: string;
}

/** Symbol und Spielart je Eventtyp. Der Typ erzwingt einen Eintrag für jeden. */
export const EVENT_ICONS: Readonly<Record<EventType, EventIcon>> = {
  dialog: { name: 'Gespräch', path: 'M3 4h18v12H10l-5 5v-5H3z' },
  reward: { name: 'Belohnung', path: 'M4 9h16v3H4zm1 4h6v8H5zm8 0h6v8h-6zM12 8 7 3l4 0 1 3 1-3 4 0z' },
  multiple_choice: {
    name: 'Frage',
    path: 'M8 8a4 4 0 1 1 6 3.5c-.8.5-1 1-1 2v.5h-3v-1c0-2 1-2.8 2-3.5.7-.5 1-.8 1-1.500a1 1 0 0 0-2 0zm2 8h3v3h-3z',
  },
  text_input: { name: 'Schreiben', path: 'm3 17 11-11 4 4L7 21H3zM15.500 4.500 17 3l4 4-1.500 1.500z' },
  image_search: { name: 'Suche', path: 'M10 3a7 7 0 1 1-4 12.700L3 21.500 1.500 20l4.800-4A7 7 0 0 1 10 3zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' },
  word_match: { name: 'Zuordnen', path: 'M3 4h7v7H3zm11 9h7v7h-7zM13 6h6v5h-2V8h-4zM5 13h2v3h4v2H5z' },
  memory: { name: 'Memory', path: 'M3 3h8v11H3zm10 7h8v11h-8z' },
  light_sequence: { name: 'Lichter', path: 'M12 2a7 7 0 0 1 4 12.700V17H8v-2.300A7 7 0 0 1 12 2zM8 18.500h8V21l-2 1h-4l-2-1z' },
  sorting: { name: 'Sortieren', path: 'M3 4h7v4H3zm0 6h11v4H3zm0 6h18v4H3z' },
  number_line: { name: 'Zahlen', path: 'M2 11h20v2H2zM5 7h2v10H5zm6 2h2v6h-2zm6-2h2v10h-2z' },
  pokemon_catch: { name: 'Fangen', path: 'M12 2a10 10 0 0 1 10 9h-6a4 4 0 0 0-8 0H2a10 10 0 0 1 10-9zM2 13h6a4 4 0 0 0 8 0h6a10 10 0 0 1-20 0z' },
  platformer: { name: 'Klettern', path: 'M14 2a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM9 8l5 0 2 4 3 1-.7 2-4-1.3-1-1.700-1.500 4 3 2.500V22h-2.300v-2.500l-3.700-3L6 22l-2-1 3-6 1-4-2 1v3H4v-4z' },
  logic_path: { name: 'Weg planen', path: 'M3 3h7v7H3zm11 11h7v7h-7zM14 4h7v7h-3V8h-5V5zM4 13h3v7h5v-3h-2v-3h5v9H4z' },
  attention: { name: 'Aufpassen', path: 'M2 12c4-7 8-8 10-8s6 1 10 8c-4 7-8 8-10 8S6 19 2 12zm10-5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z' },
  card_duel: { name: 'Kartenduell', path: 'M6 3h12v18H6zM9 10l3-3 3 3-3 4z' },
  hill_climb: { name: 'Bergfahrt', path: 'M2 19l7-12 5 7 3-4 5 9H2zm9-15h2l-1 2z' },
  micro_rally: { name: 'RC-Rennen', path: 'M6 4h12l3 5v10h-3v-2H6v2H3V9zm1 2-2 4h14l-2-4zm0 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4zm10 0a2 2 0 1 0 0 4 2 2 0 1 0 0-4z' },
  runner: { name: 'Lauf & Flug', path: 'M12 2a3 3 0 1 1 0 6 3 3 0 1 1 0-6zM9 10l5-1 6 4-2 2-4-2-2 4 5 4-2 2-6-5-3 4H2l5-7 1-3-4 1-2-2z' },
  dress_up: { name: 'Ankleiden', path: 'M8 3l4 2 4-2 6 4-3 5-3-2v11H8V10l-3 2-3-5z' },
  interaction_scene: { name: 'Mitmachen', path: 'M6 3h4v10l2-2 2 2 2-1 3 2v5l-3 3H9l-5-7 2-2 2 2V3z' },
  puzzle: { name: 'Puzzle', path: 'M2 3h7v4h4V3h9v8h-4v4h4v7H12v-4H8v4H2V12h4V8H2z' },
  assembly_composer: { name: 'Werkstatt', path: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z' },
  arrangement: { name: 'Anordnen', path: 'M2 8h6v8H2zm7 0h6v8H9zm7 0h6v8h-6z' },
  quantity_board: { name: 'Mengen', path: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z' },
  grid_puzzle: { name: 'Steinespiel', path: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z' },
  cell_grid: { name: 'Raster', path: 'M2 2h20v20H2zm3 3v6h6V5zm8 0v6h6V5zM5 13v6h6v-6zm8 0v6h6v-6z' },
  measuring_tool: { name: 'Messen', path: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM11 5v8h6v-2h-4V5z' },
  creative: { name: 'Atelier', path: 'M12 2a10 10 0 1 0 0 20h2a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h5a4 4 0 0 0 4-4c0-4-5-8-10-8zm-5 7h3v3H7zm6-4h3v3h-3z' },
  trace_path: { name: 'Nachzeichnen', path: 'M3 19 16 6l3 3L6 22H3zm15-15 2-2 3 3-2 2z' },
  squad_battle: { name: 'Heldenteam', path: 'M12 2l8 3v7c0 5-8 10-8 10S4 17 4 12V5zM11 6v10h2V6z' },
  strategy_simulation: { name: 'Strategie', path: 'M3 4h18v16H3zm2 2v12h14V6zm2 2h3v3H7zm7 4h3v4h-3zm-7 2h4v2H7z' },
  lane_tower: { name: 'Verteidigung', path: 'M12 2l9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6zm-5 8v5h10v-5l-3 2-2-4-2 4z' },
  storybook: { name: 'Bilderbuch', path: 'M2 4h9v16H2zm11 0h9v16h-9z' },
  gesture: { name: 'Zaubern', path: 'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3z' },
  generate: { name: 'Zufall', path: 'M4 4h16v16H4zm3 3v3h3V7zm7 7v3h3v-3zm-3.500-3.500v3h3v-3z' },
  reveal: { name: 'Entdecken', path: 'M12 5c5 0 9 4 10 7-1 3-5 7-10 7S3 15 2 12c1-3 5-7 10-7zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' },
  compose: { name: 'Bauen', path: 'M3 13h8v8H3zm10 0h8v8h-8zM8 3h8v8H8z' },
};

const MEMORY_TYPES: ReadonlySet<EventType> = new Set<EventType>(['memory', 'light_sequence']);

/** Überschrift eines Spezialknotens im Banner. */
export function specialTitle(eventTypes: readonly EventType[] = []): string {
  return eventTypes.some((type: EventType) => MEMORY_TYPES.has(type)) ? 'Gedächtnisspiel' : 'Spezial';
}

/** Nicht gewertete interaktive Ereignisse bekommen ebenfalls ein Spielsymbol. */
const INTERACTIVE_TYPES: ReadonlySet<EventType> = new Set<EventType>([
  'micro_rally', 'hill_climb', 'runner', 'gesture', 'assembly_composer', 'interaction_scene', 'dress_up', 'storybook', 'squad_battle', 'card_duel', 'lane_tower', 'strategy_simulation', 'creative', 'trace_path', 'grid_puzzle',
]);

function hasGameIcon(type: EventType): boolean {
  return SCORED_EVENT_TYPES.has(type) || INTERACTIVE_TYPES.has(type);
}

/** Spielart eines Levels: Klettern, falls enthalten, sonst der erste interaktive Schritt. */
export function levelIcon(eventTypes: readonly EventType[] = []): EventIcon | null {
  const type = eventTypes.includes('platformer') ? 'platformer' : eventTypes.find(hasGameIcon);
  return type === undefined ? null : EVENT_ICONS[type];
}

/** Ein Spezialknoten zeigt, was außer dem Klettern darin steckt. */
export function specialIcon(eventTypes: readonly EventType[] = []): EventIcon | null {
  const type = eventTypes.find(hasGameIcon);
  return type === undefined ? levelIcon(eventTypes) : EVENT_ICONS[type];
}
