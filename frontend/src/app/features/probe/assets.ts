import { SectionId } from './levels';
import { LineId } from './probe-lines';

/**
 * Bilder und Aufnahmen des Probestücks liegen in einer privaten Welt und kommen nie ins Frontend
 * (Critical Rule 6). Hier steht nur, unter welcher Asset-Kennung was liegt. Ohne Welt, ohne
 * Zugriff oder bei fehlendem Eintrag gelten die gezeichneten Formen.
 */
export const PROBE_WORLD_ID: string | null = '6ec32088ff6a4c49fb076aa6775fd507';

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
export type RowName = 'facade.row.b' | 'facade.row.c';

/** Hohe Häuser, schmal oder zu zweit: mit ihnen gewinnt die Straße Höhe. */
export type TallName = 'facade.tall.slim.a' | 'facade.tall.slim.b' | 'facade.tall.wide';

export type ImageName =
  | FacadeName
  | RowName
  | TallName
  | `far.${SectionId}`
  | `near.${SectionId}`
  | 'foreground.chimney'
  | 'prop.balloon'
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

export const IMAGE_ASSETS: Readonly<Partial<Record<ImageName, string>>> = {
  'facade.bakery': '241e923b98c0a8d473fb205cdfbb0002.webp',
  'facade.draper': 'c7db433ccddbb1522b6429c4b0000002.webp',
  'facade.theatre': 'fafab71c0ed33a7d0889b770cfdd0002.webp',
  'facade.merchant': 'f68ec2454740b594f379383b01cb0002.webp',
  'facade.atelier': 'f6b0f3a0438108167d7f3526e0e10002.webp',
  'facade.bakery.b': 'a138378eb355d3fd897a880da1c60002.webp',
  'facade.draper.b': 'a76de522058c6edc4cfdc87f37ff0002.webp',
  'facade.theatre.b': '72f25c57b4476dd7a53085773ae00002.webp',
  'facade.merchant.b': 'a7f94704e3995be5e818df30d76d0002.webp',
  'facade.atelier.b': 'b719ba4886985178ee1a56116b110002.webp',
  'facade.tower': '8df5e2fde3f97f6d94dd619a29a20002.webp',
  'facade.yard': '99c24031de4bcd343e214150da8e0002.webp',
  'facade.row.b': '51c6dd02e6455e6a21ac072344c00002.webp',
  'facade.row.c': '3004476da1fc17de7961085dec280002.webp',
  'facade.tall.slim.a': '06f8b73eed16941db2fe12377b820002.webp',
  'facade.tall.slim.b': 'f5ee42442b7093fddc8b2918a78d0002.webp',
  'facade.tall.wide': 'e74ecf655e41732268a4a418834b0002.webp',
  'foreground.chimney': '9a33a47e2c8f7d20afda8f710d050002.webp',
  'prop.balloon': 'fe2f24feda0e90ff33e2e3b73d6a0002.webp',
  'romy.stand': '12e0f92a588a8ae9a968450576430002.webp',
  'romy.blink': '275b1bbc89bde1e480d786d17a590002.webp',
  'romy.jump': '192d5bfc878e38f5c5cad59e94020002.webp',
  'romy.glide': '78cd959ccb9399e48dd52e6ac6d00002.webp',
  'romy.yawn': '6b20783dc72802e28e8173f529ad0002.webp',
  'romy.phone': '61a0e00902fb88cc1e4b162bcd650002.webp',
  'romy.curl': 'e0e289255c427bc6893008f3739c0002.webp',
  'romy.sit': '1e55b7e5cebb4547801bccbad7a90002.webp',
  zwirn: '832b01c716c8194be11c40936d1f0002.webp',
  critter: '29661dd077a1906d97287e9b2d360002.webp',
  'tile.awning': 'b6ca6ab0cc52ee7cc5b5a60339350002.webp',
  'tile.chimney': 'cb3769191d6ed169e844acf287b50002.webp',
  'tile.box': '03aa625da0fd0f6f3e5a97ad78c80002.webp',
  'tile.boxOpen': '13d83eb67808c2f92c41844ad0a40002.webp',
  'tile.crate': '3fff24eda07cb8ee96fe32322e870002.webp',
  'find.thread': 'a6d3634f11c0070d1b07ba9a572f0002.webp',
  'find.button': '9484e43eb583c165006a01e145680002.webp',
  'power.magnet': '34fb37da42f9cf9cb835950b01620002.webp',
  'power.shoes': '01653941760044e80c4ec2e8986d0002.webp',
  'power.giant': 'bd2f1798aff91f68250bcc35496c0002.webp',
  'atelier.room': 'e3ffefc1795d5dcfdc259b4a7f100002.webp',
  'umbrella.broken': '6224c74fdf3dddc840c111f83bd20002.webp',
  'umbrella.fixed': 'e35cbdc386d109bcb4170b387a5e0002.webp',
  'lantern.broken': 'c129216d64c5aac24013e8eea8620002.webp',
  'lantern.fixed': '9879ba8ad783e78a5a06e41940ca0002.webp',
  'furniture.nest': 'c4a1283c4ac9a145d62b8c89e1c00002.webp',
  'furniture.lights': 'cb5988819b799ba7e0441178f3aa0002.webp',
  'furniture.player': '6439ea2050fc9e5ed40ea186d9000002.webp',
  'far.roofs': '8c8cfc717862b11acd32180185cb0002.webp',
  'far.tower': '78e3b9dc4bbed30181070b2268830002.webp',
  'far.yard': '90bd432d7309680925f1462be3d40002.webp',
  'near.roofs': 'ee1791e06a4f9578d021a8960f540002.webp',
  'near.tower': 'f8d101c9a3474346831c76322e160002.webp',
  'near.yard': '4a9d00181eaf3ed890dc6adaee3f0002.webp',
};

export const VOICE_ASSETS: Readonly<Partial<Record<LineId, string>>> = {
  home: '055d45cffa755e3dd6efdd8e64fa0002.mp3',
  'first-thread': 'fd2271430a1b5636f4ba674c2ab50002.mp3',
  'first-house': '730dfdbec2f66900096c4e01bb670002.mp3',
  hatch: '45bc9882429335709e3cb5918a960002.mp3',
  yard: '730c3b56daca69b0f6f3c9a312010002.mp3',
  choose: 'c3fb49768247c26e7d4a456531f70002.mp3',
  umbrella: '22a98f0d13bcbde9a285bccf739d0002.mp3',
  lantern: 'ca3fbfa4bd282d27563ea57710f60002.mp3',
  finale: 'bb34d0858f01b328825e621721670002.mp3',
};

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
  'prop.balloon',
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
