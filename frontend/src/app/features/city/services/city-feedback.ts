import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

import type { Achievement } from '../../../models/content.types';
import type { BaseCommand, CityCommand } from '../../../models/economy.types';
import type { WorldEffect } from '../../../models/world-actions.types';
import { AchievementService } from '../../../services/achievement.service';
import { feedbackText, rejectionText } from '../../../services/base-view.rules';
import { CitySceneService } from '../../../services/city-scene.service';
import { leaveText } from '../../../services/city-view.rules';
import { contentsOf } from '../../../services/city.rules';
import { GameSound } from '../../../services/game-sound.service';
import { NarrationService } from '../../../services/narration.service';
import { ProgressService } from '../../../services/progress.service';
import { WorldActions } from '../../../services/world-actions';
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
        entry.type === 'collected' && next.type === 'collected' && entry.resourceId === next.resourceId,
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
  private readonly actions = inject(WorldActions);
  private readonly achievements = inject(AchievementService);
  private readonly progress = inject(ProgressService);
  private readonly narration = inject(NarrationService);
  private readonly sound = inject(GameSound);
  private readonly window = inject(DOCUMENT).defaultView;

  /** Die Karte meldet sich an, sobald sie steht. */
  canvas: () => CityCanvas | undefined = () => undefined;

  readonly message = signal<CityMessage | null>(
    this.window?.navigator.onLine === false ? { kind: 'error', text: OFFLINE_TEXT } : null,
  );
  /** Nur für Vorleseprogramme: was unter dem Feldzeiger liegt und was eingesammelt wurde. */
  readonly announcement = signal('');
  readonly isSaving = signal(false);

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

  /** Beim Einsammeln steigt schon die Zahl vom Dach auf, der Satz ist dann nur zu hören. */
  report(text: string, isOnlyCollected = false, kind: CityMessage['kind'] = 'done'): void {
    if (isOnlyCollected) this.announcement.set(text);
    else this.message.set({ kind, text });
    if (this.narration.mode() === 'listen') this.narration.speak(text);
  }

  /**
   * Mehrere Züge gelten alle oder keiner. Häuser, für deren Inhalt kein Platz mehr ist, bleiben
   * deshalb draußen, solange wenigstens eines etwas abgeben kann. Sonst erklärt die Absage den Grund.
   */
  async collect(ids: readonly string[]): Promise<void> {
    const settlement = this.scene.loaded()?.snapshot.settlement;
    const room = new Map(settlement?.free);
    const fitting = ids.filter((id: string) => {
      let isFitting = false;
      for (const { resource_id, amount } of settlement ? contentsOf(settlement.world, id) : []) {
        const free = room.get(resource_id) ?? 0;
        if (free > 0) isFitting = true;
        room.set(resource_id, Math.max(0, free - amount));
      }

      return isFitting;
    });
    const chosen = fitting.length > 0 ? fitting : ids.slice(0, 1);
    await this.run(...chosen.map((id: string): BaseCommand => ({ type: 'collect', id })));
  }

  /**
   * Vom Antippen bis zur bestätigten Ablage. Mehrere Züge gelten alle oder keiner. Rückgabe: die
   * Wirkungen, `null` nach einer Absage.
   */
  async run(...commands: readonly (BaseCommand | CityCommand)[]): Promise<readonly WorldEffect[] | null> {
    const before = this.scene.loaded();
    if (before === null) return null;
    const { world, rules, snapshot } = before;
    const worldId = world.world_id;
    this.isSaving.set(true);
    const result = await this.actions.dispatch(worldId, ...commands);
    this.isSaving.set(false);
    this.scene.refresh();
    if (!result.ok) {
      const isLeaving = commands.some(({ type }) => ['remove_building', 'store_building', 'rearrange'].includes(type));
      this.fail(isLeaving ? leaveText(result.error) : rejectionText(result.error));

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
    this.show(effects);
    const isMoment = earned.length > 0 || effects.some(({ type }: WorldEffect) => type === 'landmark_restored');
    if (text !== '') {
      const isOnlyCollected = earned.length === 0 && effects.every(({ type }: WorldEffect) => type === 'collected');
      this.report(text, isOnlyCollected, isMoment ? 'moment' : 'done');
    }

    return effects;
  }

  private show(effects: readonly WorldEffect[]): void {
    for (const entry of effects) {
      switch (entry.type) {
        case 'building_constructed':
        case 'building_upgraded':
        case 'landmark_restored':
          this.canvas()?.startSite(entry.instanceId);
          this.sound.play(entry.type === 'building_constructed' ? 'build' : 'upgrade');
          break;
        case 'collected':
          this.canvas()?.showGain(entry.instanceId, `+${entry.amount}`);
          this.sound.play('collect');
          break;
        case 'parcel_bought':
        case 'building_placed':
        case 'roads_laid':
          this.sound.play('build');
          break;
      }
    }
  }
}
