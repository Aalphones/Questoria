import { WorldLook, WorldUiArt } from '../models/content.types';

/** Dieselben zwei Schriftfarben und dieselbe Schwelle prüft `LookRules.php`, nur gemeinsam ändern. */
const DARK_INK = '#14202c';
const LIGHT_INK = '#fbf4e6';
const MINIMUM_CONTRAST = 4.5;

const TITLE_FONTS: Readonly<Record<WorldLook['title_font'], string>> = {
  figtree: "700 1em/1.1 'Figtree', system-ui, sans-serif",
  caprasimo: "400 1em/1.1 'Caprasimo', system-ui, sans-serif",
};

const RADII: Readonly<Record<WorldLook['corner'], string>> = {
  sharp: '0.5rem',
  soft: '0.875rem',
  round: '1.25rem',
};

const SEAMS: Readonly<Record<WorldLook['seam'], string>> = {
  none: '0 none',
  stitch: '2px dashed',
  double: '3px double',
};

type Channels = readonly [number, number, number];

/**
 * Werte für die `--look-*`-Tokens. Ohne Weltkleid leer, dann gelten die neutralen Werte aus
 * `_tokens.scss`.
 */
export function lookVariables(look: WorldLook | null, urlOf?: (id: string) => string): Readonly<Record<string, string>> {
  if (look === null) {
    return {};
  }

  const text = inkOn(look.ground);
  const onSurface = inkOn(look.surface);
  const onPrimary = inkOn(look.primary);

  return {
    '--look-ground': look.ground,
    '--look-text': text,
    '--look-muted': readableOn(look.ground, mix(text, look.ground, 0.2)),
    '--look-mark': readableOn(look.ground, look.primary),
    '--look-surface': look.surface,
    '--look-on-surface': onSurface,
    '--look-line': mix(look.surface, onSurface, 0.3),
    '--look-primary': look.primary,
    '--look-on-primary': onPrimary,
    '--look-paper': look.paper,
    '--look-on-paper': inkOn(look.paper),
    '--look-title-font': TITLE_FONTS[look.title_font],
    '--look-radius': RADII[look.corner],
    '--look-seam': SEAMS[look.seam],
    '--look-seam-color': mix(look.primary, onPrimary, 0.5),
    ...artVariables(look.ui_art, urlOf, artInk(look.ui_art_ink?.button,onPrimary), look.primary, artInk(look.ui_art_ink?.panel,onSurface), artInk(look.ui_art_ink?.caption,inkOn(look.paper)), artInk(look.ui_art_ink?.story_caption,inkOn(look.paper))),
  };
}

const UI_ART_TOKENS: Readonly<Record<keyof WorldUiArt, string>> = {
  button_surface: 'button', settings_icon:'settings', puzzle_tray: 'puzzle-tray', panel_frame: 'panel', caption_surface: 'caption', story_caption: 'story-caption',
  card_back: 'card-back', booster_pack: 'booster', mix_vessel: 'mix-vessel', mix_stirrer: 'mix-stirrer',
};

function artInk(value:'dark'|'light'|undefined, fallback:string):string {
  return value==='dark'?DARK_INK:value==='light'?LIGHT_INK:fallback;
}

function artVariables(art: WorldUiArt | undefined, urlOf: ((id: string) => string) | undefined,
    buttonInk: string, buttonPrimary: string, panelInk: string, captionInk: string, storyInk: string): Record<string, string> {
  const vars: Record<string, string> = {};
  if (!art || !urlOf) return vars;
  for (const [field, token] of Object.entries(UI_ART_TOKENS)) {
    const id=art[field as keyof WorldUiArt];
    if (!id || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(id)) continue;
    vars[`--look-ui-${token}`]=`url(${JSON.stringify(urlOf(id))})`;
    vars[`--look-ui-${token}-underlay`]='transparent';
    if (token==='button') {
      vars['--look-ui-button-ink']=buttonInk;
      vars['--look-ui-button-seam']='0';
      // A transparent/missing author key must not hide a narrative action on a dark scene.
      // Keep the authored ink, choose an opaque underlay that actually contrasts with it.
      vars['--look-ui-button-fallback']=contrast(buttonPrimary,buttonInk)>=MINIMUM_CONTRAST
        ? buttonPrimary : buttonInk===DARK_INK ? LIGHT_INK : DARK_INK;
    }
    if (token==='panel') vars['--look-ui-panel-ink']=panelInk;
    if (token==='caption') vars['--look-ui-caption-ink']=captionInk;
    if (token==='story-caption') { vars['--look-ui-story-caption-ink']=storyInk; vars['--look-ui-story-caption-underlay']=storyInk===DARK_INK?'#f7ecd5':'#253445'; }
    if (token==='card-back') { vars['--look-ui-card-back-ink']='transparent'; vars['--look-ui-card-back-border']='0'; }
    if (token==='booster') { vars['--look-ui-booster-placeholder']='0'; vars['--look-ui-booster-border']='0'; vars['--look-ui-booster-clip']='inset(14% 0 0 0)'; }
    if (token==='mix-vessel') { vars['--look-ui-vessel-inset']='14%'; vars['--look-ui-vessel-border']='0'; vars['--look-ui-vessel-shadow']='none'; }
    if (token==='mix-stirrer') vars['--look-ui-stirrer-shadow']='none';
  }
  return vars;
}

function inkOn(background: string): string {
  if (contrast(background, DARK_INK) >= contrast(background, LIGHT_INK)) {
    return DARK_INK;
  }

  return LIGHT_INK;
}

/** Abgeleitete Farben sind nicht vom Server geprüft, deshalb fällt zu blasse Schrift auf die volle zurück. */
function readableOn(background: string, color: string): string {
  if (contrast(background, color) >= MINIMUM_CONTRAST) {
    return color;
  }

  return inkOn(background);
}

function contrast(first: string, second: string): number {
  const firstLight = luminance(first);
  const secondLight = luminance(second);

  return (Math.max(firstLight, secondLight) + 0.05) / (Math.min(firstLight, secondLight) + 0.05);
}

/** Relative Leuchtdichte nach WCAG 2. */
function luminance(color: string): number {
  const [red, green, blue] = channels(color).map((channel: number): number => {
    const share = channel / 255;
    if (share <= 0.04045) {
      return share / 12.92;
    }

    return ((share + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function mix(base: string, added: string, share: number): string {
  const addedChannels = channels(added);

  return (
    '#' +
    channels(base)
      .map((channel: number, index: number): string =>
        Math.round(channel + (addedChannels[index] - channel) * share)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

function channels(color: string): Channels {
  const value = Number.parseInt(color.slice(1), 16);

  return [value >> 16, (value >> 8) & 255, value & 255];
}
