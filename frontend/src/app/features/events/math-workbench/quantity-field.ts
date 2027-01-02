import { Directive, ElementRef, DestroyRef, inject, input, signal, computed } from '@angular/core';
import type { QuantityAreaArt } from './math-workbench.types';
import { quantityFieldLayout } from './quantity-field-layout';

@Directive({selector:'[qstQuantityField]',exportAs:'quantityField',host:{
  '[class.quantity-field--pending]':'!ready()',
  '[class.quantity-field--art]':'!!area()',
  '[style.--field-aspect]':'area()?.aspect',
  '[style.--inside-x]':'area()?.inside?.x',
  '[style.--inside-y]':'area()?.inside?.y',
  '[style.--inside-width]':'area()?.inside?.w',
  '[style.--inside-height]':'area()?.inside?.h',
  '[style.--fallback-cols]':'fallbackColumns()',
  '[style.--fallback-rows]':'fallbackRows()',
}})
export class QuantityField{
  readonly count=input.required<number>({alias:'qstQuantityField'});
  readonly preferred=input(5);
  readonly area=input<QuantityAreaArt>();
  private readonly size=signal<{w:number;h:number}|null>(null);
  readonly ready=computed(()=>this.size()!==null);
  readonly fallbackColumns=computed(()=>Math.max(1,Math.min(this.count(),this.preferred())));
  readonly fallbackRows=computed(()=>Math.max(1,Math.ceil(this.count()/this.fallbackColumns())));
  readonly layout=computed(()=>quantityFieldLayout(this.count(),this.size()?.w??320,this.size()?.h??180,this.preferred(),this.area()));
  constructor(){
    const el=inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy=inject(DestroyRef);
    const measure=():void=>{
      const w=el.clientWidth,h=el.clientHeight;
      // Do not publish a 1px placeholder as actual artwork geometry. CSS
      // registers the first paint until the real element is measurable.
      const old=this.size();
      if(w>0&&h>0&&(old?.w!==w||old.h!==h))this.size.set({w,h});
    };
    // Observe independently of narration, app stability and after-render hooks.
    const observer=new ResizeObserver(measure);
    observer.observe(el);
    queueMicrotask(()=>{if(el.isConnected)measure();});
    destroy.onDestroy(()=>observer.disconnect());
  }
}
