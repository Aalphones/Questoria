import { Cell, Level, parseLevel } from '../events/platformer/level';
import type { ImageName } from './assets';

/**
 * Die drei Abschnitte des Probestücks als Textzeilen (Zeichen siehe `parseLevel`) mit dem, was
 * danebensteht: Häuser, Ziele der Türen, dunkle Stellen. `tools/platformer/probe.cjs` prüft, dass
 * jeder Abschnitt mit seiner Kraft zu schaffen ist und ohne sie nicht.
 */

export type SectionId = 'roofs' | 'tower' | 'yard';

export const SECTION_IDS: readonly SectionId[] = ['roofs', 'tower', 'yard'];

/** Aussehen eines Hauses, gezeichnet in `probe-house-art.ts`. */
export type HouseLook =
  | 'bakery'
  | 'draper'
  | 'theatre'
  | 'merchant'
  | 'atelier'
  | 'belltower'
  | 'oldtown'
  | 'dyer'
  | 'well'
  | 'tanner'
  | 'steward';

/** Ein Spaltenbereich. Jeder Faden gehört zu genau dem Haus, in dessen Spalten er hängt. */
export interface House {
  readonly name: string;
  readonly from: number;
  /** Letzte Spalte, sie gehört dazu. */
  readonly to: number;
  readonly look: HouseLook;
  /** Mitte des Fensters, das am Ende leuchtet und aus dem jemand winkt. */
  readonly window: { readonly x: number; readonly y: number };
}

export interface DoorTarget {
  readonly to: SectionId | 'atelier';
  /** Spalte des Haltepunkts, an dem die Figur dort ankommt. Ohne Angabe ist es der Start. */
  readonly arrivalColumn?: number;
}

/** Ein ganzes Haus: sein Bild steht in voller Breite vom First bis zum Boden des Levels. */
export interface Building {
  /** Erste Spalte; ihre oberste feste Kachel ist der First. */
  readonly left: number;
  readonly width: number;
  readonly image: ImageName;
}

/** Rechteck in Kacheln, in dem ohne Laterne fast nichts zu sehen ist. */
export interface DarkArea {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface Section {
  readonly id: SectionId;
  readonly level: Level;
  readonly houses: readonly House[];
  /** Von links nach rechts, in derselben Reihenfolge wie `level.doors`. */
  readonly doorTargets: readonly DoorTarget[];
  readonly darkness: readonly DarkArea[];
  /** Laternen, die am Ende nacheinander angehen und die Dunkelheit vertreiben. */
  readonly lamps: readonly Cell[];
  /** Ab dieser Spalte gehen sie an. */
  readonly lampsFromColumn: number;
  /** Ganze Häuser; leer, wo der Abschnitt aus Mauern und Räumen besteht. */
  readonly buildings: readonly Building[];
}

/** Hier steht Romy, wenn sie aus dem Atelier kommt. */
export const ATELIER_ARRIVAL_COLUMN = 115;

/**
 * Die Dächer sind eine Straße aus ganzen Häusern: jedes steht für sich auf dem Boden, Höhe kommt
 * nur durch höhere Häuser. Der Hauptweg führt immer nach rechts und braucht keinen Sprung über
 * drei Kacheln. Die Turmluke hängt am Ballon über dem Aufwind, der Hofeinstieg über Leuchtstufen
 * im Dunkeln: beide sind zu sehen, aber ohne Kraft unerreichbar.
 */
const ROOFS_ROWS: readonly string[] = [
  '..................................................................................................................................',
  '..................................................................................................................................',
  '..................................................................................................................................',
  '..................................................................................................................................',
  '..................................................................................................................................',
  '.........................................................................................uuu......................T...............',
  '.........................................................................................uuu.T...................ll...............',
  '.........................................................................................uuu===...................................',
  '.........................................................................................uuu..................ll..................',
  '............................................................oo..........................Fuuu.................................oo...',
  '........................M...............o*o.........ooo.......*...................*..o...uuu...............ll.....................',
  '..........?....................o....oo.......G..o..........ooo.oo.................o......uuu.............................o.#######',
  '..................ooo.........o.o.......###.........xxx..oo.............oo.....o..o..C...uuu...........ll.o..........T.....#######',
  '........oo..o.........o....C......o.##..###oooo.ooo.xoxoo..######....oo.......w.....##########.....o.....o.o....o...##############',
  '.....oo.........##############......##..###....C....xox....######..C......#######...##########.......C.............C##############',
  '...S...#######..##############...########################..#############..#######...##########...########...######################',
  '##############..##############...########################..#############..#######~~~##########...########...######################',
  '##############..##############...########################..#############..#######...##########...########...######################',
  '##############..##############...########################..#############..#######...##########...########...######################',
  '##############..##############...########################..#############..#######...##########...########...######################',
  '##############^^##############^^^########################^^#############^^#######^^^##########^^^########^^^######################',
  '##############^^##############^^^########################^^#############^^#######^^^##########^^^########^^^######################',
];

/** Je ein Bild je Haus der Dächer, von links nach rechts. Die Höhe steht in den Kacheln. */
const ROOFS_BUILDINGS: readonly Building[] = [
  { left: 0, width: 7, image: 'facade.bakery' },
  { left: 7, width: 7, image: 'facade.bakery.b' },
  { left: 16, width: 14, image: 'facade.row.b' },
  { left: 33, width: 7, image: 'facade.draper' },
  { left: 40, width: 3, image: 'facade.tall.slim.a' },
  { left: 43, width: 14, image: 'facade.row.c' },
  { left: 59, width: 6, image: 'facade.theatre' },
  { left: 65, width: 7, image: 'facade.merchant' },
  { left: 74, width: 7, image: 'facade.merchant.b' },
  { left: 84, width: 3, image: 'facade.tall.slim.b' },
  { left: 87, width: 7, image: 'facade.draper.b' },
  { left: 97, width: 8, image: 'facade.tall.wide' },
  { left: 108, width: 8, image: 'facade.theatre.b' },
  { left: 116, width: 7, image: 'facade.atelier' },
  { left: 123, width: 7, image: 'facade.atelier.b' },
];

/** Turm von unten nach oben, danach der Gleitflug vom Glockenstuhl zurück aufs Dach. */
const TOWER_ROWS: readonly string[] = [
  '#################............................',
  '#............................................',
  '#............M...............................',
  '#........bb..................................',
  '#........bb..................................',
  '#........ob...C..............................',
  '#*.......bb.#######.o........................',
  '#=.aa....bb....##.....o......................',
  '#..aa....bo....##.......o....................',
  '#..oa....bb....##.........o..................',
  '#..aa....bb....##...........o................',
  '#..aa..........##.............o..............',
  '#..aa.?........##...............o.o..........',
  '#..ao..........##...................o........',
  '#..aa.......uu.##............................',
  '#..aa....C..uu.##............................',
  '###########.uu.##............................',
  '#...........uo.##.....................C....T.',
  '#...........uu.##....................########',
  '#.uuu.......uu.##....................########',
  '#.uuu.......uu.##....................########',
  '#.uou..o....ou.##....................########',
  '#.uuu.......uu.##....................########',
  '#.uuu.......uu.##....................########',
  '#.uuu.......uu.##^^^^^^^^^^^^^^^^^^^^########',
  '#.uou..........##############################',
  '#.uuu..........##############################',
  '#.uuu.uuu.o.C.o##############################',
  '#.....uuu####################################',
  '#.....uou......##############################',
  '#.....uuu......##############################',
  '#.....uou......##############################',
  '#.....uuu......##############################',
  '#.....uuu......##############################',
  '#T..S.uuu......##############################',
  '#############################################',
  '#############################################',
  '#############################################',
];

/** Der Hof: Mauer, dunkler Graben, Dunkelglas über der Rinne mit den Schnittlingen, letzter Graben. */
const YARD_ROWS: readonly string[] = [
  '..........................................................................................',
  '..........................................................................................',
  '..........................................................................................',
  '..........................................................................................',
  '..........................................................................................',
  '........................................*.................................................',
  '..........................................................................o........?......',
  '...............o...................o...ll..............................o..................',
  '..............................o.............................................o.............',
  '............o..##..................ll...............................o..ll........C...o.T..',
  '............ll.##........o......o........o.................o.C..o..........lll.###########',
  '.........o.....##..C.......o...lll...o.....C..o...o..o..o...######.ll..........###########',
  '........lll....#########..lll.......lll...######LLLLLLLLLLLL######.............###########',
  '.T..S.o........#########..................######............######.............###########',
  '########################..................######l...........######.............###########',
  '########################..................######............######.............###########',
  '########################..................######..W.......W.######.............###########',
  '########################^^^^^^^^^^^^^^^^^^########################^^^^^^^^^^^^^###########',
];

const TOWER_CLIMB_COLUMNS = 17;

const SECTIONS: Readonly<Record<SectionId, Section>> = {
  roofs: {
    id: 'roofs',
    level: parseLevel(ROOFS_ROWS),
    houses: [
      { name: 'Bäckerei', from: 0, to: 15, look: 'bakery', window: { x: 10, y: 18.4 } },
      { name: 'Tuchhaus', from: 16, to: 42, look: 'draper', window: { x: 26, y: 17.6 } },
      { name: 'Theater', from: 43, to: 64, look: 'theatre', window: { x: 46, y: 18.4 } },
      { name: 'Kaufhaus', from: 65, to: 96, look: 'merchant', window: { x: 77, y: 17.6 } },
      { name: 'Atelierhaus', from: 97, to: 129, look: 'atelier', window: { x: 126.5, y: 14.6 } },
    ],
    doorTargets: [{ to: 'tower' }, { to: 'yard' }, { to: 'atelier' }],
    darkness: [
      { left: 105, right: 108, top: 15.4, bottom: 22 },
      { left: 101, right: 117, top: 4, bottom: 12.6 },
    ],
    lamps: [],
    lampsFromColumn: Infinity,
    buildings: ROOFS_BUILDINGS,
  },
  tower: {
    id: 'tower',
    level: parseLevel(TOWER_ROWS, { climbColumns: TOWER_CLIMB_COLUMNS }),
    houses: [
      { name: 'Glockenturm', from: 0, to: 18, look: 'belltower', window: { x: 6.8, y: 9 } },
      { name: 'Unterstadt', from: 19, to: 44, look: 'oldtown', window: { x: 40.5, y: 20.4 } },
    ],
    doorTargets: [
      { to: 'roofs', arrivalColumn: 101 },
      { to: 'roofs', arrivalColumn: 101 },
    ],
    darkness: [],
    lamps: [],
    lampsFromColumn: Infinity,
    buildings: [],
  },
  yard: {
    id: 'yard',
    level: parseLevel(YARD_ROWS),
    houses: [
      { name: 'Färberhaus', from: 0, to: 23, look: 'dyer', window: { x: 5.5, y: 8.5 } },
      { name: 'Brunnenhaus', from: 24, to: 47, look: 'well', window: { x: 44.5, y: 8 } },
      { name: 'Gerberhaus', from: 48, to: 65, look: 'tanner', window: { x: 62.5, y: 8 } },
      { name: 'Hofmeisterei', from: 66, to: 89, look: 'steward', window: { x: 85.4, y: 5.4 } },
    ],
    doorTargets: [
      { to: 'roofs', arrivalColumn: 115 },
      { to: 'roofs', arrivalColumn: 115 },
    ],
    darkness: [{ left: 0, right: 90, top: -12, bottom: 18 }],
    lamps: [6, 20, 29, 38, 45, 55, 63, 70, 77, 83].map((column: number): Cell => ({
      column,
      row: 4,
    })),
    lampsFromColumn: 80,
    buildings: [],
  },
};

export function sectionOf(id: SectionId): Section {
  return SECTIONS[id];
}

export function houseAt(section: Section, column: number): House | undefined {
  return section.houses.find((house: House) => column >= house.from && column <= house.to);
}
