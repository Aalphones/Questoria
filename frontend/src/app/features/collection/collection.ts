import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, from, map, mergeMap, of, reduce, startWith, switchMap } from 'rxjs';

import type { WorldContext } from '../../models/content.types';
import type { AwardSource } from '../../models/world-actions.types';
import { conditionHint } from '../../services/achievement.rules';
import { AchievementService } from '../../services/achievement.service';
import { ContentService } from '../../services/content.service';
import { ProgressService } from '../../services/progress.service';
import { allTrophyRewardIds } from '../../services/trophy.rules';
import { entryLabel, entryStep } from '../../services/world-type.rules';
import { ContentError } from '../../ui/content-error/content-error';
import { Icon } from '../../ui/icon/icon';
import { ImageSlot } from '../../ui/image-slot/image-slot';
import { RoundButton } from '../../ui/round-button/round-button';

interface Collectible {
  readonly key: string;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly category: string;
  readonly earned: boolean;
  readonly hint: string;
}

interface AwardIds {
  readonly cards: readonly string[];
  readonly rewards: readonly string[];
}

interface Place {
  readonly id: string;
  readonly name: string;
}

function listedAwards(source: AwardSource): AwardIds {
  if (typeof source === 'string') return { cards: [source], rewards: [] };
  if ('choice' in source) return { cards: source.choice.card_ids ?? [], rewards: source.choice.reward_ids ?? [] };
  if ('$bind' in source) return { cards: [], rewards: [] };
  return source.kind === 'card' ? { cards: [source.id], rewards: [] } : { cards: [], rewards: [source.id] };
}

interface Drag {
  readonly pointer: number;
  readonly start: number;
  readonly scroll: number;
}

@Component({
  selector: 'qst-collection',
  imports: [ContentError, Icon, ImageSlot, RoundButton],
  templateUrl: './collection.html',
  styleUrl: './collection.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-game-surface': '' },
})
export class Collection {
  private readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly achievements = inject(AchievementService);
  private readonly window = inject(DOCUMENT).defaultView;

  readonly world = input<WorldContext | null>(null);
  protected readonly backLabel = computed(() => entryLabel(this.world()?.world_type));
  protected readonly backStep = computed(() => entryStep(this.world()?.world_type));
  protected readonly selected = signal<Collectible | null>(null);
  protected readonly isDragging = signal(false);
  private drag: Drag | null = null;
  private suppressClick = false;

  private readonly places = computed<readonly Place[]>(() =>
    (this.world()?.maps ?? []).flatMap((area) =>
      area.nodes.flatMap(({ episode_ref, name }) => episode_ref ? [{ id: episode_ref, name }] : []),
    ),
  );

  private readonly legacySources = toSignal(toObservable(this.world).pipe(
    switchMap((world) => {
      if (!world?.cards?.cards?.length || world.economy) return of(new Map<string, string>());
      return from(this.places()).pipe(
        mergeMap((place) => this.content.getEpisode(world, place.id).pipe(
          map((episode) => episode.events.flatMap(({ type, config }) => {
            if (type !== 'reward' || !config || typeof config !== 'object' ||
              !('card_id' in config) || typeof config.card_id !== 'string') return [];
            return [{ cardId: config.card_id, place: place.name }];
          })),
          catchError(() => of([])),
        ), 4),
        reduce((sources, batch) => {
          for (const { cardId, place } of batch) if (!sources.has(cardId)) sources.set(cardId, place);
          return sources;
        }, new Map<string, string>()),
        startWith(null),
      );
    }),
  ), { initialValue: null });

  protected readonly entries = computed<readonly Collectible[]>(() => {
    const world = this.world();
    if (!world) return [];
    const progress = this.progress.worldProgressOf(world.world_id);
    const rules = this.content.rulesFor(world.world_id, world.release_id);
    const places = this.places();
    const cardPlaces = new Map(this.legacySources() ?? []);
    const medalPlaces = new Map<string, string>();
    for (const { id, name } of places) {
      const mission = rules?.missions?.[id];
      const awards = Object.values(mission?.awards ?? {}).map(listedAwards);
      const rewardIds = [
        ...(mission?.first_clear_reward_ids ?? []), ...(mission?.repeat_reward_ids ?? []),
        ...allTrophyRewardIds(mission),
        ...(rules?.progression?.transitions.find(({ episodeId }) => episodeId === id)?.rewardIds ?? []),
        ...awards.flatMap(({ rewards }) => rewards),
      ];
      for (const cardId of awards.flatMap(({ cards }) => cards)) cardPlaces.set(cardId, name);
      for (const rewardId of rewardIds) {
        const reward = rules?.rewards?.[rewardId];
        for (const cardId of reward?.cards ?? []) cardPlaces.set(cardId, name);
        for (const medalId of reward?.medals ?? []) medalPlaces.set(medalId, name);
      }
    }
    // Nennt eine Mission das Stück als ihr Sammelziel, gilt dieser Ort vor allen anderen.
    for (const { id, name } of places) {
      const { card_id, medal_id } = rules?.missions?.[id]?.collectible ?? {};
      if (card_id !== undefined) cardPlaces.set(card_id, name);
      if (medal_id !== undefined) medalPlaces.set(medal_id, name);
    }

    const collect = (category: string, id: string, name: string, earned: boolean,
      image: string | undefined, hint: string): Collectible => ({
        key: category + '/' + id, category, name, earned, hint,
        imageUrl: earned && image ? this.content.assetUrl(world, image) : null,
      });
    const where = (place: string | undefined): string => place
      ? `Zu holen bei „${place}“.`
      : this.legacySources() === null && !world.economy ? 'Fundort wird geladen …' : 'Fundort unbekannt.';

    return [
      ...(world.cards?.cards ?? []).map(({ id, name, asset }) =>
        collect('Sammelkarte', id, name ?? id, progress.cards.includes(id), asset, where(cardPlaces.get(id)))),
      ...Object.values(world.economy?.medal ?? {}).map(({ id, name, icon_asset_id }) =>
        collect('Medaille', id, name, progress.medals.includes(id), icon_asset_id, where(medalPlaces.get(id)))),
      ...(world.achievements ?? []).map(({ key, title, icon, condition }) =>
        collect('Erfolg', key, title, this.achievements.isUnlocked(world.world_id, key), icon, conditionHint(condition, world))),
    ];
  });

  protected open(item: Collectible, dialog: HTMLDialogElement, event: MouseEvent): void {
    if (this.suppressClick && event.detail > 0) return;
    this.selected.set(item);
    dialog.showModal();
  }

  protected startDrag(event: PointerEvent, rail: HTMLElement): void {
    this.suppressClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const vertical = this.isVertical();
    this.drag = {
      pointer: event.pointerId,
      start: vertical ? event.clientY : event.clientX,
      scroll: vertical ? rail.scrollTop : rail.scrollLeft,
    };
  }

  protected moveDrag(event: PointerEvent, rail: HTMLElement): void {
    const drag = this.drag;
    if (drag?.pointer !== event.pointerId || event.buttons !== 1) return;
    const vertical = this.isVertical();
    const delta = (vertical ? event.clientY : event.clientX) - drag.start;
    if (!this.isDragging()) {
      if (Math.abs(delta) < 6) return;
      this.suppressClick = true;
      this.isDragging.set(true);
      rail.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    if (vertical) rail.scrollTop = drag.scroll - delta;
    else rail.scrollLeft = drag.scroll - delta;
  }

  protected endDrag(rail: HTMLElement): void {
    this.drag = null;
    if (!this.isDragging()) return;
    this.isDragging.set(false);
    const vertical = this.isVertical();
    const viewport = rail.getBoundingClientRect();
    const center = vertical ? (viewport.top + viewport.bottom) / 2 : (viewport.left + viewport.right) / 2;
    const cards = rail.querySelectorAll<HTMLButtonElement>('button');
    let nearest: HTMLButtonElement | undefined;
    let distance = Infinity;
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      const candidate = Math.abs(center - (vertical ? (rect.top + rect.bottom) / 2 : (rect.left + rect.right) / 2));
      if (candidate < distance) {
        nearest = card;
        distance = candidate;
      }
    }
    nearest?.scrollIntoView({ block: vertical ? 'center' : 'nearest', inline: vertical ? 'nearest' : 'center' });
  }

  protected browse(event: KeyboardEvent, rail: HTMLElement): void {
    const vertical = this.isVertical();
    const previous = vertical ? 'ArrowUp' : 'ArrowLeft';
    const next = vertical ? 'ArrowDown' : 'ArrowRight';
    if (event.key !== previous && event.key !== next && event.key !== 'Home' && event.key !== 'End') return;
    const cards = Array.from(rail.querySelectorAll<HTMLButtonElement>('button'));
    const index = cards.findIndex((card) => card === event.target);
    if (index < 0) return;
    event.preventDefault();
    if (event.key === 'Home') cards[0]?.focus();
    else if (event.key === 'End') cards.at(-1)?.focus();
    else cards[index + (event.key === next ? 1 : -1)]?.focus();
  }

  private isVertical(): boolean {
    return this.window?.matchMedia('(orientation: portrait)').matches ?? false;
  }
}
