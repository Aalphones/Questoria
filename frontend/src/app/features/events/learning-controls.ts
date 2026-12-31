import { DestroyRef, ElementRef, inject } from '@angular/core';
import { StagePause } from '../episode/stage-pause';
import { BoardNavigation } from './assembly/board-navigation';

/** Keep all learning interactions on their existing native controls. Controller
 * focus and keyboard use exactly the same activation as direct touch or mouse. */
export function learningControls(cancel?: () => boolean): void {
  const host=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const pause=inject(StagePause);
  const destroy=inject(DestroyRef);
  const navigation=new BoardNavigation(host,false,()=>pause.isOpen());
  destroy.onDestroy(navigation.attach());
  const escape=(event:KeyboardEvent):void=>{
    if(event.key!=='Escape'||event.defaultPrevented||pause.isOpen()||event.isComposing)return;
    const target=event.target;
    if(target instanceof HTMLElement&&target.matches('input:not([type=range]), textarea, [contenteditable=true]'))return;
    const details=host.querySelector<HTMLDetailsElement>('details[open]');
    if(details){details.open=false;details.querySelector('summary')?.focus();event.preventDefault();return;}
    if(cancel?.())event.preventDefault();
  };
  host.addEventListener('keydown',escape);
  destroy.onDestroy(()=>host.removeEventListener('keydown',escape));
}
