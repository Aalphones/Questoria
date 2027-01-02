import { PlatformerLook } from '../../../models/content.types';

/** Tempo der Ebenen als Anteil der Kamerabewegung, von hinten nach vorn. Mehr Ebenen gibt es nicht. */
export const LAYER_SPEEDS = [0.2, 0.45, 0.7] as const;
/** So viele Laufbilder wechseln sich höchstens ab. */
const MAX_RUN_FRAMES = 8;
/** Schrittlänge ohne eigene Angabe, in Kacheln. */
const DEFAULT_STRIDE = 1.7;

export type TileImageName = keyof NonNullable<PlatformerLook['tiles']>;

/** Diese Bilder stecken nach dem Zeichnen in den Streifen der Szenerie. */
export const STATIC_TILES = ['platform', 'solid', 'chimney', 'gutter'] as const;
export type StaticTile = (typeof STATIC_TILES)[number];

/** Ein Abschnitt des Wegs, `from` und `to` sind Spalten und zählen beide mit. */
export interface ClimbSegment {
  readonly from: number;
  readonly to: number;
  readonly name: string;
  readonly facadeUrl: string | null;
}

export interface HeroUrls {
  readonly idle: string | null;
  readonly run: readonly string[];
  /** Kacheln je Durchgang aller Laufbilder. */
  readonly stride: number;
  readonly jump: string | null;
  readonly landing?: string | null;
}

/** Die Ausstattung aus `look`, statt der Kennungen stehen hier Adressen. */
export interface ClimbLook {
  readonly hero: HeroUrls;
  readonly companion: string | null;
  readonly umbrella?: string | null;
  readonly lantern?: string | null;
  readonly segments: readonly ClimbSegment[];
  /** Die hinterste zuerst. */
  readonly layers: readonly string[];
  readonly foreground?:readonly {url:string;heightShare:number}[];
  readonly terrainChunks?: readonly TerrainChunk[];
  readonly tiles: ReadonlyMap<TileImageName, string>;
}

export interface TerrainChunk { readonly url:string;readonly x:number;readonly y:number;readonly width:number;readonly height:number;readonly kind:'solid'|'platform';readonly decorative_overhang?:boolean; }

type LookSegment = NonNullable<PlatformerLook['segments']>[number];

export function climbLook(
  look: PlatformerLook | undefined,
  urlOf: (assetId: string) => string,
): ClimbLook {
  const { hero, companion, umbrella, lantern, segments = [], layers = [], foreground = [], terrain_chunks = [], tiles = {} } = look ?? {};
  const optionalUrl = (assetId: string | undefined): string | null =>
    assetId === undefined ? null : urlOf(assetId);
  const tileUrls = Object.entries(tiles).map(
    ([name, { prop }]: [string, { readonly prop: string }]) =>
      [name as TileImageName, urlOf(prop)] as const,
  );

  return {
    hero: {
      idle: optionalUrl(hero?.idle?.sprite),
      run: (hero?.run ?? [])
        .slice(0, MAX_RUN_FRAMES)
        .map(({ sprite }: { readonly sprite: string }) => urlOf(sprite)),
      stride: hero?.stride ?? DEFAULT_STRIDE,
      jump: optionalUrl(hero?.jump?.sprite),
      landing: optionalUrl(hero?.landing?.sprite),
    },
    companion: optionalUrl(companion?.sprite),
    umbrella: optionalUrl(umbrella?.prop),
    lantern: optionalUrl(lantern?.prop),
    segments: segments.map(({ from, to, name, facade }: LookSegment) => ({
      from,
      to,
      name,
      facadeUrl: optionalUrl(facade?.prop),
    })),
    layers: layers
      .slice(0, LAYER_SPEEDS.length)
      .map(({ background }: { readonly background: string }) => urlOf(background)),
    foreground:foreground.slice(0,2).map(layer=>({url:urlOf(layer.background),heightShare:Math.max(.1,Math.min(.45,layer.height_share??.25))})),
    terrainChunks:terrain_chunks.map(({prop,...chunk})=>({...chunk,url:urlOf(prop)})),
    tiles: new Map(tileUrls),
  };
}

/** Alles, was schon im ersten Bild zu sehen sein kann. Fassaden kommen nach Entfernung dazu. */
export function firstImageUrls({ hero, companion, umbrella, lantern, layers, foreground, terrainChunks, tiles }: ClimbLook): readonly string[] {
  return [hero.idle, ...hero.run, hero.jump, hero.landing ?? null, companion, umbrella ?? null, lantern ?? null, ...layers, ...(foreground??[]).map(layer=>layer.url), ...(terrainChunks??[]).map(chunk=>chunk.url), ...tiles.values()].filter(
    (url: string | null): url is string => url !== null,
  );
}
