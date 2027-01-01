import {ChangeDetectionStrategy,Component,computed,inject,input,signal} from '@angular/core';
import type {WorldContext} from '../../models/content.types';
import {ContentService} from '../../services/content.service';
import {Icon} from './icon';

/** One optional authored gear face; the normal icon stays visible until the
 * actual raster has loaded. A missing asset never hides the menu action. */
@Component({
  selector:'qst-settings-glyph',imports:[Icon],changeDetection:ChangeDetectionStrategy.OnPush,
  host:{'[attr.data-authored]': 'ready() ? "" : null','aria-hidden':'true'},
  template:`
    @if(url();as source) {
      <img [src]="source" alt="" draggable="false" [class.ready]="ready()" (load)="loaded.set(source)" (error)="failed.set(source)">
    }
    @if(!ready()){<qst-icon name="settings"/>}
  `,
  styles:`
    :host {position:relative;display:grid;place-items:center;inline-size:100%;block-size:100%;pointer-events:none;}
    img {position:absolute;inset:0;inline-size:100%;block-size:100%;object-fit:contain;opacity:0;}
    img.ready {opacity:1;}
    qst-icon {inline-size:60%;block-size:60%;}
  `,
})
export class SettingsGlyph {
  readonly world=input<WorldContext|null>(null);
  private readonly content=inject(ContentService);
  protected readonly loaded=signal<string|null>(null);
  protected readonly failed=signal<string|null>(null);
  protected readonly url=computed(()=>{
    const world=this.world(),id=world?.look?.ui_art?.settings_icon;
    if(!world||!id||!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/.test(id))return null;
    const url=this.content.assetUrl(world,id);return url===this.failed()?null:url;
  });
  protected readonly ready=computed(()=>!!this.url()&&this.loaded()===this.url());
}
