import { WorldLook } from '../models/content.types';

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
export function lookVariables(look: WorldLook | null): Readonly<Record<string, string>> {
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
  };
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
