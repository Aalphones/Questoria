import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { InstalledTheme, WorldRelease } from '../../models/content.types';
import { ContentService } from '../../services/content.service';
import { IMAGE_ASSETS, ImageName, PROBE_WORLD_ID, VOICE_ASSETS } from './assets';
import { LineId } from './probe-lines';

/**
 * Holt Bilder und Aufnahmen über die geschützte Auslieferung. Alles, was nicht kommt, fehlt
 * einfach: dann zeichnet das Spiel seine Formen und zeigt nur die Sprechblase.
 */
@Injectable()
export class ProbeMedia {
  private readonly content = inject(ContentService);
  private readonly http = inject(HttpClient);
  private readonly loaded = signal<ReadonlyMap<ImageName, HTMLImageElement>>(new Map());
  private readonly recordings = new Map<LineId, Promise<ArrayBuffer | null>>();
  private release: WorldRelease | null = null;

  /** `false`, solange es keine Welt gibt: dann ist nichts zu laden. */
  get isConfigured(): boolean {
    return PROBE_WORLD_ID !== null;
  }

  image(name: ImageName): HTMLImageElement | null {
    return this.loaded().get(name) ?? null;
  }

  /** Sucht die Welt im Katalog. Ohne Zugriff steht sie dort nicht. */
  async open(): Promise<void> {
    if (PROBE_WORLD_ID === null) {
      return;
    }

    try {
      const hub = await firstValueFrom(this.content.getInstalledThemes());

      this.release =
        hub.installed_themes.find((theme: InstalledTheme) => theme.world_id === PROBE_WORLD_ID) ??
        null;
    } catch {
      this.release = null;
    }
  }

  /** @param progressed Bekommt den geladenen Anteil zwischen 0 und 1. */
  async load(names: readonly ImageName[], progressed?: (share: number) => void): Promise<void> {
    let done = 0;

    await Promise.all(
      names.map(async (name: ImageName) => {
        await this.loadImage(name);
        done++;
        progressed?.(done / names.length);
      }),
    );
  }

  /** Alle Bilder, die noch fehlen. */
  loadRest(): Promise<void> {
    return this.load(Object.keys(IMAGE_ASSETS) as ImageName[]);
  }

  recording(id: LineId): Promise<ArrayBuffer | null> {
    let recording = this.recordings.get(id);

    if (recording === undefined) {
      recording = this.loadRecording(id);
      this.recordings.set(id, recording);
    }

    return recording;
  }

  private async loadImage(name: ImageName): Promise<void> {
    const assetId = IMAGE_ASSETS[name];

    if (this.release === null || assetId === undefined || this.loaded().has(name)) {
      return;
    }

    const image = new Image();

    image.src = this.content.assetUrl(this.release, assetId);

    try {
      await image.decode();
    } catch {
      return;
    }

    this.loaded.update((images: ReadonlyMap<ImageName, HTMLImageElement>) =>
      new Map(images).set(name, image),
    );
  }

  private async loadRecording(id: LineId): Promise<ArrayBuffer | null> {
    const assetId = VOICE_ASSETS[id];

    if (this.release === null || assetId === undefined) {
      return null;
    }

    try {
      return await firstValueFrom(
        this.http.get(this.content.assetUrl(this.release, assetId), {
          responseType: 'arraybuffer',
        }),
      );
    } catch {
      this.recordings.delete(id);

      return null;
    }
  }
}
