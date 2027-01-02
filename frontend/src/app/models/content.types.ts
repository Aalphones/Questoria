import type { LearningUiSkin } from '../ui/learning-skin/learning-skin';
import type { MotionCatalog } from '../services/motion/motion';
import type { SingleGameConfig } from '../features/single-game/single-game.types';
import type { HeroRpgConfig } from '../features/hero-rpg/hero-rpg.types';
import type { PlatformerSpell } from './gesture.types';
import type { DataOutput } from './dynamic-data.types';
import type { CityArea, ExpansionRule, GroundKind, ItemPower, Material, OrderRecipe, Perk, Recipe, WorldBonus } from './economy.types';
import type { AwardChoice, MissionRule } from './world-actions.types';

/**
 * Content-Schema, verbindlich beschrieben in
 * `data/_authoring/JSON_SCHEMA_REFERENCE.md` Abschnitt 1 + 2.
 * Feldnamen sind snake_case, weil sie 1:1 aus den JSON-Dateien kommen.
 */

/** Ein Paar aus zwei ids derselben Ebene — zeichnet eine Verbindungslinie. */
export type RoutePair = readonly [string, string];

/** Eine Kachel im offenen Koordinatensystem der Karte (ADR-020). */
export interface MapTileDef {
  id: string;
  row: number;
  col: number;
  /** Dateiname unter maps/ bzw. dem Welt-Ordner, quadratisch, 1024×1024 */
  background: string;
}

export interface HubMap {
  tiles: MapTileDef[];
  routes: RoutePair[];
}

export interface WorldRelease {
  readonly world_id: string;
  readonly release_id: string;
}

export type WorldVisibility = 'private' | 'community';

/** Betreiberzugriff auf gesperrte oder sonst nicht sichtbare Welten, danach eigene, geteilte und Community-Welten. */
export type WorldRelation = 'own' | 'shared' | 'community' | 'operator';

export type WorldType = 'adventure' | 'single_game' | 'hero_rpg';

export interface InstalledTheme extends WorldRelease {
  readonly world_type?: WorldType;
  title: string;
  has_base?: boolean;
  cover?: string;
  /** Weltlogo für Galaxie und Kapitelauswahl; ohne Logo steht dort der Name. */
  logo?: string;
  /** Ein Satz zur Welt im Fußfeld der Galaxie. */
  description?: string;
  description_audio_path?: string;
  /** Fester Platz in der Galaxie; `null` nur bei einer Welt, die nie aktiviert wurde. */
  galaxy_slot: number | null;
  visibility: WorldVisibility;
  blocked?: boolean;
  owner_name: string;
  relation: WorldRelation;
}

export interface MainHub {
  installed_themes: InstalledTheme[];
}

/** Eine Seite des Katalogs; `next_cursor` ist leer auf der letzten Seite. */
export interface CatalogPage extends MainHub {
  next_cursor?: string | null;
}

export interface WorldContext extends WorldConfig, WorldRelease {
  readonly releaseNotice?: string;
  /** Prüfsummen der vier Stadttexturen aus dem Release, nur für die gemeinsame Darstellung. */
  readonly cityTextureHashes?: Readonly<Record<string, string>>;
}

export interface ReleaseManifest extends WorldRelease {
  readonly schema_version: number;
  readonly minimum_engine_version: number;
  readonly asset_hashes?: Readonly<Record<string, string>>;
}

export interface DifficultyLevel {
  id: string;
  /** Optional explicit game-only axis (all three stages or none). Academic level remains a data-pool stage. */
  game_stage?: 1 | 2 | 3;
  label: string;
  /** optional — ein Satz, was diese Stufe für das Kind bedeutet */
  description?: string;
  /** optional — Dateiname unter levels/ der Welt (ADR-018) */
  image?: string;
  /** Pflicht, sobald `image` gesetzt ist — Vorlesetext und Ersatz bei fehlender Datei */
  image_label?: string;
}

export interface ArcStage {
  /** verweist auf MapEntry.id */
  map_id: string;
  name: string;
  /** welche Kachel der Etappenkarte diese Etappe trägt */
  tile_id: string;
  /** horizontale Position, in % der Kachelbreite (bezogen auf `tile_id`) */
  x: number;
  /** vertikale Position, in % der Kachelhöhe (bezogen auf `tile_id`) */
  y: number;
  /** Breite der Etappeninsel, in % der Kartenbreite */
  size: number;
  /** Höhe geteilt durch Breite der Insel */
  aspect: number;
  /** CSS-border-radius-Wert für die Inselform */
  shape: string;
  /** Dateiname unter maps/ */
  illustration: string;
}

export interface ArcOverview {
  title: string;
  tiles: MapTileDef[];
  stages: ArcStage[];
  routes: RoutePair[];
}

export type NodeKind = 'level' | 'special' | 'boss' | 'reward';

export interface MapNode {
  id: string;
  name: string;
  /** welche Kachel der Ortskarte dieser Knoten trägt */
  tile_id: string;
  /** horizontale Position, in % der Kachelbreite (bezogen auf `tile_id`) */
  x: number;
  /** vertikale Position, in % der Kachelhöhe (bezogen auf `tile_id`) */
  y: number;
  /** Dateiname unter maps/ der Welt — echtes PNG-Sprite statt eines reinen Punkts */
  illustration: string;
  /** Pflicht: Vorlesetext und Ersatztext, wenn die Datei fehlt */
  illustration_label: string;
  /** Eigenes Bild im Kapitelpfad, ohne Angabe `illustration`. */
  node_icon_asset_id?: string;
  /** Form des Knotens im Kapitelpfad, ohne Angabe `level`. */
  kind?: NodeKind;
  /**
   * episode_id, die dieser Kartenpunkt startet. Fehlt bei einem reinen
   * Hinweis-Knoten ohne Lerninhalt (z. B. eine verschlossene Arena) — dieser
   * zeigt stattdessen `hint_text` und zählt nie zum Fortschritt (progress.rules.ts).
   */
  episode_ref?: string;
  /** Pflicht, sobald `episode_ref` fehlt — Text, den ein Hinweis-Knoten beim Antippen zeigt */
  hint_text?: string;
}

/** Ereignisse, denen eine Welt ein eigenes Geräusch geben kann (`world.sounds`). Geschlossene Menge. */
export const SOUND_EVENTS = [
  'tap',
  'collect',
  'jump',
  'land',
  'gate_right',
  'gate_wrong',
  'repair',
  'build',
  'upgrade',
  'order_ready',
  'mission_done',
] as const;
export type SoundEvent = (typeof SOUND_EVENTS)[number];

export interface MapEntry {
  id: string;
  name: string;
  /** Musik dieses Gebiets, Asset-ID (music). */
  music_asset_id?: string;
  tiles: MapTileDef[];
  nodes: MapNode[];
  routes: RoutePair[];
}

/**
 * Bedingungstypen für Erfolge — geschlossene Wertemenge, dieselbe Disziplin
 * wie bei den Eventtypen (Critical Rule 2). Ein Typ steht hier erst, wenn
 * `achievement.rules.ts` ihn auswertet.
 */
export const ACHIEVEMENT_CONDITION_TYPES = [
  'episodes_completed',
  'stars_total',
  'episode_perfect',
  'stage_completed',
  'mission_completed',
  'threads_complete',
  'buttons_complete',
  'buildings_built',
  'cards_complete',
] as const;
export type AchievementConditionType = (typeof ACHIEVEMENT_CONDITION_TYPES)[number];

export interface EpisodesCompletedCondition {
  type: 'episodes_completed';
  count: number;
}

export interface StarsTotalCondition {
  type: 'stars_total';
  count: number;
}

export interface EpisodePerfectCondition {
  type: 'episode_perfect';
  episode_id: string;
}

export interface StageCompletedCondition {
  type: 'stage_completed';
  stage_id: string;
}

export interface MissionCompletedCondition {
  type: 'mission_completed';
  episode_id: string;
}

/** Alle Fäden des Kletterlevels in einem geschafften Lauf. */
export interface ThreadsCompleteCondition {
  type: 'threads_complete';
  episode_id: string;
}

/** Jeder Knopf dieser Missionen, auch über mehrere Läufe. */
export interface ButtonsCompleteCondition {
  type: 'buttons_complete';
  episode_ids: string[];
}

/** So viele verschiedene Gebäudearten, ohne Zentrale und geschenkte Wahrzeichen. */
export interface BuildingsBuiltCondition {
  type: 'buildings_built';
  count: number;
}

export interface CardsCompleteCondition {
  type: 'cards_complete';
  card_ids: string[];
}

/** Als unterscheidbare Vereinigung über `type` (Plan Phase 7, Checkliste). */
export type AchievementCondition =
  | EpisodesCompletedCondition
  | StarsTotalCondition
  | EpisodePerfectCondition
  | StageCompletedCondition
  | MissionCompletedCondition
  | ThreadsCompleteCondition
  | ButtonsCompleteCondition
  | BuildingsBuiltCondition
  | CardsCompleteCondition;

/** Ein Erfolg, wie er im Content steht — Definition, nicht Ergebnis (ADR-010). */
export interface Achievement {
  key: string;
  title: string;
  description: string;
  /** Dateiname unter achievements/, 128×128 px PNG mit Transparenz */
  icon: string;
  condition: AchievementCondition;
}

type Catalog<T> = Readonly<Record<string, T>>;
interface Named {
  readonly name: string;
  readonly names?: Catalog<string>;
}
interface Visible extends Named {
  readonly id: string;
  readonly icon_asset_id: string;
}

export type Condition =
  | { mission_completed: string }
  | { base_level_at_least: number }
  | { building_level_at_least: { building_id: string; level: number } }
  | { blueprint_owned: string }
  | { item_owned: string }
  | { all: Condition[] }
  | { any: Condition[] };

export type BuildingCategory = 'home' | 'workshop' | 'culture' | 'decor' | 'landmark';

/** Boden, Viertel, Wasser, Straßen und feste Bauwerke einer Stadt. */
/**
 * Wo die Grundfläche im Bild eines Stadt-Sprites liegt, als Anteile der Bildmaße. Werte dürfen außerhalb von 0..1
 * liegen, etwa wenn die Grundfläche einer schmalen Deko breiter ist als das beschnittene Bild.
 */
export interface SpriteBase {
  /** x der linken Ecke der Grundfläche. */
  readonly left: number;
  /** x der rechten Ecke, größer als `left`. */
  readonly right: number;
  /** y der vorderen Ecke. */
  readonly front: number;
}

export interface City {
  readonly ground_asset_id?: string;
  readonly road_asset_id?: string;
  /** Wird nicht mehr gezeichnet: Unter Bauwerken läuft der Belag der angrenzenden Straße weiter. */
  readonly paving_asset_id?: string;
  readonly water_asset_id?: string;
  /** Ufermauer, von vorn gesehen und waagerecht kachelbar. */
  readonly shore_asset_id?: string;
  readonly water_details?: readonly {
    detail_asset_id: string;
    cells: number;
    every: number;
    motion?: 'float' | 'swim' | 'still';
  }[];
  readonly music_asset_id?: string;
  readonly districts: (CityArea & {
    id: string;
    name: string;
    requires: true | Condition;
    costs?: Material[];
    ground?: GroundKind;
  })[];
  readonly water?: CityArea[];
  readonly rocks?: CityArea[];
  readonly roads?: CityArea[];
  readonly landmarks?: {
    building_id: string;
    x: number;
    y: number;
    ruin_sprite_asset_id?: string;
    ruin_sprite_base?: SpriteBase;
    ruin_text?: string;
    costs?: Material[];
    requires?: Condition;
  }[];
  readonly expansion?: ExpansionRule;
}

/** Folge freigestellter Figurenbilder für Feier und Entdeckung. Sie läuft einmal und endet auf dem Schlussbild. */
export interface PictureSequence {
  readonly frames: readonly { readonly sprite_asset_id: string; readonly duration_ms: number }[];
  readonly still_asset_id: string;
  readonly sound_asset_id?: string;
  readonly description: string;
  readonly description_audio_path?: string;
}

export interface Economy {
  readonly mission: Catalog<MissionRule>;
  /** Fehlt in Releases aus der Zeit vor den Folgen. */
  readonly animation?: Catalog<PictureSequence>;
  readonly motion?: MotionCatalog;
  readonly resource: Catalog<Visible & { capacity: number }>;
  readonly item: Catalog<
    Visible & {
      description?: string;
      description_audio_path?: string;
      power?: ItemPower;
      costs?: Material[];
    }
  >;
  readonly medal: Catalog<Visible & { rarity: 'haeufig' | 'selten' | 'legendaer' }>;
  readonly blueprint: Catalog<
    Visible & {
      building_id: string;
      /** Stufe, die der Plan freischaltet. Ohne Angabe die erste. */
      level?: number;
      description?: string;
      /** Preis der Idee. Ohne Preis gibt es den Plan nur als Belohnung. */
      costs?: Material[];
      requires?: Condition;
    }
  >;
  readonly building: Catalog<
    Visible & {
      category?: BuildingCategory;
      description?: string;
      description_audio_path?: string;
      needs_road?: boolean;
      needs_water?: boolean;
      style?: string;
      tall?: boolean;
      legendary?: boolean;
      width: number;
      height: number;
      /** `null`: beliebig oft. */
      max_count: number | null;
      /** Öffnet nach dem Bau einen eigenen Bildschirm. */
      opens?: 'atelier';
      levels: {
        level: number;
        costs: Material[];
        requires?: Condition;
        storage_bonus?: Material[];
        production?: Recipe;
        residents?: number;
        workers?: number;
        joy?: number;
        recipes?: (OrderRecipe & { name: string })[];
        /** So viele Durchgänge fasst das Lager des Gebäudes. Ohne Angabe 10. */
        storage_cycles?: number;
        /** Hebt die Herstellung jeder Werkstatt im Umkreis, auch über Weltgrenzen. */
        area?: { radius: number; production_percent: number };
        world_bonus?: WorldBonus;
        perks?: Perk[];
        sprite_asset_id: string;
        sprite_base?: SpriteBase;
      }[];
    }
  >;
  readonly base: Catalog<
    Named & {
      id: string;
      columns: number;
      rows: number;
      hq_building_id: string;
      hq_x: number;
      hq_y: number;
      starting_resources: Material[];
      starting_blueprint_ids: string[];
      /** Hintergrundbild des Ateliers. */
      atelier_asset_id?: string;
      city?: City;
    }
  >;
  readonly progression: Catalog<
    Named & {
      id: string;
      areas: { area_id: string; requires: true | Condition }[];
      missions: { episode_id: string; requires: true | Condition }[];
      /** Fehlt in Releases, deren Projektion noch keine Übergänge lieferte. */
      transitions?: { episode_id: string; reward_ids: string[] }[];
      /** Gebäude je Art, die der Nachweis baut. Fehlt in älteren Projektionen. */
      required_buildings?: Record<string, number>;
    }
  >;
  readonly reward: Catalog<
    Named & {
      resources?: Material[];
      items?: { item_id: string; amount: number }[];
      blueprint_ids?: string[];
      medal_ids?: string[];
      card_ids?: string[];
      image_asset_id?: string;
      feedback_asset_id?: string;
    }
  >;
}

/** Farben, Schrift und Kanten, mit denen eine Welt den gemeinsamen Rahmen einkleidet. */
/** Reusable, theme-specific raster surfaces; each field is a protected sprite asset. */
export interface WorldUiArt {
  readonly button_surface?: string;
  readonly settings_icon?: string;
  readonly panel_frame?: string;
  readonly caption_surface?: string;
  readonly story_caption?: string;
  /** Physical tabletop with natural left edge, rotated on narrow portrait screens. */
  readonly puzzle_tray?: string;
  readonly card_back?: string;
  readonly booster_pack?: string;
  readonly mix_vessel?: string;
  readonly mix_stirrer?: string;
}

export interface WorldLook {
  /** Farben als `#rrggbb`. Die Schriftfarbe darauf rechnet `world-look.rules.ts` aus. */
  readonly ground: string;
  readonly surface: string;
  readonly primary: string;
  readonly paper: string;
  readonly title_font: 'figtree' | 'caprasimo';
  readonly corner: 'sharp' | 'soft' | 'round';
  readonly seam: 'none' | 'stitch' | 'double';
  readonly ui_art?: WorldUiArt;
  readonly ui_art_ink?: Readonly<Partial<Record<'button'|'panel'|'caption'|'story_caption','dark'|'light'>>>;
}

export interface ScenePresentationReference {
  readonly id: string;
  readonly version: number;
}

/** Versioniertes Präsentationsprofil an einer Ereigniskonfiguration. */
export interface ScenePresentationConfig {
  readonly version: 1;
  readonly preset: string;
  readonly session_id?: string;
  readonly stage_ref?: string;
  readonly bindings?: Readonly<Record<string, ScenePresentationReference>>;
  readonly overrides?: Readonly<Record<string, unknown>>;
}

export interface PresentationDefinition {
  readonly id: string;
  readonly version: number;
  readonly extends?: ScenePresentationReference;
  readonly style?: Readonly<Record<string, unknown>>;
}

export type WorldPresentation = Readonly<Partial<Record<'theme' | 'location' | 'character' | 'object' | 'motion' | 'preset', readonly PresentationDefinition[]>>>;

export interface WorldConfig {
  readonly world_type?: WorldType;
  readonly presentation?: WorldPresentation;
  readonly single_game?: SingleGameConfig;
  readonly hero_rpg?: HeroRpgConfig;
  readonly schema_version?: 2;
  /** Alles ist hörbar: Lautsprecher an jedem Text, neue Zeilen spielen nach bewusstem Start einmal. */
  readonly spoken_everything?: boolean;
  readonly look?: WorldLook;
  /** Musik der Welt, Asset-ID (music). Gebiet, Mission und Stadt gehen vor. */
  readonly music_asset_id?: string;
  /** Eigene Geräusche, Asset-IDs (sfx). */
  readonly sounds?: Readonly<Partial<Record<SoundEvent, string>>>;
  readonly economy?: Economy;
  readonly cards?: {
    readonly cards?: readonly { readonly id: string; readonly name?: string; readonly asset?: string }[];
  };
  readonly base_id?: string;
  readonly progression_id?: string;
  theme_id: string;
  title: string;
  /** Lernfach, z.B. Sachkunde */
  subject: string;
  difficulty_levels: DifficultyLevel[];
  arc_overview: ArcOverview;
  maps: MapEntry[];
  /** optional — eine Welt ohne Erfolge ist erlaubt, aber kein Designziel */
  achievements?: Achievement[];
}

/**
 * Eventtypen, verbindlich in `JSON_SCHEMA_REFERENCE.md` Abschnitt 5.0 — ein
 * Typ steht hier erst, wenn seine Angular-Komponente existiert.
 */
export const EVENT_TYPES = [
  'dialog',
  'reward',
  'multiple_choice',
  'text_input',
  'image_search',
  'word_match',
  'memory',
  'light_sequence',
  'sorting',
  'number_line',
  'pokemon_catch',
  'platformer',
  'puzzle',
  'assembly_composer',
  'arrangement',
  'gesture',
  'logic_path',
  'attention',
  'interaction_scene',
  'dress_up',
  'card_duel',
  'runner',
  'micro_rally',
  'hill_climb',
  'quantity_board',
  'cell_grid',
  'grid_puzzle',
  'measuring_tool',
  'creative',
  'trace_path',
  'storybook',
  'squad_battle',
  'lane_tower',
  'strategy_simulation',
  'generate',
  'reveal',
  'compose',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Eventtypen, die immer bewertet werden. `platformer` zählt nur mit Wertungstoren. */
export const SCORED_EVENT_TYPES: ReadonlySet<EventType> = new Set<EventType>([
  'multiple_choice',
  'text_input',
  'image_search',
  'word_match',
  'memory',
  'light_sequence',
  'sorting',
  'number_line',
  'logic_path',
  'attention',
  'puzzle',
  'arrangement',
  'quantity_board',
  'cell_grid',
  'grid_puzzle',
  'measuring_tool',
]);

export interface DialogueLine {
  position: 'left' | 'right';
  /** Dateiname unter sprites/<character>/ */
  sprite: string;
  name: string;
  text: string;
  /** kurze Fassung für den Vorlesemodus, siehe Abschnitt 6 */
  text_simple?: string;
  /** relativer Pfad unter audio/voices/ */
  audio_path?: string;
  /** Darstellung der Figur. Jeder Wert gilt weiter, bis eine spätere Zeile derselben Figur ihn ersetzt. */
  sprite_scale?: number;
  flip_x?: boolean;
  /** zur Bühnenmitte, in % der Bühnenbreite */
  offset_x?: number;
  /** über dem Boden, in % der normalen Figurenhöhe */
  offset_y?: number;
  /** Vom Autor geschriebene Kurzcaption, nicht die gesprochene Zeile. */
  subtitle?: string;
  /** Kleine Bühnenreaktion passend zum vorhandenen Pose-Sprite, nur cinematic. */
  motion?: 'still' | 'nod' | 'bright' | 'thoughtful';
  /** Kamerafokus zwischen den Bühnenplätzen. */
  transition?: 'cut' | 'fade' | 'slide';
  /** Zusätzliche sichtbare Pause nach erfolgreich beendeter Stimme. */
  linger_ms?: number;
}

/** Die aufgelöste Konfiguration eines `dialog`-Events (Abschnitt 5.1, inline). */
export interface DialogConfig {
  /** Shared stage by default when all portraits really have alpha; illustrated is the legacy opt-out. */
  scene_preset?: 'dialogue' | 'illustrated';
  /** Optional viewport-native multiplane scenery, independent of the decorative sky. */
  scene?: {viewport:true;layers?:readonly SceneDecoration[];camera?:{start:StorybookCameraPoint;end:StorybookCameraPoint};duration_ms?:number};
  /** ersetzt das Hintergrundbild der Mission, solange dieser Dialog läuft */
  background?: string;
  lines: DialogueLine[];
  presentation?: 'classic' | 'cinematic' | ScenePresentationConfig;
  auto_advance?: boolean;
  subtitles?: 'full' | 'brief' | 'hidden';
}

/** Eine Antwortmöglichkeit eines Quiz-Events (Abschnitt 5.3). */
export interface AnswerOption {
  sound_asset_id?: string;
  audio_path?: string;
  label: string;
  /** Dateiname unter answers/ — visueller Aufgabeninhalt in beiden Lesemodi. */
  image?: string;
}

/** Die aufgelöste Konfiguration eines `multiple_choice`-Events (Abschnitt 5.3, ausgelagert). */
export interface MultipleChoiceConfig {
  /** Optional themed raster surface for text answers; image answers remain free-standing. */
  ui_skin?: LearningUiSkin;
  /** Scene hides redundant picture labels, never their accessible names. */
  presentation?: 'scene' | 'labels' | ScenePresentationConfig;
  stimulus_sound_asset_id?: string;
  question: string;
  /** kurze Fassung für den Vorlesemodus, siehe Abschnitt 6 */
  question_simple?: string;
  /** Aufnahme der Frage, voller Unterpfad ab dem Welt-Ordner ("audio/voices/…") — siehe Abschnitt 6 */
  question_audio_path?: string;
  /** Aufnahme der Erfolgs-Rückmeldung (voice). */
  feedback_correct_audio_path?: string;
  /** Aufnahme der Fehler-Rückmeldung (voice). */
  feedback_wrong_audio_path?: string;
  /** gemeinsames Bild zur Frage, einmal über den Antworten, auch im Lesemodus */
  question_image?: string;
  options: AnswerOption[];
  /** 0-basiert, Index in options */
  correct_index?: number;
  /** V2: alle richtigen Antwortindizes auswählen und gemeinsam prüfen. Exklusiv zu correct_index. */
  correct_indices?: readonly number[];
}

/** Die aufgelöste Konfiguration eines `text_input`-Events (Abschnitt 5.4, ausgelagert). */
export interface TextInputConfig {
  ui_skin?: LearningUiSkin;
  question: string;
  /** kurze Fassung für den Vorlesemodus, siehe Abschnitt 6 */
  question_simple?: string;
  /** Aufnahme der Frage, voller Unterpfad ab dem Welt-Ordner ("audio/voices/…") — siehe Abschnitt 6 */
  question_audio_path?: string;
  input_type: 'text' | 'number';
  accepted_answers: string[];
  /** default false — ohne `true` wird Groß-/Kleinschreibung ignoriert */
  case_sensitive?: boolean;
}

/** Ein Suchziel eines `image_search`-Events (Abschnitt 5.5). */
export interface SceneFrame {
  sprite: string;
  duration_ms: number;
}
export interface SceneLayer {
  /** Optional viewport scenery cropping; actors and hit targets retain contain. */
  fit?:'cover'|'contain';
  object_position?:'center'|'center top'|'center bottom';
  motion_id?:string;
  sprite: string;
  x: number;
  y: number;
  width: number;
  height: number;
  frames?: readonly SceneFrame[];
}
export interface ScenePoint {
  x: number;
  y: number;
}
export interface SceneMotionPoint extends ScenePoint {
  duration_ms: number;
}
export interface SearchTarget {
  motion?: {
    waypoints: readonly SceneMotionPoint[];
    during?: 'follow' | 'disabled';
  };
  id?: string;
  description?: string;
  audio_path?: string;
  sound_asset_id?: string;
  shape?: 'circle' | 'rectangle' | 'polygon';
  width?: number;
  height?: number;
  polygon?: readonly (readonly [number, number])[];
  required?: boolean;
  layer?: SceneLayer;
  hide_after?: boolean;
  label: string;
  /** horizontale Position, in % der Bildbreite */
  x: number;
  /** vertikale Position, in % der Bildhöhe */
  y: number;
  /** Toleranzradius, in % der Bildbreite — dasselbe Bezugsmaß wie `x` */
  radius: number;
}

/** One authored search scene, shared with the cinematic actor primitives. */
export interface SearchScenePhase extends SceneMotionPoint {
  hidden?: boolean;
  cover_id?: string;
}
export interface SearchScenePlacement extends ScenePoint {
  target_id: string;
  cycle?: readonly SearchScenePhase[];
}
/** Registered independent scenery: depth 0 = far, 1 = foreground in viewport mode. */
export interface SceneDecoration extends SceneLayer {
  id:string;
  z:number;
  anchor?:ScenePoint;
  depth?:number;
}
export type SearchSceneLayer = SceneDecoration;
export interface SearchScene {
  /** Full viewport coordinates; background is decorative cover, never the hit map. */
  viewport?:boolean;
  layers?: readonly SearchSceneLayer[];
  layouts: readonly {id:string; placements:readonly SearchScenePlacement[]}[];
}

/** Die aufgelöste Konfiguration eines `image_search`-Events (Abschnitt 5.5, ausgelagert). */
export interface ImageSearchConfig {
  presentation?: ScenePresentationConfig;
  wimmel?: SearchScene;
  mode?: 'search' | 'explore' | 'listen_find';
  max_zoom?: number;
  image_aspect?: number;
  prompt_sound_asset_id?: string;
  /** Dateiname unter backgrounds/ oder eigenem images/-Ordner */
  image: string;
  question: string;
  question_simple?: string;
  /** Aufnahme der Frage, voller Unterpfad ab dem Welt-Ordner ("audio/voices/…") — siehe Abschnitt 6 */
  question_audio_path?: string;
  targets: SearchTarget[];
  find_all: boolean;
  /**
   * Wie viele der `targets` reichen zum Lösen — für Aufgaben, bei denen mehr
   * gültige Objekte im Bild stehen, als verlangt werden. Fehlt das Feld, gilt
   * wie bisher `find_all` (alle oder genau eins).
   */
  find_count?: number;
}

/** Die Konfiguration eines `reward`-Events (Abschnitt 5.2, inline). */
export interface RewardConfig {
  /** Optional purely visual recipe on the revealed award artwork. */
  motion_id?: string;
  /** Rein visuelle Präsentation; keinerlei Änderung der Vergabe. */
  presentation?: 'chest' | 'booster' | 'spotlight' | ScenePresentationConfig;
  /** Karten-ID, die beim erfolgreichen Abschluss einmal in die Sammlung kommt. */
  card_id?: string;
  /** Paket, das beim erfolgreichen Abschluss gebucht wird (nur Version 2). */
  reward_id?: string;
  /** Freigegebene Auswahl: Der Lauf wählt vor der Anzeige genau eine Vergabe oder keine. */
  choice?: AwardChoice;
}

/**
 * Eine ausgelagerte Event-Datei unter `events/<event_id>.json` mit einer
 * Variante je Lernstufe (Abschnitt 4 „Inline oder ausgelagert" + Varianten-Regel).
 * Welche Variante gespielt wird, entscheidet das Gerüst — nicht die Komponente.
 */
export interface EventFile<TVariant = unknown> {
  event_id: string;
  type: EventType;
  /**
   * Lernziel-IDs aus dem Katalog unter `docs/knowledge/` (Schema 5.0.1).
   * Reine Autoren-Angabe — die Engine wertet sie nicht aus, sie beantwortet,
   * was eine Welt fachlich abdeckt. Optional, damit Bestandswelten gültig
   * bleiben.
   */
  learning_objectives?: readonly string[];
  /** Schlüssel ist eine `difficulty_levels[].id` aus `world_config.json`. */
  variants: Record<string, TVariant>;
}

/**
 * `config` ist typabhängig (Abschnitt 5) — `unknown` statt eines einzelnen
 * Union-Typs, weil die Engine sie ungeprüft an die per `ngComponentOutlet`
 * geladene Komponente reicht.
 */
export interface EpisodeEvent {
  type: EventType;
  config: unknown;
  /** Werte, die dieses Event nach seinem Abschluss für spätere Schritte ablegt. */
  outputs?: readonly DataOutput[];
}

export interface Episode extends Pick<
  MissionRule,
  'objectives' | 'first_clear_reward_ids' | 'repeat_reward_ids'
> {
  episode_id: string;
  /** muss eine maps[].id aus world_config.json sein */
  active_map_id: string;
  /** muss eine nodes[].id dieser Map sein */
  node_id: string;
  /** Dateiname unter backgrounds/ */
  background: string;
  /** Musik dieser Mission, Asset-ID (music). */
  music_asset_id?: string;
  events: EpisodeEvent[];
  /** Pools dieser Mission, geladen über `ContentService.getDataPool`. */
  data_pool_ids?: readonly string[];
  rounds?: RoundSection;
}

export interface RoundSection {
  readonly start: number;
  readonly end: number;
  readonly count: number | 'free';
}

/** Ein Bild-Wort-Paar einer Zuordnungs-Aufgabe (Abschnitt 5.6). */
export interface WordPair {
  audio_path?: string;
  sound_asset_id?: string;
  /** Das geschriebene Wort auf der Karte — wird nie vorgelesen. */
  word: string;
  /** Dateiname unter answers/ — das Motiv trägt kein Wort im Bild. */
  image: string;
}

/** Die aufgelöste Konfiguration eines `word_match`-Events (Abschnitt 5.6, ausgelagert). */
export interface WordMatchConfig {
  question: string;
  /** kurze Fassung für den Vorlesemodus, siehe Abschnitt 6 */
  question_simple?: string;
  /** Aufnahme der Frage, voller Unterpfad ab dem Welt-Ordner ("audio/voices/…") — siehe Abschnitt 6 */
  question_audio_path?: string;
  /** Aufnahme der Erfolgs-Rückmeldung (voice). */
  feedback_correct_audio_path?: string;
  /** Aufnahme der Fehler-Rückmeldung (voice). */
  feedback_wrong_audio_path?: string;
  /** drei oder vier Paare — jedes Wort und jedes Bild genau einmal */
  pairs: WordPair[];
}

export interface MemoryPair {
  first_sound_asset_id?: string;
  second_sound_asset_id?: string;
  first?: string | number;
  first_image?: string;
  second?: string | number;
  second_image?: string;
}

export type MemoryNumberForm = 'digit' | 'quantity' | 'fingers';
export interface MemoryNumberGroups {
  readonly version:1;
  readonly values:readonly number[];
  readonly forms:readonly MemoryNumberForm[];
  readonly quantity_asset_id?:string;
  readonly card_back_asset_id?:string;
  readonly card_face_asset_id?:string;
  /** Index 0..4 depicts exactly 1..5 extended fingers; all five actual media are required together. */
  readonly finger_assets?:readonly string[];
}
/** Die aufgelöste Konfiguration eines Memory-Spiels (Abschnitt 5.11). */
export interface MemoryConfig {
  question: string;
  question_simple?: string;
  question_audio_path?: string;
  pairs?: readonly MemoryPair[];
  number_groups?: MemoryNumberGroups;
  speak_cards?: boolean;
}

export interface LightSignal {
  /** Physical reaction of the authored image; default keeps the ordinary light cue. */
  reaction?: 'swing';
  hit_shape?: 'circle' | 'polygon' | 'rectangle';
  hit_polygon?: readonly (readonly [number, number])[];
  sound_asset_id?: string;
  shape?: 'circle' | 'triangle' | 'square' | 'diamond' | 'hexagon';
  color?: string;
  x?: number;
  y?: number;
  size?: number;
  /** Optionale Höhe einer registrierten Instrumententaste als Bildprozent. */
  height?: number;
  key?: string;
  /** Eindeutig innerhalb der Aufgabe — die Folge verweist darauf. */
  id: string;
  label: string;
  /** Dateiname unter answers/. Ohne Bild zeichnet die Engine eine Form. */
  image?: string;
}

export const LIGHT_SEQUENCE_MODES = ['repeat', 'continue', 'free_play', 'guided_melody', 'rhythm', 'count_taps'] as const;
export type LightSequenceMode = (typeof LIGHT_SEQUENCE_MODES)[number];

/** Percentages of the unscaled instrument raster, centred on x/y. */
export interface StudioArtRect { readonly x:number; readonly y:number; readonly width:number; readonly height:number; }
export interface StudioArtSlider {
  readonly track:StudioArtRect;
  readonly track_source:StudioArtRect;
  readonly handle:StudioArtRect;
}
export interface StudioArtControls {
  readonly platter:StudioArtRect;
  readonly volume:StudioArtSlider;
  readonly tempo:StudioArtSlider;
  readonly banks:Readonly<Record<'piano'|'guitar'|'synth'|'drums',StudioArtRect>>;
  readonly beats:Readonly<Record<'pop'|'edm'|'lofi'|'hiphop',StudioArtRect>>;
  readonly stop:StudioArtRect;
}
export interface MusicStudioConfig {
  readonly black_keys: readonly string[];
  readonly banks: readonly { readonly id: 'piano'|'guitar'|'synth'|'drums'; readonly samples: readonly {readonly signal_id:string;readonly sound_asset_id:string;readonly semitones?:number}[] }[];
  readonly beats: readonly { readonly id: 'pop'|'edm'|'lofi'|'hiphop';readonly bpm:number;readonly lanes:readonly {readonly sound_asset_id:string;readonly hits:readonly number[]}[] }[];
  readonly scratch: {readonly sprite?:string;readonly sound_asset_id:string};
  readonly art_controls?:StudioArtControls;
  readonly volume?:number;
  readonly bpm?:number;
}

/** Die aufgelöste Konfiguration einer Lichterfolge (Abschnitt 5.12). */
export interface LightSequenceConfig {
  music_studio?: MusicStudioConfig;
  instrument_background?: string;
  step_ms?: number;
  timing_tolerance_ms?: number;
  timing_ms?: readonly number[];
  show_hint?: boolean;
  question: string;
  question_simple?: string;
  question_audio_path?: string;
  mode: LightSequenceMode;
  signals: readonly LightSignal[];
  sequence: readonly string[];
  /** Nur bei `repeat`: Länge der ersten Folge. */
  start_length?: number;
  /** Nur und immer bei `continue`: wie viele Plätze am Ende leer sind. */
  hidden?: number;
}

/** Ein Korb einer Sortier-Aufgabe (Abschnitt 5.7). */
export interface SortingCategory {
  /** Eindeutig innerhalb der Variante — `SortingItem.category` verweist darauf. */
  id: string;
  label: string;
  /** Aktionssymbol auf dem optionalen Container. */
  image?: string;
  /** Aufnahme der Beschriftung (voice). */
  audio_path?: string;
  /** Transparent authored container with mouth above and label area on front. */
  container_image?: string;
  /** Optional exactly registered transparent front layer of that same container. */
  container_front?: string;
}

/** Ein Gegenstand, der in genau einen Korb gehört (Abschnitt 5.7). */
export interface SortingItem {
  id: string;
  label: string;
  image?: string;
  /** Aufnahme der Beschriftung (voice). */
  audio_path?: string;
  /** `id` einer `categories[]` — der einzige richtige Korb. */
  category: string;
}

/** Die aufgelöste Konfiguration eines `sorting`-Events (Abschnitt 5.7, ausgelagert). */
export interface SortingConfig {
  question: string;
  /** Scene: only actual raster sprites; hide redundant visible instruction and labels. Labels: retain authored learning words. */
  presentation?: 'scene' | 'labels';
  /** kurze Fassung für den Vorlesemodus, siehe Abschnitt 6 */
  question_simple?: string;
  /** Aufnahme der Frage, voller Unterpfad ab dem Welt-Ordner ("audio/voices/…") — siehe Abschnitt 6 */
  question_audio_path?: string;
  /** Aufnahme der Erfolgs-Rückmeldung (voice). */
  feedback_correct_audio_path?: string;
  /** Aufnahme der Fehler-Rückmeldung (voice). */
  feedback_wrong_audio_path?: string;
  categories: SortingCategory[];
  items: SortingItem[];
  /**
   * optional — stehen mehr Gegenstände in `items`, als gespielt werden sollen,
   * ist die Liste ein Vorrat und die Engine zieht daraus (Abschnitt 5.7).
   */
  show_count?: number;
}

/** Die aufgelöste Konfiguration eines `number_line`-Events (Abschnitt 5.8, ausgelagert). */
export interface NumberLineConfig {
  ui_skin?: LearningUiSkin;
  question: string;
  /** kurze Fassung für den Vorlesemodus, siehe Abschnitt 6 */
  question_simple?: string;
  /** Aufnahme der Frage, voller Unterpfad ab dem Welt-Ordner ("audio/voices/…") — siehe Abschnitt 6 */
  question_audio_path?: string;
  /** Kleinster und größter Wert des Strahls — beide sichtbar, beide eingeschlossen. */
  min: number;
  max: number;
  /** Abstand zwischen zwei Feldern, Vorgabe 1. */
  step?: number;
  /** Die gesuchte Zahl — muss auf einem Feld des Strahls liegen. */
  target: number;
  /** Jedes wievielte Feld eine Zahl trägt, Vorgabe 1. Dazwischen stehen Striche. */
  label_every?: number;
}

/** Ein mögliches Fangziel eines `pokemon_catch`-Events (Abschnitt 5.9). */
export interface PokemonCatchTarget {
  /** Dateiname unter sprites/<character>/, wie bei Dialog-Sprites */
  sprite: string;
  name: string;
}

/** Wie schnell das Ziel läuft — kein freier Zahlenwert im Content (Abschnitt 5.9). */
export type PokemonCatchSpeed = 'langsam' | 'normal' | 'schnell';

/**
 * Die Konfiguration eines `pokemon_catch`-Events (Abschnitt 5.9, inline). Ein
 * reiner Belohnungsmoment — meldet `kind: 'story'`, beeinflusst die Sterne
 * nicht (README „Entschieden vor dem Bauen" Punkt 2).
 */
export interface PokemonCatchConfig {
  /** eines wird beim Öffnen gezogen */
  targets: readonly PokemonCatchTarget[];
  /** Dateiname unter props/, Taste dunkel */
  ball: string;
  /** Dateiname unter props/, Taste rot leuchtend — fehlt sie, blinkt es nicht */
  ball_blink?: string;
  speed: PokemonCatchSpeed;
  /** Ansagetext über der Bühne — im Vorlesemodus gesprochen, ohne Aufnahme über die Gerätestimme */
  intro: string;
  /** relativer Pfad unter audio/voices/ für die Ansage; fehlt er, spricht die Gerätestimme */
  intro_audio_path?: string;
}

/** Ein Fragentor eines Kletterlevels. Die Antworten stehen auf den Blöcken 1 bis 3 im Level. */
export interface PlatformerGate {
  readonly question: string;
  /** Aufnahme der Frage, siehe Abschnitt 6 */
  readonly question_audio_path?: string;
  /** zwei oder drei Antworten */
  readonly answers: readonly { readonly label: string }[];
  readonly correct_index: number;
}

/** Rohstoff je Fundart. Was hier fehlt, zählt nicht und kommt nicht ins Lager. */
export interface PlatformerLoot {
  readonly thread?: string;
  readonly button?: string;
  readonly treasure?: string;
}

/** Satz einer Figur, sobald die Spielfigur Spalte `at` erreicht. Hält das Spiel nie an. */
export interface PlatformerLine {
  readonly at: number;
  readonly speaker_name: string;
  readonly text: string;
  readonly audio_path?: string;
}

export interface PlatformerSprite {
  readonly sprite: string;
}

export interface PlatformerProp {
  readonly prop: string;
}

/** Bilder des Levels, jedes freiwillig. Ohne sie stehen einfache Formen in den Farben der Welt. */
export interface PlatformerLook {
  readonly hero?: {
    readonly idle?: PlatformerSprite;
    readonly run?: readonly PlatformerSprite[];
    /** Kacheln je Durchgang aller Laufbilder. */
    readonly stride?: number;
    readonly jump?: PlatformerSprite;
    /** Real contact phase, optional and purely visual. */
    readonly landing?: PlatformerSprite;
  };
  readonly companion?: PlatformerSprite;
  /** Echte freigestellte Atelier-Requisiten, statt gezeichneter Ersatzformen. */
  readonly umbrella?: PlatformerProp;
  readonly lantern?: PlatformerProp;
  /** Decken alle Spalten lückenlos ab. */
  readonly segments?: readonly {
    readonly from: number;
    readonly to: number;
    readonly name: string;
    readonly facade?: PlatformerProp;
  }[];
  readonly layers?: readonly { readonly background: string }[];
  /** Optional non-colliding transparent foreground, anchored at the lower viewport edge. */
  readonly foreground?: readonly {readonly background:string;readonly height_share?:number}[];
  /** A painted, registered static collider chunk, not a repeating tile. */
  readonly terrain_chunks?: readonly {readonly prop:string;readonly x:number;readonly y:number;readonly width:number;readonly height:number;readonly kind:'solid'|'platform';readonly decorative_overhang?:boolean}[];
  readonly tiles?: Readonly<
    Partial<
      Record<
        | 'thread' | 'button' | 'treasure' | 'critter' | 'box' | 'door' | 'checkpoint'
        | 'platform' | 'solid' | 'chimney' | 'crate' | 'glow' | 'gutter',
        PlatformerProp
      >
    >
  >;
}

/** Die aufgelöste Konfiguration eines `platformer`-Events (Abschnitt 5.10, inline oder ausgelagert). */
export interface PlatformerConfig {
  readonly presentation_profile?:'multiplane_v1';
  readonly ambience_asset_id?:string;
  readonly physics_profile?: import('../features/events/platformer/dynamic-profile').PlatformerPhysicsProfile;
  readonly control_art?:import('../services/control-art').ControlArt;
  /** ein Zeichen je Kachel, Zeile 0 oben */
  readonly level: readonly string[];
  /** in der Reihenfolge der `!` im Level von links nach rechts, höchstens fünf */
  readonly gates?: readonly PlatformerGate[];
  readonly loot?: PlatformerLoot;
  /** höchstens zehn */
  readonly lines?: readonly PlatformerLine[];
  readonly look?: PlatformerLook;
  readonly spells?: readonly PlatformerSpell[];
}

/**
 * Variationssystem (Plan Phase 1, README Kontrakt) — `pool` und `generated`
 * sind optionale Erweiterungen einer Lernstufen-Variante. Fehlen beide, ist
 * die Variante weiterhin genau eine Aufgabe.
 */

/** Eine Fassung innerhalb eines Pools — trägt zusätzlich zur Aufgabe ihre eigene id. */
export type PoolItem = Record<string, unknown> & { readonly id: string; readonly repeat_group?: string };

/** Numerischer Bereich für eine generierte Fassung — beide Grenzen eingeschlossen. */
export interface NumberRange {
  readonly min: number;
  readonly max: number;
}

export type ComparisonOperator = '<' | '<=' | '>' | '>=' | '==' | '!=';

/**
 * Eine Bedingung, die ein Satz gezogener Werte erfüllen muss — `right` ist
 * entweder eine Zahl oder der Name eines anderen gezogenen Werts.
 */
export interface ValueConstraint {
  readonly left: string;
  readonly operator: ComparisonOperator;
  readonly right: number | string;
}

/**
 * Eine generierte Fassung: Vorlage plus Zahlenbereiche plus Bedingungen.
 * `template` trägt dieselben Felder wie die Aufgabe selbst — `{name}` in
 * Textfeldern wird gegen die gezogenen Werte aufgelöst.
 */
export interface GeneratedSlot {
  readonly template: Record<string, unknown>;
  readonly ranges: Readonly<Record<string, NumberRange>>;
  readonly constraints?: readonly ValueConstraint[];
}

export interface StorybookSegment {
  text: string;
  audio_path?: string;
  reading_ms?: number;
  /** Optional earliest spoken start on the absolute stage clock. */
  at_ms?: number;
}
export interface StorybookStageKey {
  at_ms:number; x:number; y:number; scale?:number; rotation?:number; opacity?:number;
  easing?:'linear'|'ease_in'|'ease_out'|'ease_in_out';
  sprite?:string;
}
export interface StorybookStageObject extends SceneLayer {
  id:string; z:number; depth?:number; anchor?:ScenePoint;
  start_ms?:number; end_ms?:number; keys:readonly StorybookStageKey[];
}
export interface StorybookStage {
  /** Full viewport coordinates; background is a decorative cropped sky/plate. */
  viewport?:boolean;
  background_asset_id?:string; objects:readonly StorybookStageObject[];
  cues?:readonly {at_ms:number;sound_asset_id:string}[];
}
export interface StorybookCameraPoint {
  /** Normalized focal point in the source image, centered where crop permits. */
  x: number;
  y: number;
  zoom: number;
}
export type StorybookCameraPreset = 'static' | 'slow_pan_left' | 'slow_pan_right' | 'slow_pan_up' | 'slow_pan_down' | 'gentle_zoom_in' | 'gentle_zoom_out';
export type StorybookLayerPreset = 'static' | 'float' | 'bob' | 'sway' | 'slide_in_left' | 'slide_in_right' | 'fade_in' | 'gentle_glow' | 'fly_path';
export interface StorybookLayer extends SceneLayer {
  /** Percent coordinates in the authored illustration; no gameplay or physics simulation. */
  flight?: {
    from?: ScenePoint;
    to: ScenePoint;
    control?: ScenePoint;
    vanish_on_arrival?: boolean;
    impact?: {
      effect: 'sparkle' | 'ring' | 'burst';
      duration_ms?: number;
      sound_asset_id?: string;
    };
    sound_asset_id?: string;
  };
  /** 0 = painted plane, positive foreground, negative far plane. */
  parallax_depth?: number;
  motion_preset?: StorybookLayerPreset;
  motion_ms?: number;
  motion_delay_ms?: number;
}
export interface StorybookPage {
  stage?:StorybookStage;
  camera_preset?: StorybookCameraPreset;
  camera?: { start: StorybookCameraPoint; end: StorybookCameraPoint };
  duration_ms?: number;
  transition?: 'cut' | 'fade' | 'dissolve';
  transition_ms?: number;
  layout?: 'single' | 'spread' | 'comic';
  text_position?: 'top' | 'bottom' | 'left' | 'right';
  id: string;
  illustration: string;
  alt?: string;
  segments: readonly StorybookSegment[];
  layers?: readonly StorybookLayer[];
  sound_asset_id?: string;
}
export interface StorybookConfig {
  presentation?: 'book' | 'cinematic' | ScenePresentationConfig;
  /** Optional passive film; interactive playback remains the legacy default. */
  playback?: 'interactive' | 'cutscene';
  captions?: boolean;
  music_asset_id?: string;
  music_volume?: number;
  layout?: 'single' | 'spread' | 'comic';
  title: string;
  cover?: string;
  pages: readonly StorybookPage[];
  auto?: boolean;
  turn_ms?: number;
  turn_sound_asset_id?: string;
  paper?: 'cream' | 'white' | 'dark';
}
