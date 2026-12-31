import { BoardNavigation } from '../events/assembly/board-navigation';
import { CityPaint,type CityPaintPreview } from './services/city-paint';
import { appendPaintStroke } from '../../services/strategy-core/grid-paint';
import { RouterLink } from '@angular/router';
import { PullTab,pullDirectionFor } from '../../ui/pull-tab/pull-tab';
import { toggleDisclosure } from '../../ui/pull-tab/disclosure';
import { entryStep } from '../../services/world-type.rules';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import type { WorldContext } from '../../models/content.types';
import type { BuildingInstance } from '../../models/world-progress.types';
import { legendaryViewOf, type LegendaryView } from '../../services/legendary-view.rules';
import { LegendWindow } from './legend-window/legend-window';
import {
  itemForNextGoal,
  nextGoal,
  type NextGoal,
  type PlacedView,
} from '../../services/base-view.rules';
import { buildInfo, type BuildInfo as BuildInfoView, type MenuTab } from '../../services/build-menu.rules';
import { cityId, cityOwner, DEFAULT_CATALOG_FILTERS, localCityId, type CatalogEntry } from '../../services/city-catalog.rules';
import { translate } from '../../services/city-land.rules';
import { CitySceneService } from '../../services/city-scene.service';
import {
  cellText,
  landmarkBuildingId,
  landmarkThingId,
  removalOf,
  thingAt,
  type CityThing,
  type DistrictView,
  type RoadTool,
} from '../../services/city-view.rules';
import type { Cell } from '../../services/city.rules';
import { ContentService } from '../../services/content.service';
import { GameSound } from '../../services/game-sound.service';
import { ideaRows, type IdeaAction, type IdeaRow } from '../../services/idea.rules';
import { inventoryEntries, type InventoryEntry } from '../../services/inventory.rules';
import { ContentError } from '../../ui/content-error/content-error';
import { Icon } from '../../ui/icon/icon';
import { GameMenu } from '../../ui/game-menu/game-menu';
import { RoundButton } from '../../ui/round-button/round-button';
import type { StockItem } from '../../ui/stock-bar/stock-bar';
import { BuildingList } from './building-list/building-list';
import { CityNote } from './city-note/city-note';
import { buildingNote, districtNote, landmarkNote, type CityNoteView } from './city-note/city-note.views';
import { CityCanvas } from './canvas/city-canvas';
import type { CellMark, CityHit, CityTool } from './canvas/city-canvas.types';
import { clamp } from './canvas/city-projection';
import { newlyOpened } from './canvas/district-memory';
import { IdeaBoard } from './idea-board/idea-board';
import { Price } from './price/price';
import { BuildInfo } from './build-info/build-info';
import { BuildMenu } from './build-menu/build-menu';
import { CityFooter, type FooterMode } from './city-footer/city-footer';
import { CityHeader } from './city-header/city-header';
import { NOTHING, type CityMessage } from './city.types';
import { CityFeedback } from './services/city-feedback';
import { CityHand, isHeld } from './services/city-hand';
import { CityRebuild } from './services/city-rebuild';
import { InventorySheet } from './inventory-sheet/inventory-sheet';
import { CityRoad } from './services/city-road';
import { StoreSheet } from './store-sheet/store-sheet';

/**
 * Die Stadt unter `stadt/:themeId` (ADR-053). Hier laufen Karte, Leisten und Fenster zusammen.
 * Was gewählt und in der Hand ist, halten `CityHand` und `CityRoad`, Züge führt `CityFeedback` aus.
 */
@Component({
  selector: 'qst-city',
  imports: [
    BuildInfo,
    BuildMenu,
    BuildingList,
    CityCanvas,
    CityFooter,
    CityHeader,
    CityNote,
    ContentError,
    GameMenu,
    IdeaBoard,
    InventorySheet,
    Icon,
    LegendWindow,
    Price,
    PullTab,
    RouterLink,
    RoundButton,
    StoreSheet,
  ],
  providers: [CitySceneService, CityFeedback, CityRebuild, CityHand, CityRoad, CityPaint],
  templateUrl: './city.html',
  styleUrl: './city.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'data-game-surface': '',
    '(window:offline)': 'feedback.showOffline()',
    '(document:keydown.escape)': 'onEscape($event)',
    '(window:resize)': 'refreshShellLayout()',
  },
})
export class City {
  protected readonly scene = inject(CitySceneService);
  protected readonly feedback = inject(CityFeedback);
  protected readonly hand = inject(CityHand);
  protected readonly road = inject(CityRoad);
  protected readonly paint = inject(CityPaint);
  protected readonly rebuild = inject(CityRebuild);
  private readonly content = inject(ContentService);
  private readonly sound = inject(GameSound);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  private readonly canvas = viewChild(CityCanvas);
  private readonly windowElement = viewChild<ElementRef<HTMLElement>>('window');
  private readonly buildingList = viewChild(BuildingList);

  readonly themeId = input.required<string>();
  readonly world = input<WorldContext | null>(null);
  /** Query-Parameter `from`: das Gebiet, von dem aus die Stadt geöffnet wurde. */
  readonly from = input<string | undefined>(undefined);
  /** Query-Parameter `build`: ein Gebäude oder `road`, das gleich in die Hand kommt. */
  readonly build = input<string | undefined>(undefined);
  /** Query-Parameter `focus`: Gebäude oder Instanz, deren Fenster offen sein soll. */
  readonly focus = input<string | undefined>(undefined);
  /** Query-Parameter `idea`: die Ideen-Ansicht mit dieser Karte. */
  readonly idea = input<string | undefined>(undefined);
  readonly welt = input<string | undefined>(undefined);

  protected readonly isMenuOpen = signal(false);
  protected readonly isGameMenuOpen = signal(false);
  protected readonly toolsOpen = signal(false);
  protected readonly paintMode=signal<'build'|'store'|'remove'|null>(null);
  private readonly paintBuilding=signal<string|null>(null);
  private readonly paintCells=signal<readonly Cell[]>([]);
  protected readonly pendingPaint=signal<CityPaintPreview|null>(null);
  protected readonly paintBusy=signal(false);
  protected readonly paintPreview=computed(()=>{
    const mode=this.paintMode();if(!mode)return null;
    return this.pendingPaint()??this.paint.preview(mode,this.paintBuilding(),this.paintCells());
  });
  protected readonly canPaintBuild=computed(()=>{
    const selection=this.hand.selection();
    if(this.rebuild.mode()!=='look'||selection.kind!=='place')return false;
    const loaded=this.scene.worldOf(cityOwner(selection.buildingId));
    const rule=loaded?.rules.buildings[localCityId(selection.buildingId)];
    return !!rule&&!rule.legendary;
  });

  protected readonly detailsOpen = signal(true);
  private readonly landscape = signal(this.document.defaultView?.matchMedia('(orientation: landscape)').matches ?? false);
  private readonly shellWidth=signal(this.document.defaultView?.innerWidth??1000);
  protected readonly stockPreviewCount=computed(()=>this.shellWidth()<570?1:this.shellWidth()<760?2:4);
  protected readonly pullDirectionFor=pullDirectionFor;
  protected readonly buildEdge=computed(()=>this.landscape()?'right' as const:'bottom' as const);
  protected readonly detailEdge=computed(()=>this.landscape()?'left' as const:'bottom' as const);
  private readonly detailSelection = effect(() => {
    this.hand.selection();
    untracked(()=>this.detailsOpen.set(true));
  });

  protected readonly isPlan = signal(false);
  private readonly candidateIds=signal<readonly string[]>([]);
  protected readonly candidates=computed(()=>this.candidateIds().flatMap(id=>this.scene.things().filter(thing=>thing.id===id)));

  protected readonly isInfluence = signal(false);
  protected readonly isBrowsingIdeas = signal(false);
  protected readonly ideaFocus = signal<string | null>(null);
  private readonly ideaWorld = signal<string | null>(null);
  protected readonly catalogFilters = signal(DEFAULT_CATALOG_FILTERS);
  protected readonly catalogTab = signal<MenuTab>('all');
  protected readonly catalogSearch = signal(false);
  protected readonly cursor = signal<Cell | null>(null);
  protected readonly swept = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly openings = signal<readonly string[]>([]);
  private hasFollowedLink = false;
  private enteredWorld: string | null = null;
  private centeredWorld: string | null = null;

  private readonly enterCity = effect(() => {
    const worldId = this.themeId();
    if (worldId === this.enteredWorld) return;
    this.enteredWorld = worldId;
    untracked(() => void this.enter(worldId));
  });

  /** Häuser, die hier leer zu sehen waren. Was schon gefüllt ankommt, meldet sich nicht. */
  private readonly emptyHouses = new Set<string>();
  private readonly chimeWhenStocked = effect(() => {
    const placed = this.allPlaced();

    untracked(() => {
      let isNewlyStocked = false;
      for (const { instance, ready } of placed) {
        if (ready === 0) this.emptyHouses.add(instance.id);
        else if (this.emptyHouses.delete(instance.id)) isNewlyStocked = true;
      }
      if (isNewlyStocked) this.sound.play('order_ready');
    });
  });

  /** Only the lightweight town automatically chooses an initial zero-input recipe.
   * Each explicit selection and existing save remains authoritative. */
  private readonly startIdleProduction=effect(()=>{
    const worlds=this.scene.worlds();
    if(!worlds.length||this.feedback.isSaving()||this.rebuild.mode()!=='look'||
      this.tool()!=='look'||this.isMenuOpen()||this.isPlan())return;
    untracked(()=>void this.feedback.startIdleProduction());
  });

  private readonly noteNewDistricts = effect(() => {
    const ground = this.scene.ground();
    if (ground === null) return;
    const open = ground.districts.filter(({ isOpen }: DistrictView) => isOpen).map(({ id }: DistrictView) => id);
    const opened = newlyOpened(this.document.defaultView?.localStorage, 'all', open);
    if (opened.length > 0) this.openings.set(opened);
  });

  /** Ein Verweis von außen wird einmal befolgt, sobald Stadt und Leinwand stehen. */
  private readonly followLink = effect(() => {
    if (this.hasFollowedLink || this.scene.loading() || this.scene.loaded() === null || this.canvas()?.isReady() !== true) return;
    this.hasFollowedLink = true;
    untracked(() => this.openWanted());
  });

  private readonly focusWorld = effect(() => {
    const id = this.welt() ?? this.themeId();
    const canvas = this.canvas();
    if (this.centeredWorld === id || this.scene.loading() || canvas?.isReady() !== true) return;
    const districts = this.scene.ground()?.districts.filter((district) => district.worldId === id) ?? [];
    const first = districts.find(({ isOpen }) => isOpen) ?? districts[0];
    if (first !== undefined) {
      this.centeredWorld = id;
      untracked(() => canvas.center(first));
    }
  });

  protected readonly tool = computed<CityTool>(() => {
    if(this.paintMode())return 'paint';
    const { kind } = this.hand.selection();
    if (kind === 'road') return 'road';

    return isHeld(this.hand.selection()) ? 'place' : 'look';
  });
  protected readonly isBuilding = computed<boolean>(
    () =>
      this.isMenuOpen() || !!this.paintMode() ||
      this.rebuild.mode() !== 'look' ||
      ['place', 'move', 'unstore', 'road', 'proposal'].includes(this.hand.selection().kind),
  );
  protected readonly confirmLabel = computed<string>(() => {
    if (this.rebuild.mode() === 'demolish') return 'Abreißen';
    const { kind } = this.hand.selection();
    if (kind === 'unstore' || this.rebuild.mode() === 'rebuild') return 'Hinstellen';

    return kind === 'move' ? 'Hierhin' : 'Bauen';
  });
  protected readonly secondLabel = computed<string | null>(() => {
    const { kind } = this.hand.selection();

    return this.rebuild.mode() === 'rebuild' && (kind === 'move' || kind === 'unstore') ? 'Einlagern' : null;
  });
  protected readonly toolbarId = computed<string | null>(() =>
    this.rebuild.mode() === 'demolish' ? this.selectedId() : null,
  );
  protected readonly inventory = computed<readonly InventoryEntry[]>(() => this.scene.worlds().flatMap(
    ({ world, snapshot }) => inventoryEntries(world, snapshot.world).map((entry) => ({
      ...entry, key: cityId(world.world_id, entry.key),
      instanceIds: entry.instanceIds.map((id) => cityId(world.world_id, id)),
      image: this.scene.asset(world, entry.image),
    })),
  ));
  protected readonly storedCount = computed(() => this.inventory().reduce((sum, entry) => sum + entry.instanceIds.length, 0));
  protected readonly allPlaced = computed(() => this.scene.worlds().flatMap(({ world, snapshot }) =>
    snapshot.placed.map((view) => ({
      ...view, world, instance: { ...view.instance, id: cityId(world.world_id, view.instance.id) },
    })),
  ));
  protected readonly districtGroups = computed(() => {
    const groups = new Map<string, { name: string; districts: DistrictView[] }>();
    for (const district of this.scene.ground()?.districts ?? []) {
      const id = district.worldId ?? '';
      const group = groups.get(id) ?? { name: this.scene.worldOf(id)?.world.title ?? district.name, districts: [] };
      group.districts.push(district);
      groups.set(id, group);
    }
    return [...groups].map(([id, group]) => ({ id, ...group }));
  });
  /** Was in Umbau und Abriss oben steht, solange nichts in der Hand ist. */
  protected readonly modeTip = computed<{ readonly title: string; readonly text: string } | null>(() => {
    const mode = this.rebuild.mode();
    if (mode === 'rebuild') return { title: 'Umbauen', text: 'Tippe ein Gebäude an.' };

    return mode === 'demolish'
      ? { title: 'Abreißen', text: 'Tippe ein Gebäude an. Du bekommst das Material zurück.' }
      : null;
  });
  protected readonly movingId = computed<string | null>(() => {
    const selection = this.hand.selection();

    return selection.kind === 'move' ? selection.id : null;
  });
  protected readonly selectedId = computed<string | null>(() => {
    const selection = this.hand.selection();
    if (selection.kind === 'proposal') return selection.fromId;

    return selection.kind === 'building' || selection.kind === 'landmark' ? selection.id : null;
  });
  protected readonly marks = computed<readonly CellMark[]>(() => {
    if(this.paintMode())return this.paintPreview()?.marks??[];
    const selection = this.hand.selection();

    return selection.kind === 'proposal'
      ? selection.cells.map((cell: Cell): CellMark => ({ ...cell, isOk: true }))
      : this.road.stroke();
  });
  protected readonly footerMode = computed<FooterMode>(() => {
    const { kind } = this.hand.selection();

    if (kind === 'road' || kind === 'proposal') return kind;
    const mode = this.rebuild.mode();

    return mode === 'look' ? 'idle' : mode;
  });

  protected readonly stock = computed<readonly StockItem[]>(() => {
    const loaded = this.scene.loaded();

    return (loaded?.snapshot.resources ?? []).map(({ id, name, image, stock }) => ({
      id,
      name,
      amount: stock,
      imageUrl: loaded === null || image === undefined ? null : this.content.assetUrl(loaded.world, image),
    }));
  });
  protected readonly goal = computed<NextGoal | null>(() => {
    const loaded = this.scene.loaded();

    return loaded === null ? null : nextGoal(loaded.world, loaded.rules, loaded.snapshot);
  });
  /** Dem nächsten Ziel fehlt ein Ding, das im Atelier geflickt wird. */
  protected readonly needsAtelier = computed<boolean>(() => {
    const loaded = this.scene.loaded();

    return loaded !== null && itemForNextGoal(loaded.world, loaded.rules, loaded.snapshot) !== null;
  });
  protected readonly mapLink = computed<readonly string[]>(() => {
    const origin = this.from();
    const root = ['/theme', this.themeId()];

    return origin !== undefined && this.world()?.maps.some((map) => map.id === origin)
      ? [...root, 'map', origin]
      : [...root, entryStep(this.world()?.world_type)];
  });
  protected readonly atelierLink = computed<readonly string[] | null>(() =>
    this.needsAtelier() ? ['/theme', this.themeId(), 'atelier'] : null,
  );
  protected readonly ideaView = computed(() => this.scene.worldOf(this.ideaWorld() ?? this.themeId()));
  protected readonly ideas = computed<readonly IdeaRow[]>(() => {
    const loaded = this.ideaView();

    return loaded === null || !this.isBrowsingIdeas() ? [] : ideaRows(loaded.world, loaded.rules, loaded.snapshot);
  });

  protected readonly info = computed<BuildInfoView | null>(() => {
    const selection = this.hand.selection();
    const loaded = this.selectionWorld();
    if (loaded === null || selection.kind !== 'info') return null;
    const option = this.optionOf(selection.buildingId);

    return option === undefined ? null : buildInfo(loaded.world, loaded.rules, loaded.snapshot.world, option);
  });

  protected readonly selectedBuildId = computed(() => {
    const selection = this.hand.selection();
    return selection.kind === 'info' ? selection.buildingId : '';
  });

  protected readonly selectionWorld = computed(() => {
    const selection = this.hand.selection();
    if (selection.kind === 'place' || selection.kind === 'info') return this.scene.worldOf(cityOwner(selection.buildingId));
    if ('id' in selection) return this.scene.worldOf(cityOwner(selection.id));
    return this.scene.loaded();
  });

  protected readonly note = computed<CityNoteView | null>(() => {
    const selection = this.hand.selection();
    const loaded = this.selectionWorld();
    if (loaded === null || this.rebuild.mode() !== 'look') return null;
    const { world, rules, snapshot } = loaded;
    if (selection.kind === 'building') {
      const placed = this.hand.placedOf(selection.id);
      if (placed === null) return null;
      return buildingNote(world, rules, snapshot, placed);
    }
    if (selection.kind === 'landmark') return landmarkNote(world, rules, snapshot, localCityId(selection.id));
    if (selection.kind !== 'district') return null;
    const district = this.scene.ground()?.districts.find(({ id }: DistrictView) => id === selection.id);

    return district === undefined ? null : districtNote(world, rules, snapshot, {
      ...translate(district, { x: -loaded.origin.x, y: -loaded.origin.y }), id: localCityId(district.id),
    });
  });
  /** Das legendäre Gebäude hat statt des Zettels ein eigenes Fenster. */
  protected readonly legend = computed<LegendaryView | null>(() => {
    const selection = this.hand.selection();
    const loaded = this.selectionWorld();
    if (loaded === null || selection.kind !== 'building' || this.rebuild.mode() !== 'look') return null;
    const view = legendaryViewOf(loaded.world, loaded.rules, loaded.snapshot.world);

    return view !== null && view.instanceId === localCityId(selection.id) ? view : null;
  });
  /** Ob in der Hand oder zum Setzen ein legendäres Gebäude ist. */
  protected readonly isPlacingLegendary = computed<boolean>(() => {
    const selection = this.hand.selection();
    const loaded = this.selectionWorld();
    if (loaded === null || (selection.kind !== 'move' && selection.kind !== 'unstore')) return false;
    const id = localCityId(selection.id);
    const { base, stored = [] } = loaded.snapshot.world;
    const building = [...base.buildings, ...stored].find((entry: BuildingInstance) => entry.id === id);

    return building !== undefined && loaded.rules.buildings[building.buildingId]?.legendary === true;
  });
  protected readonly isCutOff = computed<boolean>(() => {
    const selection = this.hand.selection();

    return selection.kind === 'building' && (this.hand.placedOf(selection.id)?.isCutOff ?? false);
  });

  /** Beim Setzen steht oben, was gerade in der Hand ist. Beim Versetzen kostet es nichts. */
  protected readonly placing = computed<{ readonly name: string; readonly option: CatalogEntry | null } | null>(() => {
    const selection = this.hand.selection();
    const name = this.hand.ghost()?.name;
    if (name === undefined) return null;

    return { name, option: selection.kind === 'place' ? (this.optionOf(selection.buildingId) ?? null) : null };
  });

  /** Die eine Zeile oben: erst was gerade geschah oder nicht ging, sonst was zu tun ist. */
  protected readonly hint = computed<CityMessage | null>(() => {
    const message = this.feedback.message();
    if (message !== null) return message;
    if (this.scene.loading()) return { kind: 'done', text: 'Die Stadt wird geladen.' };
    const problem = this.road.problem();
    if (problem !== null) return { kind: 'error', text: problem };
    const selection = this.hand.selection();
    if (selection.kind === 'road') {
      const text = selection.tool === 'lay' ? 'Weg ziehen' : 'Weg entfernen';

      return { kind: 'done', text };
    }
    return null;
  });

  constructor() {
    const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    inject(DestroyRef).onDestroy(new BoardNavigation(host,true).attach());
    this.scene.bind(this.themeId, this.world);
    this.feedback.canvas = () => this.canvas();
  }

  protected press({ cell, thingId, alternatives }: CityHit): void {
    this.closeTools();
    if(this.paintMode())return;
    this.cursor.set(null);
    this.feedback.clear();
    this.candidateIds.set([]);
    if(alternatives&&alternatives.length>1&&this.rebuild.mode()==='look'&&this.tool()==='look'){
      this.hand.put();this.isMenuOpen.set(false);this.candidateIds.set(alternatives);return;
    }
    if (thingId !== null) {
      this.pickThing(thingId);

      return;
    }
    const district = this.rebuild.mode() !== 'look' ? null : this.scene.districtAt(cell);
    if (district?.isUnavailable) {
      this.hand.put();
      this.feedback.fail(`Die Regeln für „${district.name}“ sind gerade nicht verfügbar.`);
      return;
    }
    if (district !== null) this.isMenuOpen.set(false);
    this.hand.put(district === null ? NOTHING : { kind: 'district', id: district.id });
  }

  /** Öffnet das Fenster. Was im Haus bereitliegt, kommt gleich mit. */
  protected pickThing(id: string, collect=true): void {
    this.candidateIds.set([]);
    const thing = this.scene.things().find((entry: CityThing) => entry.id === id);
    if (thing === undefined) return;
    this.isMenuOpen.set(false);
    if (this.rebuild.mode() !== 'look') {
      this.pickInMode(thing);

      return;
    }
    this.hand.put({ kind: thing.isLandmark ? 'landmark' : 'building', id });
    this.revealAboveWindow(thing);
    if (collect&&!this.isPlan()&&thing.ready > 0) void this.feedback.collect([id]);
  }

  protected pickFromList(id: string): void {
    this.feedback.clear();
    this.pickThing(id,false);
    this.focusSelected();
    this.canvas()?.focus();
  }

  protected refreshShellLayout():void {
    this.landscape.set(this.document.defaultView?.matchMedia('(orientation: landscape)').matches ?? false);
    this.shellWidth.set(this.document.defaultView?.innerWidth??1000);
  }
  protected toggleTools():void {this.toolsOpen.update(toggleDisclosure);}
  protected closeTools():void {this.toolsOpen.set(false);}
  protected toggleDetails():void {
    this.detailsOpen.update(toggleDisclosure);
    if(this.detailsOpen())this.focusSelected();
  }
  protected openList(): void {
    this.closeTools();
    this.candidateIds.set([]);this.buildingList()?.open();
  }
  protected candidateWorld(id:string):string{return this.scene.worldOf(cityOwner(id))?.world.title??''}
  protected pickCandidate(id:string):void {this.pickThing(id,false);this.focusSelected()}
  protected closeCandidates():void{this.candidateIds.set([])}
  protected togglePlan():void{this.closeCandidates();this.isPlan.update(v=>!v)}
  protected zoomIn():void{this.canvas()?.zoomIn()}
  protected zoomOut():void{this.canvas()?.zoomOut()}
  protected focusSelected():void{
    const id=this.selectedId(),thing=this.scene.things().find(t=>t.id===id);
    if(thing)this.revealAboveWindow(thing,true);
  }

  protected centerDistrict(id: string): void {
    this.closeCandidates();
    const district = this.scene.ground()?.districts.find((entry) => entry.id === id);
    if (district === undefined) return;
    this.hand.put();
    this.canvas()?.center(district);
    this.canvas()?.focus();
  }

  protected sweep(id: string): void {
    this.swept.update((ids: ReadonlySet<string>) => new Set([...ids, id]));
  }

  protected async collectSwept(): Promise<void> {
    const ids = [...this.swept()];
    if (ids.length > 0) await this.feedback.collect(ids);
    this.swept.update((swept: ReadonlySet<string>) => new Set([...swept].filter((id: string) => !ids.includes(id))));
  }

  protected startPaint(mode:'build'|'store'|'remove'):void {
    if(this.feedback.isSaving()||this.paintBusy()||this.rebuild.mode()!=='look')return;
    const selection=this.hand.selection();
    if(mode==='build'&&(!this.canPaintBuild()||selection.kind!=='place'))return;
    this.closeTools();this.closeCandidates();this.feedback.clear();this.road.drop();this.cursor.set(null);
    this.isMenuOpen.set(false);
    this.paintBuilding.set(mode==='build'&&selection.kind==='place'?selection.buildingId:null);
    if(mode!=='build')this.hand.put();
    this.paintCells.set([]);this.pendingPaint.set(null);this.paintMode.set(mode);
    this.canvas()?.focus();
  }
  protected stopPaint():void {
    const mode=this.paintMode();if(!mode||this.paintBusy())return;
    this.paintCells.set([]);this.pendingPaint.set(null);this.paintMode.set(null);this.paintBuilding.set(null);
    if(mode==='build')this.hand.put();
    this.canvas()?.focus();
  }
  protected extendStroke(cells:readonly Cell[]):void {
    if(!this.paintMode()){this.road.extend(cells);return;}
    if(this.paintBusy()||this.feedback.isSaving()||this.pendingPaint()||!cells.length)return;
    const prior=this.paintCells(),last=prior.at(-1),start=cells[0];
    const next=appendPaintStroke(prior,last??start,start);
    this.paintCells.set(appendPaintStroke(next,start,cells.at(-1)!));
  }
  protected async finishStroke():Promise<void> {
    const mode=this.paintMode();
    if(!mode){await this.road.finish();return;}
    if(this.paintBusy()||this.feedback.isSaving()||this.pendingPaint())return;
    const preview=this.paintPreview();
    if(!preview?.acceptedCount){this.paintCells.set([]);if(preview?.rejectedCount)this.feedback.fail('Kein passender Platz.');return;}
    if(mode==='remove'){this.pendingPaint.set(preview);return;}
    await this.commitPaint(preview);
  }
  protected abortStroke():void {
    if(!this.paintMode()){this.road.drop();return;}
    if(!this.paintBusy()&&!this.pendingPaint())this.paintCells.set([]);
  }
  protected async confirmPaint():Promise<void>{
    const pending=this.pendingPaint();if(this.paintMode()!=='remove'||!pending)return;
    await this.commitPaint(pending);
  }
  protected cancelPaintPreview():void{
    if(this.paintBusy())return;this.pendingPaint.set(null);this.paintCells.set([]);
  }
  private async commitPaint(preview:CityPaintPreview):Promise<void>{
    if(this.paintBusy()||this.feedback.isSaving()||!preview.acceptedCount)return;
    this.paintBusy.set(true);
    try {await this.paint.apply(preview);}
    finally{this.paintBusy.set(false);this.paintCells.set([]);this.pendingPaint.set(null);this.canvas()?.focus();}
  }

  protected openMenu(): void {
    this.stopPaint();
    this.closeTools();
    this.closeCandidates();
    this.feedback.clear();
    this.hand.put();
    this.hand.forgetLast();
    this.isMenuOpen.set(true);
  }

  protected openMenuAt(tab: MenuTab): void {
    this.catalogTab.set(tab);
    this.openMenu();
  }

  protected closeMenu(): void {
    this.stopPaint();
    this.closeTools();
    this.feedback.clear();
    this.hand.put();
    this.isMenuOpen.set(false);
    this.canvas()?.focus();
  }

  protected place(buildingId: string): void {
    this.stopPaint();
    this.closeTools();
    this.isMenuOpen.set(false);
    this.hand.take(buildingId, this.canvas()?.middleCell() ?? { x: 0, y: 0 });
    this.canvas()?.focus();
  }

  protected showInfo({ id }: CatalogEntry): void {
    this.feedback.clear();
    this.hand.put({ kind: 'info', buildingId: id });
  }

  protected chooseRoad(tool: RoadTool): void {
    this.feedback.clear();
    this.isMenuOpen.set(false);
    this.hand.put({ kind: 'road', tool });
    this.canvas()?.focus();
  }

  protected proposeRoad(): void {
    const id = this.selectedId();
    const thing = this.scene.things().find((entry: CityThing) => entry.id === id);
    if (thing !== undefined) this.road.propose(thing);
  }

  protected openIdeas(focusId: string | null = null, worldId = this.themeId()): void {
    this.feedback.clear();
    this.hand.put();
    this.ideaFocus.set(focusId);
    this.ideaWorld.set(worldId);
    this.isBrowsingIdeas.set(true);
  }

  protected closeIdeas(): void {
    this.feedback.clear();
    this.isBrowsingIdeas.set(false);
    afterNextRender(() => this.canvas()?.focus(), { injector: this.injector });
  }

  protected async actOnIdea(action: IdeaAction): Promise<void> {
    const owner = this.ideaView()?.world.world_id ?? this.themeId();
    switch (action.kind) {
      case 'buy':
        await this.feedback.runFor(owner, { type: 'buy_idea', blueprintId: action.blueprintId });
        break;
      case 'shelf':
        this.isBrowsingIdeas.set(false);
        this.offerBuilding(cityId(owner, action.buildingId));
        break;
      case 'building':
        this.isBrowsingIdeas.set(false);
        this.pickThing(cityId(owner, action.instanceId));
        break;
    }
  }

  protected async chooseProduction(recipeId: string): Promise<void> {
    const selection = this.hand.selection();
    if (this.feedback.isSaving() || selection.kind !== 'building') return;
    await this.feedback.runFor(cityOwner(selection.id), { type: 'start_order', id: localCityId(selection.id), recipeId });
    this.canvas()?.focus();
  }

  protected readonly collectableCount=this.feedback.collectableCount;

  protected async collectAll():Promise<void>{
    if(this.rebuild.mode()!=='look'||this.tool()!=='look'||this.feedback.isSaving())return;
    this.feedback.clear();await this.feedback.collectAll();
  }

  protected async collectSelected(): Promise<void> {
    const selection = this.hand.selection();
    if (this.feedback.isSaving() || selection.kind !== 'building') return;
    await this.feedback.collect([selection.id]);
    this.canvas()?.focus();
  }

  protected async improve(): Promise<void> {
    const selection = this.hand.selection();
    if (this.feedback.isSaving() || !('id' in selection)) return;
    const owner = cityOwner(selection.id);
    const local = localCityId(selection.id);
    if (selection.kind === 'building') await this.feedback.runFor(owner, { type: 'upgrade', id: local });
    if (selection.kind === 'district') {
      if ((await this.feedback.runFor(owner, { type: 'buy_parcel', parcelId: local })) !== null) this.hand.put();
    }
    if (selection.kind === 'landmark') {
      const buildingId = landmarkBuildingId(local);
      for (const effect of (await this.feedback.runFor(owner, { type: 'restore_landmark', buildingId })) ?? []) {
        if (effect.type === 'landmark_restored') this.hand.put({ kind: 'building', id: cityId(owner, effect.instanceId) });
      }
    }
    // Der gedrückte Knopf ist während des Speicherns gesperrt und verliert dabei den Fokus.
    this.canvas()?.focus();
  }

  protected async remove(): Promise<void> {
    const selection = this.hand.selection();
    if (this.feedback.isSaving() || selection.kind !== 'building') return;
    if ((await this.feedback.runFor(cityOwner(selection.id), { type: 'remove_building', id: localCityId(selection.id) })) === null) return;
    this.hand.put();
    this.canvas()?.focus();
  }

  protected async confirm(): Promise<void> {
    if (this.rebuild.mode() === 'demolish') await this.remove();
    else await this.hand.confirm();
    this.canvas()?.focus();
  }

  /** Legt weg, was in der Hand ist, sonst das Fenster und zuletzt das Baumenü. */
  protected cancel(): void {
    this.closeTools();
    if(this.paintMode()){if(this.pendingPaint())this.cancelPaintPreview();else this.stopPaint();return;}
    if(this.candidateIds().length){this.closeCandidates();return;}
    if (this.isBrowsingIdeas()) {
      this.closeIdeas();

      return;
    }
    const selection = this.hand.selection();
    this.feedback.clear();
    this.road.drop();
    this.cursor.set(null);
    if (selection.kind === 'none') {
      const mode = this.rebuild.mode();
      if (this.isMenuOpen()) this.closeMenu();
      // Ein Umbau mit Änderungen endet nur über „Rückgängig“ oder „Speichern“.
      else if (mode === 'demolish' || (mode === 'rebuild' && this.scene.draft().size === 0)) this.leaveMode();

      return;
    }
    if (selection.kind === 'move' && this.rebuild.mode() === 'look') this.hand.put({ kind: 'building', id: selection.id });
    else if (selection.kind === 'proposal') this.hand.put({ kind: 'building', id: selection.fromId });
    else this.hand.put();
    this.canvas()?.focus();
  }

  /** Ein offener Dialog behält den Vorrang. */
  protected onEscape(event: Event): void {
    if (event.defaultPrevented || this.document.querySelector('dialog[open]') !== null) return;
    if (this.toolsOpen()) {this.closeTools();event.preventDefault();return;}
    if(this.paintMode()){if(this.pendingPaint())this.cancelPaintPreview();else this.stopPaint();event.preventDefault();return;}
    if (!this.isBrowsingIdeas() && this.detailsOpen() && (this.info()||this.legend()||this.note())) {this.detailsOpen.set(false);event.preventDefault();return;}
    const handled=this.hand.selection().kind!=='none'||this.isMenuOpen()||this.rebuild.mode()!=='look';
    if (!handled) this.cursor.set(null);
    else{this.cancel();event.preventDefault();}
  }

  protected stepCursor(step: Cell): void {
    const ghost = this.paintMode()?null:this.hand.ghost();
    const ground = this.scene.ground();
    const canvas = this.canvas();
    if (ground === null || canvas === undefined) return;
    if (ghost !== null) {
      this.hand.moveGhost({ x: ghost.x + step.x, y: ghost.y + step.y });
      canvas.reveal({ x: ghost.x + step.x, y: ghost.y + step.y, columns: ghost.width, rows: ghost.height });

      return;
    }
    const from = this.cursor();
    const cell =
      from === null
        ? canvas.middleCell()
        : { x: clamp(from.x + step.x, ground.minX ?? 0, ground.columns - 1), y: clamp(from.y + step.y, ground.minY ?? 0, ground.rows - 1) };
    this.cursor.set(cell);
    canvas.reveal({ ...cell, columns: 1, rows: 1 });
    this.feedback.announcement.set(cellText(ground, this.scene.things(), this.allPlaced(), cell));
  }

  protected async pressCursor(): Promise<void> {
    if(this.paintMode()){const cell=this.cursor()??this.canvas()?.middleCell();if(cell){this.extendStroke([cell]);await this.finishStroke();}return;}
    if (this.hand.ghost() !== null) {
      await this.confirm();

      return;
    }
    const cell = this.cursor()??this.canvas()?.middleCell();
    if (!cell) return;
    if (this.hand.selection().kind === 'road') {
      this.road.extend([cell]);
      await this.road.finish();
    } else {
      this.press({ cell, thingId: thingAt(this.scene.things(), cell)?.id ?? null });
      this.cursor.set(cell);
    }
  }

  protected startMode(mode: 'rebuild' | 'demolish'): void {
    this.stopPaint();
    this.closeTools();
    this.closeCandidates();
    this.feedback.clear();
    this.road.drop();
    this.hand.put();
    this.hand.forgetLast();
    this.isMenuOpen.set(false);
    this.rebuild.start(mode);
    this.canvas()?.focus();
  }

  /** Verlässt Umbau oder Abriss. Was nicht gespeichert ist, ist damit verworfen. */
  protected leaveMode(): void {
    this.feedback.clear();
    this.hand.put();
    this.rebuild.leave();
    this.canvas()?.focus();
  }

  protected finish(): void {
    if (this.rebuild.mode() === 'demolish') this.leaveMode();
    else this.cancel();
  }

  protected async saveRebuild(): Promise<void> {
    this.feedback.clear();
    this.hand.put();
    await this.rebuild.save();
    this.canvas()?.focus();
  }

  protected placeStored(id: string): void {
    this.hand.takeStored(id, this.canvas()?.middleCell() ?? { x: 0, y: 0 });
    this.canvas()?.focus();
  }

  /** Der zweite Knopf am Umriss beim Umbau. Aus dem Inventar Genommenes wandert einfach zurück. */
  protected storeHeld(): void {
    const selection = this.hand.selection();
    this.feedback.clear();
    if (selection.kind === 'move' && !this.rebuild.store(selection.id)) return;
    this.hand.put();
    this.canvas()?.focus();
  }

  protected async storeSelected(): Promise<void> {
    const selection = this.hand.selection();
    if (this.feedback.isSaving() || selection.kind !== 'building') return;
    const problem = this.note()?.removal?.storeProblem ?? null;
    if (problem !== null) {
      this.feedback.fail(problem);

      return;
    }
    if ((await this.feedback.runFor(cityOwner(selection.id), { type: 'store_building', id: localCityId(selection.id) })) === null) return;
    this.hand.put();
    this.canvas()?.focus();
  }

  private async enter(worldId: string): Promise<void> {
    const stored = await this.scene.enter(worldId);
    if (this.scene.missed()) this.feedback.fail('Teile der Stadt konnten nicht geladen werden.');
    if (stored === 0) return;
    const subject = stored === 1 ? 'Ein Gebäude hatte' : `${stored} Gebäude hatten`;
    this.feedback.report(`${subject} keinen Platz mehr und liegt sicher im Inventar.`, false, 'moment');
  }

  /** Beim Umbau kommt das Haus in die Hand, beim Abreißen erscheint die Frage direkt an ihm. */
  private pickInMode(thing: CityThing): void {
    this.hand.put();
    if (thing.isLandmark) {
      this.feedback.fail('Das bleibt stehen.');
    } else if (this.rebuild.mode() === 'rebuild') {
      this.hand.put({ kind: 'move', id: thing.id, x: thing.x, y: thing.y });
    } else {
      const loaded = this.scene.worldOf(cityOwner(thing.id));
      const placed = this.hand.placedOf(thing.id);
      if (loaded === null || placed === null) return;
      const { problem, refundText } = removalOf(loaded.rules, loaded.snapshot, placed.instance);
      if (problem !== null) {
        this.feedback.fail(problem);

        return;
      }
      this.hand.put({ kind: 'building', id: thing.id });
      this.feedback.report(refundText);
    }
  }

  private openWanted(): void {
    const idea = this.idea();
    const build = this.build();
    const focus = this.focus();
    if (idea !== undefined && this.scene.offersIdeas()) this.openIdeas(idea);
    else if (build === 'road' && this.scene.hasRoads()) this.chooseRoad('lay');
    else if (build !== undefined) this.offerBuilding(cityId(this.themeId(), build));
    else if (focus !== undefined) {
      const snapshot = this.scene.loaded()?.snapshot;
      const placed = snapshot?.placed.find(({ instance }: PlacedView) => instance.buildingId === focus);
      const stored = snapshot?.world.stored?.find((building: BuildingInstance) => building.buildingId === focus);
      // Was noch im Inventar liegt, kommt gleich zum Aufstellen in die Hand.
      if (placed === undefined && stored !== undefined) this.placeStored(cityId(this.themeId(), stored.id));
      else this.pickThing(cityId(this.themeId(), placed?.instance.id ?? focus));
    }
  }

  /** Nimmt das Haus in die Hand, oder sagt im Info-Fenster, was noch fehlt. */
  private offerBuilding(buildingId: string): void {
    const option = this.optionOf(buildingId);
    if (option === undefined) {
      // Ein Wahrzeichen steht nicht im Menü, sondern als Ruine an seinem Platz.
      this.pickThing(cityId(cityOwner(buildingId), landmarkThingId(localCityId(buildingId))));

      return;
    }
    if (option.blocker === null) this.place(buildingId);
    else {
      this.openMenu();
      this.showInfo(option);
    }
  }

  private optionOf(buildingId: string): CatalogEntry | undefined {
    return this.scene.options().find((option) => option.id === buildingId);
  }

  /** Erst wenn das Fenster steht, ist bekannt, wie viel Stadt es verdeckt. */
  private revealAboveWindow({ id, x, y, width, height }: CityThing,enlarge=false): void {
    afterNextRender(
      () => {
        const top = this.windowElement()?.nativeElement.getBoundingClientRect().top;
        this.canvas()?.revealThing(id,{ x, y, columns: width, rows: height },top,enlarge);
      },
      { injector: this.injector },
    );
  }
}
