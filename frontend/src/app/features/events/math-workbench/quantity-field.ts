import { Directive, ElementRef, DestroyRef, inject, input, signal, computed, afterNextRender } from '@angular/core';
import type { QuantityAreaArt } from './math-workbench.types';
import { quantityFieldLayout } from './quantity-field-layout';
@Directive({selector:'[qstQuantityField]',exportAs:'quantityField'})
export class QuantityField{
  readonly count=input.required<number>({alias:'qstQuantityField'});
  readonly preferred=input(5);
  readonly area=input<QuantityAreaArt>();
  private readonly size=signal({w:1,h:1});
  readonly layout=computed(()=>quantityFieldLayout(this.count(),this.size().w,this.size().h,this.preferred(),this.area()));
  constructor(){
    const el=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy=inject(DestroyRef);
    afterNextRender(()=>{const measure=()=>this.size.set({w:el.clientWidth,h:el.clientHeight});measure();const observer=new ResizeObserver(measure);observer.observe(el);destroy.onDestroy(()=>observer.disconnect());});
  }
}
