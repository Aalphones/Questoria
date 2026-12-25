import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';

const VISIBLE_MILLISECONDS = 2600;

/**
 * Kurze Meldung unten in der Mitte, die von allein geht. Sie liegt als Popover über allem und
 * wird deshalb auch in einem offenen Dialog und in beschnittenen Flächen gesehen.
 */
@Component({
  selector: 'qst-toast',
  templateUrl: './toast.html',
  styleUrl: './toast.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'status' },
})
export class Toast {
  private readonly bubble = viewChild.required<ElementRef<HTMLElement>>('bubble');
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly message = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
    });
  }

  show(message: string, visibleMs = VISIBLE_MILLISECONDS): void {
    clearTimeout(this.timer);
    this.message.set(message);
    this.bubble().nativeElement.showPopover();
    this.timer = setTimeout(() => {
      this.bubble().nativeElement.hidePopover();
      this.message.set('');
    }, visibleMs);
  }
}
