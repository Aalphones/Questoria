import {
  PokemonCatchConfig,
  PokemonCatchSpeed,
  PokemonCatchTarget,
} from '../../../models/content.types';

const SPEEDS = ['langsam', 'normal', 'schnell'] as const;

/**
 * Wo der Wurf gerade steht. `zieht` heißt: ein Finger hält den Ball und zieht
 * ihn mit. `fliegt` sperrt jeden weiteren Auslöser, `zurueck` ist der kurze
 * Rückweg nach einem Fehlwurf, `gefangen` läuft die Fangsequenz.
 */
export type ThrowState = 'bereit' | 'zieht' | 'fliegt' | 'zurueck' | 'gefangen';

/** Ein Messpunkt des Wischers — Ort und Zeitstempel des Zeigers. */
export interface FlickSample {
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

/** Was aus einem losgelassenen Wischer wird: Richtung, Weite, Flugzeit. */
export interface Flick {
  readonly x: number;
  readonly y: number;
  readonly distance: number;
  readonly durationMs: number;
}

/**
 * Die drei Plätze, zwischen denen das Ziel springt — links, Mitte, rechts.
 * Es läuft nicht durch, es steht und wechselt (wie in Let's Go).
 */
export const TARGET_SLOTS = ['links', 'mitte', 'rechts'] as const;
export type TargetSlot = (typeof TARGET_SLOTS)[number];

/** Ab diesem Wurf wird es leichter: Ziel wechselt halb so oft, Trefferfläche doppelt. */
export const EASY_FROM_THROW = 4;

/** Ab diesem Wurf trifft jeder Ball, egal wohin gewischt wurde. */
export const GUARANTEED_FROM_THROW = 5;

/**
 * Trefferfläche als Anteil der Ziel-Kastengröße, von der Mitte aus gemessen:
 * 0.5 ist genau der Kasten, alles darüber ein Rand drumherum.
 */
export const HIT_TOLERANCE_SHARE = 0.5;

/**
 * Langsamer als das gilt nicht als Wurf. Ein Antippen oder ein zaghaftes
 * Schubsen soll keinen Ball kosten — sonst verbraucht ein Kind seine Würfe,
 * ohne je geworfen zu haben.
 */
export const MIN_FLICK_SPEED = 320;

/**
 * Aus Wischgeschwindigkeit wird Flugweite: so viele Sekunden trägt der Schwung
 * den Ball weiter. Ein zügiger Wischer (~2000 px/s) kommt damit gut 600 px
 * weit — quer über die Bühne.
 */
export const FLICK_REACH_SECONDS = 0.32;

/**
 * Nur die letzten Millisekunden des Wischers zählen. Wer erst zielt und dann
 * schnippt, soll am Schnipp gemessen werden und nicht am Zielen davor.
 */
export const FLICK_SAMPLE_WINDOW_MS = 90;

/** Flugweite bleibt zwischen diesen Anteilen der Bühnenhöhe. */
export const MIN_REACH_SHARE = 0.25;
export const MAX_REACH_SHARE = 1.6;

/** Scheitel des Bogens als Anteil der Flugweite. */
export const ARC_SHARE = 0.22;

/** Flugzeit aus der Weite: so viele Pixel je Sekunde, gedeckelt nach beiden Seiten. */
export const FLIGHT_PIXELS_PER_SECOND = 1500;
export const MIN_FLIGHT_MS = 320;
export const MAX_FLIGHT_MS = 850;

/** So lange braucht der Ball zurück an seinen Platz, bevor er wieder greifbar ist. */
export const RETURN_MS = 320;

/**
 * Wie lange das Ziel auf einem Platz stehen bleibt, bevor es zum nächsten
 * springt — je `speed` aus dem Content. Dazu kommt ein Zufallsanteil, damit
 * der Wechsel nicht abzählbar wird und das Kind wirklich hinsehen muss.
 */
export const DWELL_MS: Record<PokemonCatchSpeed, number> = {
  langsam: 3400,
  normal: 2400,
  schnell: 1600,
};

/** Zufallsanteil auf die Standzeit, als Anteil der Standzeit selbst. */
export const DWELL_JITTER_SHARE = 0.35;

/** So lange steht die Ansage über der Bühne, danach blendet sie aus. */
export const INTRO_VISIBLE_MS = 7000;

/**
 * Taugt die aufgelöste Konfiguration überhaupt als Fangspiel? Ohne mindestens
 * ein Ziel stünde eine leere Bühne da (Phase-1-AK 3) — das gehört in den
 * Fehlerpfad des Gerüsts, nicht auf den Bildschirm.
 */
export function isPokemonCatchConfig(config: unknown): config is PokemonCatchConfig {
  const candidate = config as Partial<PokemonCatchConfig> | null;
  const targets = candidate?.targets;

  if (!Array.isArray(targets) || targets.length === 0 || !targets.every(isPokemonCatchTarget)) {
    return false;
  }

  if (typeof candidate?.ball !== 'string' || candidate.ball.length === 0) {
    return false;
  }

  if (candidate.ball_blink !== undefined && typeof candidate.ball_blink !== 'string') {
    return false;
  }

  if (typeof candidate.intro !== 'string' || candidate.intro.length === 0) {
    return false;
  }

  return (SPEEDS as readonly string[]).includes(candidate.speed as string);
}

function isPokemonCatchTarget(target: unknown): target is PokemonCatchTarget {
  const candidate = target as Partial<PokemonCatchTarget> | null;

  return typeof candidate?.sprite === 'string' && typeof candidate?.name === 'string';
}


/** Normalisierte Kreis-/Ellipsengeometrie der sichtbaren Zielringe. */
export function landingQuality(deltaX: number, deltaY: number, radiusX: number, radiusY: number): 'Volltreffer' | 'Treffer' | null {
  if (radiusX <= 0 || radiusY <= 0) return null;
  const distance = Math.hypot(deltaX/radiusX, deltaY/radiusY);
  return distance <= .45 ? 'Volltreffer' : distance <= 1 ? 'Treffer' : null;
}

/**
 * Ein Wischer reagiert über die sichtbare Bühnengröße relativ zur Handbewegung.
 * Kleine Displays brauchen keine hohen Desktop-Pixelgeschwindigkeiten. Ein
 * bewusst bis zum Ziel gezogener und dort losgelassener Ball darf auch ohne
 * Schnippgeschwindigkeit landen. Bloßes Tippen bleibt ein Nicht-Wurf.
 */
export function estimateFlick(
  samples: readonly FlickSample[], offset: {x:number;y:number}, stageHeight:number, touch:boolean,
): Flick | null {
  const end=samples.at(-1), origin=samples[0];
  if (!end || !origin) return null;
  const height=Math.max(120,stageHeight);
  const dragged=Math.hypot(offset.x,offset.y);
  const minimumDrag=Math.min(32,Math.max(14,height*.06));
  if (touch && dragged<minimumDrag) return null;
  const first=samples.find(sample=>end.time-sample.time <= FLICK_SAMPLE_WINDOW_MS && end.time>sample.time) ?? origin;
  const elapsed=(end.time-first.time)/1000;
  const vx=elapsed>0?(end.x-first.x)/elapsed:0;
  const vy=elapsed>0?(end.y-first.y)/elapsed:0;
  const speed=Math.hypot(vx,vy);
  const minimumSpeed=touch?Math.min(MIN_FLICK_SPEED,Math.max(115,height*.55)):MIN_FLICK_SPEED;
  const duration=(distance:number):number=>Math.min(MAX_FLIGHT_MS,Math.max(MIN_FLIGHT_MS,distance/FLIGHT_PIXELS_PER_SECOND*1000));
  if (!Number.isFinite(speed) || !Number.isFinite(dragged)) return null;
  if (speed<minimumSpeed) {
    // Halten und loslassen nach einem langen, bewussten Zielzug: sichtbar am
    // Berührungsort landen, nicht wegen des letzten stationären Samples scheitern.
    if(touch && dragged>=height*.18) return {...offset,distance:0,durationMs:MIN_FLIGHT_MS};
    return null;
  }
  const lower=height*(touch ? .1 : MIN_REACH_SHARE);
  const upper=height*(touch ? 1.05 : MAX_REACH_SHARE);
  // Bei langen Touchgesten reduziert sich der zusätzliche Schwung.
  const touchFactor=touch?Math.max(.22,1-dragged/height):1;
  const reach=Math.min(upper,Math.max(lower,speed*FLICK_REACH_SECONDS*touchFactor));
  return {x:offset.x+vx/speed*reach,y:offset.y+vy/speed*reach,distance:reach,durationMs:duration(reach)};
}

/** Visual ring cycles while the ball is held and freezes at release.
 * Time and visual diameter are the same value used by hitQuality. */
export function catchRingScale(elapsedMs:number,speed:PokemonCatchSpeed):number {
  const period={langsam:2200,normal:1700,schnell:1200}[speed];
  return 1-.72*((Math.max(0,elapsedMs)%period)/period);
}
