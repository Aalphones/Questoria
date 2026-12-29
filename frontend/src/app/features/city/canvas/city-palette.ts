/** Farben der Zeichenfläche, einmal aus den Zweck-Tokens gelesen (`_tokens.scss`). */
export interface CityPalette {
  readonly ground: string;
  /** Liegt als Tönung über dem Bodenbild, damit die Gebäude davor stehen. */
  readonly groundTone: string;
  readonly road: string;
  readonly roadEdge: string;
  readonly water: string;
  readonly waterShade: string;
  readonly waterGlint: string;
  readonly shore: string;
  readonly bridge: string;
  /** Tönung geschlossener Viertel und des Umlands. */
  readonly closedTone: string;
  readonly grid: string;
  readonly valid: string;
  readonly invalid: string;
  readonly selected: string;
  readonly influence: string;
  readonly influenceEdge: string;
  readonly cursorInner: string;
  readonly cursorOuter: string;
  readonly scaffold: string;
  readonly scaffoldPlank: string;
  readonly bubble: string;
  readonly bubbleEdge: string;
  readonly labelGround: string;
  readonly labelText: string;
  readonly leaf: string;
  readonly leafDark: string;
  readonly trunk: string;
  readonly stone: string;
  readonly stoneLight: string;
  readonly petalGold: string;
  readonly petalPale: string;
  readonly petalRed: string;
  readonly fencePost: string;
  readonly fenceRail: string;
  readonly planHome: string;
  readonly planWork: string;
  readonly planStar: string;
  readonly planOther: string;
  readonly planLine: string;
  readonly planSign: string;
  readonly fontFamily: string;
}

const TOKEN_BY_FIELD: Readonly<Record<Exclude<keyof CityPalette, 'fontFamily'>, string>> = {
  ground: '--color-city-ground',
  groundTone: '--color-city-ground-tone',
  road: '--color-city-road',
  roadEdge: '--color-city-road-edge',
  water: '--color-city-water',
  waterShade: '--color-city-water-shade',
  waterGlint: '--color-city-water-glint',
  shore: '--color-city-shore',
  bridge: '--color-city-bridge',
  closedTone: '--color-city-closed-tone',
  grid: '--color-city-grid',
  valid: '--color-city-valid',
  invalid: '--color-city-invalid',
  selected: '--color-city-selected',
  influence: '--color-city-influence',
  influenceEdge: '--color-city-influence-edge',
  cursorInner: '--look-focus-inner',
  cursorOuter: '--look-focus-outer',
  scaffold: '--color-city-scaffold',
  scaffoldPlank: '--color-city-scaffold-plank',
  bubble: '--color-city-bubble',
  bubbleEdge: '--color-city-bubble-edge',
  labelGround: '--look-ground',
  labelText: '--look-text',
  leaf: '--color-city-leaf',
  leafDark: '--color-city-leaf-dark',
  trunk: '--color-city-trunk',
  stone: '--color-city-stone',
  stoneLight: '--color-city-stone-light',
  petalGold: '--color-city-petal-gold',
  petalPale: '--color-city-petal-pale',
  petalRed: '--color-city-petal-red',
  fencePost: '--color-city-fence-post',
  fenceRail: '--color-city-fence-rail',
  planHome: '--color-city-plan-home',
  planWork: '--color-city-plan-work',
  planStar: '--color-city-plan-star',
  planOther: '--color-city-plan-other',
  planLine: '--color-city-plan-line',
  planSign: '--color-city-plan-sign',
};

/** Erst aufrufen, wenn die Stile des Hosts angewendet sind. */
export function readCityPalette(host: HTMLElement): CityPalette {
  const style = getComputedStyle(host);
  const colors = Object.fromEntries(
    Object.entries(TOKEN_BY_FIELD).map(([field, token]: [string, string]) => [
      field,
      style.getPropertyValue(token).trim(),
    ]),
  ) as Record<keyof typeof TOKEN_BY_FIELD, string>;

  return { ...colors, fontFamily: style.fontFamily };
}
