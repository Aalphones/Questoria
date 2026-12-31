import { BoardNavigation } from '../../features/events/assembly/board-navigation';
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, DestroyRef, signal, viewChild } from '@angular/core';
import type { OnDestroy } from '@angular/core';

import { RoundButton } from '../round-button/round-button';

let dialogCount = 0;

/** Rückfrage vor allem, was etwas verwirft oder entfernt. */
@Component({
  selector: 'qst-confirm-dialog',
  imports: [RoundButton],
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog implements OnDestroy {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  constructor(){
    const destroy=inject(DestroyRef);
    afterNextRender(()=>{
      const dialog=this.dialog().nativeElement;
      const detach=new BoardNavigation(dialog,true,{blocked:()=>!dialog.open,cancel:()=>{if(!dialog.open)return false;dialog.close('');return true;}}).attach();
      destroy.onDestroy(detach);
    });
  }

  private settle: ((isConfirmed: boolean) => void) | null = null;

  protected readonly questionId = `confirm-question-${++dialogCount}`;
  protected readonly question = signal('');
  protected readonly confirmLabel = signal('');

  ask(question: string, confirmLabel: string): Promise<boolean> {
    this.answer('');
    this.question.set(question);
    this.confirmLabel.set(confirmLabel);
    const dialog = this.dialog().nativeElement;
    // Escape schließt, ohne den Wert zu ändern.
    dialog.returnValue = '';
    if (!dialog.open) dialog.showModal();

    return new Promise<boolean>((resolve: (isConfirmed: boolean) => void) => {
      this.settle = resolve;
    });
  }

  protected answer(value: string): void {
    this.settle?.(value === 'confirm');
    this.settle = null;
  }

  ngOnDestroy(): void {
    this.answer('');
  }
}
