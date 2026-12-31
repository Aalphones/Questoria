import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

import type { Achievement } from '../../../models/content.types';
import type { BaseCommand, CityCommand } from '../../../models/economy.types';
import type { WorldEffect } from '../../../models/world-actions.types';
import { AchievementService } from '../../../services/achievement.service';
import { feedbackText, rejectionText } from '../../../services/base-view.rules';
import { cityId, cityOwner, localCityId } from '../../../services/city-catalog.rules';
import { CitySceneService } from '../../../services/city-scene.service';
import { leaveText } from '../../../services/city-view.rules';
import { claimableCityIds, idleCityProduction } from '../../../services/city-collection.rules';
import { GameSound } from '../../../services/game-sound.service';
import { pulseHaptic } from '../../../services/haptics';
import { InputModeService } from '../../../services/input-mode.service';
import { ProgressService } from '../../../services/progress.service';
import type { CityCanvas } from '../canvas/city-canvas';
import type { CityMessage } from '../city.types';

const DONE_MESSAGE_MS = 4000;
/** Ein großer Augenblick bleibt länger stehen. */
const MOMENT_MESSAGE_MS = 8000;
const OFFLINE_TEXT =
  'Du bist offline. Alles, was du jetzt tust, bleibt auf diesem Gerät und wird später gesichert.';

/** Mehrere Blasen auf einmal ergeben eine Zahl je Material. */
function mergeCollected(effects: readonly WorldEffect[]): WorldEffect[] {
  const merged: WorldEffect[] = [];
  for (const next of effects) {
    const index = merged.findIndex(
      (entry: WorldEffect) =>
        entry.type === 'collected' &&
        next.type === 'collected' &&
        entry.resourceId === next.resourceId,
    );
    const known = merged[index];
    if (known?.type === 'collected' && next.type === 'collected') {
      merged[index] = { ...known, amount: known.amount + next.amount };
    } else merged.push(next);
  }

  return merged;
}

/** Führt Züge aus und sagt, was daraus wurde: Zeile, Ton und Bewegung auf der Karte. */
@Injectable()
export class CityFeedback {
  private readonly scene = inject(CitySceneService);
  private readonly achievements = inject(AchievementService);
  private readonly progress = inject(ProgressService);
  private readonly sound = inject(GameSound);
  private readonly inputMode = inject(InputModeService);
  private readonly window = inject(DOCUMENT).defaultView;

  /** Die Karte meldet sich an, sobald sie steht. */
  canvas: () => CityCanvas | undefined = () => undefined;

  readonly message = signal<CityMessage | null>(
    this.window?.navigator.onLine === false ? { kind: 'error', text: OFFLINE_TEXT } : null,
  );
  /** Nur für Vorleseprogramme: was unter dem Feldzeiger liegt und was eingesammelt wurde. */
  readonly announcement = signal('');
  private readonly saving = signal(false);
  private readonly harvesting = signal(false);
  readonly isSaving = computed(() => this.saving() || this.harvesting() || this.scene.loading());
  readonly collectableCount = computed(() =>
    this.scene.worlds().reduce((n, w) => n + claimableCityIds(w.snapshot).length, 0),
  );

  /** Was gelungen ist, verschwindet von selbst. Eine Absage bleibt bis zum nächsten Handgriff. */
  private readonly messageExpiry = effect((onCleanup: (cleanup: () => void) => void) => {
    const kind = this.message()?.kind;
    if (kind !== 'done' && kind !== 'moment') return;
    const visibleMs = kind === 'moment' ? MOMENT_MESSAGE_MS : DONE_MESSAGE_MS;
    const timer = this.window?.setTimeout(() => this.message.set(null), visibleMs);
    onCleanup(() => this.window?.clearTimeout(timer));
  });

  clear(): void {
    this.message.set(null);
  }

  fail(text: string): void {
    this.message.set({ kind: 'error', text });
  }

  showOffline(): void {
    this.fail(OFFLINE_TEXT);
  }

  /** Beim Einsammeln steigt die Zahl vom Dach auf; die Rückmeldung bleibt für Screenreader verfügbar. */
  report(text: string, isOnlyCollected = false, kind: CityMessage['kind'] = 'done'): void {
    if (isOnlyCollected) this.announcement.set(text);
    else this.message.set({ kind, text });
  }

  /**
   * Mehrere Züge gelten alle oder keiner. Häuser, für deren Inhalt kein Platz mehr ist, bleiben
   * deshalb draußen, solange wenigstens eines etwas abgeben kann. Sonst erklärt die Absage den Grund.
   */
  async collect(ids: readonly string[], all = false): Promise<void> {
    if (this.isSaving()) return;
    this.harvesting.set(true);
    let collected = 0,
      failed = false;
    try {
      const unique = [...new Set(ids)];
      for (const owner of new Set(unique.map(cityOwner))) {
        const local = unique.filter((id) => cityOwner(id) === owner).map(localCityId);
        for (let i = 0; i < local.length; i += 32) {
          const result = await this.collectFrom(owner, local.slice(i, i + 32), all);
          if (result === null) {
            failed = true;
            continue;
          }
          collected += new Set(
            result.flatMap((e) => (e.type === 'collected' ? [e.instanceId] : [])),
          ).size;
        }
      }
      // A sweep/collect-all is one intentional gesture, not a series of buzzes for every world.
      if (collected > 0) {
        this.sound.play('collect');
        this.pulse(20);
      }
      if (all && !failed) {
        const message =
          collected > 0
            ? `Aus ${collected} Gebäuden eingesammelt.`
            : 'Gerade ist nichts abzuholen.';
        this.report(message);
        this.announcement.set(message);
      }
    } finally {
      this.harvesting.set(false);
    }
  }

  private readonly attemptedDefaults = new Set<string>();
  async startIdleProduction(): Promise<void> {
    if (this.isSaving()) return;
    for (const { world, snapshot } of this.scene.worlds()) {
      const idle = idleCityProduction(snapshot)
        .filter(
          ({ id, recipeId }) =>
            !this.attemptedDefaults.has(
              world.release_id + '/' + world.world_id + '/' + id + '/' + recipeId,
            ),
        )
        .slice(0, 32);
      if (!idle.length) continue;
      for (const { id, recipeId } of idle)
        this.attemptedDefaults.add(
          world.release_id + '/' + world.world_id + '/' + id + '/' + recipeId,
        );
      await this.execute(
        world.world_id,
        idle.map(({ id, recipeId }): CityCommand => ({ type: 'start_order', id, recipeId })),
        false,
        true,
      );
      return;
    }
  }

  async collectAll(): Promise<void> {
    if (this.isSaving()) return;
    this.scene.refresh();
    await this.collect(
      this.scene
        .worlds()
        .flatMap(({ world, snapshot }) =>
          claimableCityIds(snapshot).map((id) => cityId(world.world_id, id)),
        ),
      true,
    );
  }

  private async collectFrom(
    worldId: string,
    ids: readonly string[],
    all: boolean,
  ): Promise<readonly WorldEffect[] | null> {
    const snapshot = this.scene.worldOf(worldId)?.snapshot;
    if (!snapshot) return null;
    const fitting = claimableCityIds(snapshot, ids);
    const chosen = fitting.length > 0 ? fitting : all ? [] : ids.slice(0, 1);
    if (chosen.length === 0) return [];
    return this.execute(
      worldId,
      chosen.map((id): BaseCommand => ({ type: 'collect', id })),
      true,
    );
  }

  /**
   * Vom Antippen bis zur bestätigten Ablage. Mehrere Züge gelten alle oder keiner. Rückgabe: die
   * Wirkungen, `null` nach einer Absage.
   */
  async runFor(
    worldId: string,
    ...commands: readonly (BaseCommand | CityCommand)[]
  ): Promise<readonly WorldEffect[] | null> {
    return this.execute(worldId, commands, false);
  }

  private async execute(
    worldId: string,
    commands: readonly (BaseCommand | CityCommand)[],
    duringHarvest: boolean,
    silent = false,
  ): Promise<readonly WorldEffect[] | null> {
    const before = this.scene.worldOf(worldId);
    if (
      before === null ||
      this.saving() ||
      this.scene.loading() ||
      (!duringHarvest && this.harvesting()) ||
      commands.length === 0
    )
      return null;
    const { world, rules, snapshot } = before;
    this.saving.set(true);
    const result = await this.scene.dispatch(worldId, ...commands).finally(() => {
      this.saving.set(false);
      this.scene.refresh();
    });
    if (result === null) return null;
    if (!result.ok) {
      const isLeaving = commands.some(({ type }) =>
        ['remove_building', 'store_building', 'rearrange'].includes(type),
      );
      if (!silent) this.fail(isLeaving ? leaveText(result.error) : rejectionText(result.error));

      return null;
    }
    const { effects, save } = result;
    const earned = this.achievements.unlockEarned(
      world,
      worldId,
      this.progress.store()[worldId] ?? {},
      save.state.worldProgress,
    );
    const text = [
      ...mergeCollected(effects).map((entry: WorldEffect) =>
        feedbackText(entry, world, rules, snapshot.world, save.state.worldProgress),
      ),
      ...earned.map(({ title }: Achievement) => `Neuer Erfolg: „${title}“.`),
    ]
      .filter((line: string | null) => line !== null)
      .join(' ');
    this.show(worldId, effects);
    if (!duringHarvest && !silent && effects.length > 0) this.pulse(16);
    const isMoment =
      earned.length > 0 || effects.some(({ type }: WorldEffect) => type === 'landmark_restored');
    if (text !== '' && (!silent || isMoment)) {
      const isOnlyCollected =
        earned.length === 0 && effects.every(({ type }: WorldEffect) => type === 'collected');
      this.report(text, isOnlyCollected, isMoment ? 'moment' : 'done');
    }

    return effects;
  }

  private pulse(ms: number): void {
    pulseHaptic(ms, this.inputMode.mode() === 'gamepad' ? this.inputMode.gamepad() : undefined);
  }

  private show(worldId: string, effects: readonly WorldEffect[]): void {
    for (const entry of effects) {
      switch (entry.type) {
        case 'building_constructed':
        case 'building_upgraded':
        case 'landmark_restored':
          this.canvas()?.startSite(cityId(worldId, entry.instanceId));
          this.sound.play(entry.type === 'building_constructed' ? 'build' : 'upgrade');
          break;
        case 'collected':
          this.canvas()?.showGain(cityId(worldId, entry.instanceId), `+${entry.amount}`);
          break;
        case 'parcel_bought':
        case 'building_placed':
        case 'roads_laid':
          this.sound.play('build');
          break;
        case 'building_moved':
        case 'building_stored':
        case 'building_removed':
        case 'buildings_stored':
        case 'city_rearranged':
        case 'roads_removed':
          this.sound.play('tap');
          break;
      }
    }
  }
}
