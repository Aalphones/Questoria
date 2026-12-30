import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';

import type { WorldRelease } from '../../../models/content.types';
import type { Benefit, PlacedView } from '../../../services/base-view.rules';
import type { CityThing, DistrictView } from '../../../services/city-view.rules';
import { cityOwner } from '../../../services/city-catalog.rules';
import { Icon } from '../../../ui/icon/icon';
import { RoundButton } from '../../../ui/round-button/round-button';
import { Benefits } from '../benefits/benefits';

interface ListEntry {
  readonly id: string;
  readonly name: string;
  readonly state: string;
  readonly worldName:string;
  readonly benefits: readonly Benefit[];
  readonly release: WorldRelease;
}

function placedState({ instance, ready, isFull, isCutOff, missingResidents }: PlacedView): string {
  const states = [`Stufe ${instance.level}`];
  if (isCutOff) states.push('ohne Straße');
  if (missingResidents > 0) states.push('ohne Bewohner');
  if (isFull) states.push('Lager voll');
  else if (ready > 0) states.push('etwas liegt bereit');

  return states.join(', ');
}

/** Alle Bauwerke als Liste, für alle, die nicht auf der Zeichenfläche suchen wollen oder können. */
@Component({
  selector: 'qst-building-list',
  imports: [Benefits, Icon, RoundButton],
  templateUrl: './building-list.html',
  styleUrl: './building-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BuildingList {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly release = input.required<WorldRelease>();
  readonly placed = input.required<readonly (PlacedView & { readonly world: WorldRelease })[]>();
  readonly things = input.required<readonly CityThing[]>();
  readonly districtGroups = input.required<readonly {
    readonly id: string;
    readonly name: string;
    readonly districts: readonly DistrictView[];
  }[]>();

  readonly chosen = output<string>();
  readonly districtChosen = output<string>();

  protected readonly query=signal('');
  private readonly allEntries = computed<readonly ListEntry[]>(() => [
    ...this.placed().map(
      (view): ListEntry => ({
        id: view.instance.id,
        name: view.name,
        state: placedState(view),
        worldName:this.districtGroups().find(g=>g.id===view.world.world_id)?.name??'',
        benefits: view.benefits,
        release: view.world,
      }),
    ),
    ...this.things()
      .filter(({ isLandmark }: CityThing) => isLandmark)
      .map(
        ({ id, name, isGrey }: CityThing): ListEntry => ({
          id,
          name,
          state: isGrey ? 'im geschlossenen Viertel' : 'noch eine Ruine',
          worldName:this.districtGroups().find(g=>g.id===cityOwner(id))?.name??'',
          benefits: [],
          release: this.release(),
        }),
      ),
  ]);

  protected readonly entries=computed(()=>{
    const q=this.query().trim().toLocaleLowerCase('de');
    return q?this.allEntries().filter(e=>(e.name+' '+e.state+' '+e.worldName).toLocaleLowerCase('de').includes(q)):this.allEntries();
  });
  protected readonly filteredDistrictGroups=computed(()=>{
    const q=this.query().trim().toLocaleLowerCase('de');
    return this.districtGroups().map(group=>({...group,districts:group.districts.filter(d=>!q||(group.name+' '+d.name).toLocaleLowerCase('de').includes(q))})).filter(g=>g.districts.length>0);
  });
  open(): void {
    this.query.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected choose(id: string): void {
    this.close();
    this.chosen.emit(id);
  }

  protected center(id: string): void {
    this.close();
    this.districtChosen.emit(id);
  }
}
