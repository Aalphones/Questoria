import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { AVAILABLE_AVATARS } from '../../models/auth.types';
import { ContentService } from '../../services/content.service';
import { RoundButton } from '../round-button/round-button';

const SIZE = 512;
const CENTER = 50;
const UNREADABLE = 'Dieses Bild kann ich nicht öffnen. Nimm ein JPG oder PNG.';

export type AvatarChoice = string | Blob;

@Component({
  selector: 'qst-avatar-picker',
  imports: [RoundButton],
  templateUrl: './avatar-picker.html',
  styleUrl: './avatar-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarPicker {
  private readonly content = inject(ContentService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  readonly allowUpload = input(true);
  readonly saving = input(false);
  readonly error = input('');
  readonly chosen = output<AvatarChoice>();

  protected readonly size = SIZE;
  protected readonly avatars = AVAILABLE_AVATARS;
  protected readonly selected = signal<string | null>(null);
  protected readonly fileError = signal('');
  protected readonly decoding = signal(false);
  protected readonly encoding = signal(false);
  protected readonly source = signal<ImageBitmap | null>(null);
  protected readonly zoom = signal(100);
  protected readonly horizontal = signal(CENTER);
  protected readonly vertical = signal(CENTER);
  private selection = 0;
  private drag: { pointerId: number; x: number; y: number } | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearImage());
  }

  open(current: string | null): void {
    this.selected.set(current && AVAILABLE_AVATARS.includes(current) ? current : null);
    this.fileError.set('');
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.clearImage();
  }

  protected clearImage(): void {
    this.selection++;
    this.source()?.close();
    this.source.set(null);
    this.decoding.set(false);
    this.fileError.set('');
    this.drag = null;
  }

  protected avatarUrl(file: string): string {
    return this.content.avatarUrl(file);
  }

  protected avatarLabel(file: string): string {
    const name = file.replace(/^avatar_/, '').replace(/\.png$/, '');
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  protected async readFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.clearImage();
    const selection = this.selection;
    this.decoding.set(true);
    try {
      const source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (selection !== this.selection) {
        source.close();
        return;
      }
      this.source.set(source);
      this.zoom.set(100);
      this.horizontal.set(CENTER);
      this.vertical.set(CENTER);
      this.draw();
    } catch {
      if (selection === this.selection) this.fileError.set(UNREADABLE);
    } finally {
      if (selection === this.selection) this.decoding.set(false);
    }
  }

  protected confirm(): void {
    if (this.saving() || this.decoding() || this.encoding()) return;

    if (this.source()) {
      this.encoding.set(true);
      this.canvas().nativeElement.toBlob((png) => {
        this.encoding.set(false);
        if (png) {
          this.chosen.emit(png);
        } else {
          this.fileError.set(UNREADABLE);
        }
      }, 'image/png');
    } else {
      const file = this.selected();
      if (file && AVAILABLE_AVATARS.includes(file)) this.chosen.emit(file);
    }
  }

  protected cancel(event: Event): void {
    if (this.saving() || this.encoding()) event.preventDefault();
  }

  protected startDrag(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || this.saving() || this.encoding()) return;
    this.canvas().nativeElement.setPointerCapture(event.pointerId);
    this.drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  }

  protected moveDrag(event: PointerEvent): void {
    const source = this.source();
    const drag = this.drag;
    if (!source || drag?.pointerId !== event.pointerId || this.saving() || this.encoding()) return;

    const width = this.canvas().nativeElement.getBoundingClientRect().width;
    const side = this.cropSide(source);
    const shift = side / width;
    this.horizontal.set(pan(this.horizontal(), (drag.x - event.clientX) * shift, source.width - side));
    this.vertical.set(pan(this.vertical(), (drag.y - event.clientY) * shift, source.height - side));
    this.drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    this.draw();
  }

  protected stopDrag(): void {
    this.drag = null;
  }

  protected draw(): void {
    const source = this.source();
    const context = this.canvas().nativeElement.getContext('2d');
    if (!source || !context) return;

    const side = this.cropSide(source);
    const left = ((source.width - side) * this.horizontal()) / 100;
    const top = ((source.height - side) * this.vertical()) / 100;
    context.clearRect(0, 0, SIZE, SIZE);
    context.drawImage(source, left, top, side, side, 0, 0, SIZE, SIZE);
  }

  private cropSide(source: ImageBitmap): number {
    return (Math.min(source.width, source.height) * 100) / this.zoom();
  }
}

function pan(position: number, change: number, available: number): number {
  return available <= 0 ? position : Math.min(100, Math.max(0, position + (100 * change) / available));
}
