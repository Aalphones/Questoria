import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../../services/api-error';
import { WorldGuideService, WorldGuideSummary } from '../../services/world-guide.service';
import { PageFrame } from '../../ui/page-frame/page-frame';

@Component({
  selector:'qst-world-guides', imports:[PageFrame,RouterLink],
  templateUrl:'./world-guides.html',styleUrl:'./world-guides.scss',changeDetection:ChangeDetectionStrategy.OnPush,
})
export class WorldGuides implements OnInit {
  private readonly service=inject(WorldGuideService);
  private readonly destroy=inject(DestroyRef);
  protected readonly worlds=signal<readonly WorldGuideSummary[]>([]);
  protected readonly next=signal<string|null>(null);
  protected readonly busy=signal(false);
  protected readonly error=signal('');
  ngOnInit():void{void this.load();}
  protected async load(append=false):Promise<void>{
    if(this.busy())return;
    if(append&&!this.next())return;
    this.busy.set(true);this.error.set('');
    try{
      const page=await firstValueFrom(this.service.list(append?this.next()??undefined:undefined).pipe(takeUntilDestroyed(this.destroy)));
      this.worlds.set(append?[...this.worlds(),...page.items]:page.items);this.next.set(page.next_cursor);
    }catch(error){this.error.set(apiError(error,'Die Weltenverwaltung konnte nicht geladen werden.'));}
    finally{this.busy.set(false);}
  }
}
