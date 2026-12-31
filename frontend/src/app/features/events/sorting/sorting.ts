import { learningControls } from '../learning-controls';
import { learningHaptic } from '../learning-haptic';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import { SortingCategory, SortingConfig, SortingItem } from '../../../models/content.types';
import { EventContext } from '../../../models/event-runtime.types';
import { GameSound } from '../../../services/game-sound.service';
import { ContentService } from '../../../services/content.service';
import { NarrationService } from '../../../services/narration.service';
import { seededRandom } from '../../../services/variation';
import { ImageSlot } from '../../../ui/image-slot/image-slot';
import { PickPlace } from '../../../ui/pick-place/pick-place';
import { PickSource } from '../../../ui/pick-place/pick-source';
import { PickTarget } from '../../../ui/pick-place/pick-target';
import { ReadAloudButton } from '../../../ui/read-aloud-button/read-aloud-button';
import { TaskCard } from '../../../ui/task-card/task-card';
import { MISS_NOTICE } from '../../../ui/task-card/task-card.types';
import { EpisodeRun } from '../../episode/episode-run';
import { questionAudioUrlOf } from '../question-audio';
import { CategoryView, ItemState, ItemView, PlacedItemView, drawPlayedItems, fixedSortingSlots, sortingVisualLabels } from './sorting.types';

/** Wie lange ein falsch einsortierter Gegenstand rot bleibt, bevor er wieder normal aussieht. */
const WRONG_FEEDBACK_MS = 900;

/**
 * Eventtyp `sorting`: Zwei bis vier Körbe, ein Vorrat an Gegenständen, das Kind
 * legt jeden dorthin, wo er hingehört.
 *
 * Bedient wird auf zwei Wegen, die beide in derselben Auswertung enden
 * (`ui/pick-place/`): Gegenstand antippen und dann den Korb antippen — oder ihn
 * mit dem Finger hinüberziehen. Der Tipp-Weg trägt, weil er mit der Tastatur
 * genauso läuft wie mit dem Finger; das Ziehen ist die Zugabe.
 *
 * Ein Fehlgriff ist kein Sackgassen-Ende — der Gegenstand kommt zurück in den
 * Vorrat. Für den Stern zählt die ganze Aufgabe: nur wenn **jeder** Gegenstand
 * beim ersten Versuch im richtigen Korb landete, gibt es ihn (ADR-014).
 */
@Component({
  selector: 'qst-sorting',
  imports: [TaskCard, ImageSlot, PickSource, PickTarget, ReadAloudButton],
  templateUrl: './sorting.html',
  styleUrl: './sorting.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PickPlace],
})
export class Sorting {
  private readonly haptic=learningHaptic();
  private readonly sound = inject(GameSound);
  private readonly content = inject(ContentService);
  private readonly narration = inject(NarrationService);
  private readonly run = inject(EpisodeRun);
  private readonly finishStep = this.run.bindFinish(() => this.context().output);
  private readonly pickPlace = inject(PickPlace);
  private readonly destroyRef = inject(DestroyRef);

  readonly config = input.required<SortingConfig>();
  readonly context = input.required<EventContext>();

  /**
   * Die Gegenstände dieser Runde, gezogen aus dem Vorrat und gemischt.
   * Bewusst kein `computed`: Die Ziehung passiert einmal beim Öffnen der
   * Aufgabe, sonst sprängen die Gegenstände bei jedem Neuzeichnen.
   *
   * Der Startwert kommt aus dem Lauf, nicht aus der Komponente (Plan Phase 1,
   * AK 3) — derselbe Lauf zeigt dieselbe Ziehung wieder.
   */
  private readonly playedItems = linkedSignal<
    { readonly config: SortingConfig; readonly seed: number },
    readonly SortingItem[]
  >({
    source: () => ({ config: this.config(), seed: this.run.eventSeed() ?? 0 }),
    computation: ({ config, seed }) => drawPlayedItems(config, seededRandom(seed)),
  });

  /** Welcher Gegenstand in welchem Korb liegt — es stehen nur richtige Ablagen drin. */
  private readonly placements = signal<Readonly<Record<string, string>>>({});
  /** Der zuletzt falsch einsortierte Gegenstand, solange die Rückmeldung steht. */
  private readonly wrongItemId = signal<string | null>(null);
  /** Ein einziger Fehlgriff kostet den Stern für die ganze Aufgabe. */
  private readonly mistakeCount = signal(0);
  /** Der Hinweis bleibt bis zum nächsten richtigen Griff, die rote Markierung nur kurz. */
  private readonly isMissed = signal(false);

  private wrongTimeout: ReturnType<typeof setTimeout> | undefined;
  private readonly dropTimers=new Set<ReturnType<typeof setTimeout>>();
  protected readonly drops=signal<readonly (PlacedItemView&{category:string})[]>([]);
  protected receiving(category:string):boolean{return this.drops().some(r=>r.category===category);}
  protected readonly labelsVisible=computed(()=>sortingVisualLabels(this.config()));
  protected readonly questionVisible=computed(()=>this.config().presentation!=='scene');

  protected readonly tapOnly=signal(false);
  protected readonly spokenEverything = this.narration.spokenEverything;
  protected toggleTapOnly():void {if(!this.pickPlace.pointerActive)this.tapOnly.update(v=>!v);}
  protected readonly placedCount = computed(() => Object.keys(this.placements()).length);
  protected readonly totalCount = computed(() => this.playedItems().length);
  protected readonly solved = computed<boolean>(() => this.openItems().length === 0);

  protected readonly questionAudioUrl = computed<string | undefined>(() =>
    questionAudioUrlOf(this.content, this.context(), this.config().question_audio_path),
  );

  protected readonly noticeAudioUrl = computed<string | undefined>(() => {
    const config = this.config();
    let audioPath: string | undefined;
    if (this.solved()) audioPath = config.feedback_correct_audio_path;
    else if (this.isMissed()) audioPath = config.feedback_wrong_audio_path;

    return questionAudioUrlOf(this.content, this.context(), audioPath);
  });

  protected readonly questionText = computed<string>(() => {
    const config = this.config();

    return this.narration.textFor(config.question, config.question_simple);
  });

  /** Was noch im Vorrat liegt — ein einsortierter Gegenstand verschwindet hier. */
  protected readonly openItems = computed<readonly ItemView[]>(() => {
    const placements = this.placements();
    const selectedId = this.pickPlace.selectedItemId();
    const wrongId = this.wrongItemId();

    return this.playedItems()
      .filter((item: SortingItem) => placements[item.id] === undefined)
      .map((item: SortingItem) => ({
        id: item.id,
        label: item.label,
        imageUrl: this.assetUrlOf(item.image),
        placeholderLabel: item.image ?? item.label,
        audioUrl: this.assetUrlOf(item.audio_path),
        state: itemStateFor(item.id, selectedId, wrongId),
      }));
  });

  protected readonly supplySlots = computed(() => fixedSortingSlots(this.playedItems(),this.openItems()));

  protected readonly categoryViews = computed<readonly CategoryView[]>(() => {
    const placements = this.placements();
    const items = this.playedItems();

    return this.config().categories.map((category: SortingCategory) => {
      const placedItems = items
        .filter((item: SortingItem) => placements[item.id] === category.id)
        .map((item: SortingItem): PlacedItemView => ({
          id: item.id,
          label: item.label,
          imageUrl: this.assetUrlOf(item.image),
          placeholderLabel: item.image ?? item.label,
        }));

      return {
        id: category.id,
        label: category.label,
        audioUrl: this.assetUrlOf(category.audio_path),
        imageUrl: this.assetUrlOf(category.image),
        placeholderLabel: category.image ?? category.label,
        containerUrl:this.assetUrlOf(category.container_image),
        containerFrontUrl:this.assetUrlOf(category.container_front),
        placedItems,
        ariaLabel: ariaLabelFor(category.label, placedItems),
      };
    });
  });

  protected readonly notice = computed<string | null>(() => {
    if (!this.solved()) {
      return this.isMissed() ? MISS_NOTICE : null;
    }

    return this.mistakeCount() === 0 ? 'Alles richtig einsortiert!' : 'Geschafft!';
  });

  /** Vor dieser Aufgabe abgeschlossene Aufgaben — daraus werden die Fortschrittspunkte. */

  constructor() {
    learningControls(()=>{if(!this.pickPlace.selectedItemId())return false;this.pickPlace.clearSelection();return true;});
    this.run.trackInteraction({ placements: this.placements, mistakeCount: this.mistakeCount });
    this.destroyRef.onDestroy(() => {clearTimeout(this.wrongTimeout);for(const timer of this.dropTimers)clearTimeout(timer);});
  }

  /**
   * Ein Gegenstand ist in einem Korb gelandet — ob getippt oder gezogen, sieht
   * diese Stelle nicht und muss sie nicht sehen.
   */
  protected onPlaced(categoryId: string, itemId: string): void {
    const item = this.playedItems().find((candidate: SortingItem) => candidate.id === itemId);

    if (item === undefined || this.placements()[itemId] !== undefined) {
      return;
    }

    this.clearWrongFeedback();

    if (item.category === categoryId) {
      const drop={id:item.id,label:item.label,imageUrl:this.assetUrlOf(item.image),placeholderLabel:item.image??item.label,category:categoryId};
      this.drops.update(rows=>[...rows,drop]);
      const timer=setTimeout(()=>{this.drops.update(rows=>rows.filter(r=>r.id!==itemId));this.dropTimers.delete(timer);},650);
      this.dropTimers.add(timer);
      this.placements.update((placements: Readonly<Record<string, string>>) => ({
        ...placements,
        [itemId]: categoryId,
      }));
      this.isMissed.set(false);
      this.sound.play('collect');this.haptic(24);

      return;
    }

    this.sound.play('gate_wrong');this.haptic(12);
    this.mistakeCount.update((count: number) => count + 1);
    this.isMissed.set(true);
    this.wrongItemId.set(itemId);

    this.wrongTimeout = setTimeout(() => this.wrongItemId.set(null), WRONG_FEEDBACK_MS);
  }

  protected finish(): void {
    if (!this.solved()) {
      return;
    }

    this.narration.stop();
    this.finishStep({
      kind: 'scored',
      answer: Object.keys(this.placements()),
      correctFirstTry: this.mistakeCount() === 0,
      retries: this.mistakeCount(),
    });
  }

  private assetUrlOf(fileName: string | undefined): string | null {
    if (fileName === undefined) {
      return null;
    }

    return this.content.assetUrl(this.context(), fileName);
  }

  private clearWrongFeedback(): void {
    clearTimeout(this.wrongTimeout);
    this.wrongItemId.set(null);
  }
}

function itemStateFor(
  itemId: string,
  selectedId: string | null,
  wrongId: string | null,
): ItemState {
  if (itemId === wrongId) {
    return 'wrong';
  }

  if (itemId === selectedId) {
    return 'selected';
  }

  return 'open';
}

/** Der Korb sagt Screenreadern seinen Inhalt — sonst bliebe er eine Fläche ohne Auskunft. */
function ariaLabelFor(label: string, placedItems: readonly PlacedItemView[]): string {
  if (placedItems.length === 0) {
    return `Korb ${label}, noch leer. Ausgewählten Gegenstand hier ablegen.`;
  }

  const contents = placedItems.map((item: PlacedItemView) => item.label).join(', ');

  return `Korb ${label}, enthält ${contents}. Ausgewählten Gegenstand hier ablegen.`;
}
