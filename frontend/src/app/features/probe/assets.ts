import { SectionId } from './levels';
import { LineId } from './probe-lines';

/**
 * Bilder und Aufnahmen des Probestücks liegen in einer privaten Welt und kommen nie ins Frontend
 * (Critical Rule 6). Hier steht nur, unter welcher Asset-Kennung was liegt. Ohne Welt, ohne
 * Zugriff oder bei fehlendem Eintrag gelten die gezeichneten Formen.
 */
export const PROBE_WORLD_ID: string | null = null;

export type FacadeName =
  | 'facade.bakery'
  | 'facade.draper'
  | 'facade.theatre'
  | 'facade.merchant'
  | 'facade.atelier'
  | 'facade.bakery.b'
  | 'facade.draper.b'
  | 'facade.theatre.b'
  | 'facade.merchant.b'
  | 'facade.atelier.b'
  | 'facade.tower'
  | 'facade.yard';

/** Aneinandergebaute Häuser als ein Bild, mit durchgehendem First. */
export type RowName = 'facade.row.a' | 'facade.row.b' | 'facade.row.c';

/** Hohe Häuser, die hinter den Dächern stehen: ihr First ist ein oberer Weg. */
export type TallName = 'facade.tall.slim.a' | 'facade.tall.slim.b' | 'facade.tall.wide';

export type ImageName =
  | FacadeName
  | RowName
  | TallName
  | `far.${SectionId}`
  | `near.${SectionId}`
  | 'foreground.chimney'
  | 'romy.stand'
  | 'romy.blink'
  | 'romy.jump'
  | 'romy.glide'
  | 'romy.yawn'
  | 'romy.phone'
  | 'romy.curl'
  | 'romy.sit'
  | 'zwirn'
  | 'critter'
  | 'tile.awning'
  | 'tile.chimney'
  | 'tile.box'
  | 'tile.boxOpen'
  | 'tile.crate'
  | 'find.thread'
  | 'find.button'
  | 'power.magnet'
  | 'power.shoes'
  | 'power.giant'
  | 'atelier.room'
  | 'umbrella.broken'
  | 'umbrella.fixed'
  | 'lantern.broken'
  | 'lantern.fixed'
  | 'furniture.nest'
  | 'furniture.lights'
  | 'furniture.player';

export const IMAGE_ASSETS: Readonly<Partial<Record<ImageName, string>>> = {};

export const VOICE_ASSETS: Readonly<Partial<Record<LineId, string>>> = {};

/** Was die Dächer vor dem ersten Schritt brauchen. Alles andere folgt im Hintergrund. */
export const FIRST_IMAGES: readonly ImageName[] = [
  'far.roofs',
  'near.roofs',
  'foreground.chimney',
  'facade.bakery',
  'facade.draper',
  'facade.theatre',
  'facade.merchant',
  'facade.atelier',
  'facade.bakery.b',
  'facade.draper.b',
  'facade.theatre.b',
  'facade.merchant.b',
  'facade.atelier.b',
  'facade.row.a',
  'facade.row.b',
  'facade.row.c',
  'facade.tall.slim.a',
  'facade.tall.slim.b',
  'facade.tall.wide',
  'romy.stand',
  'romy.blink',
  'romy.jump',
  'zwirn',
  'critter',
  'tile.awning',
  'tile.chimney',
  'tile.box',
  'tile.boxOpen',
  'tile.crate',
  'find.thread',
  'find.button',
  'power.magnet',
  'power.shoes',
  'power.giant',
];
