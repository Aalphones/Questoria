import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { EventContext } from '../../../models/event-runtime.types';
import { Assembly } from '../assembly/assembly';
import { BoardConfig } from '../assembly/assembly.rules';
import { SemanticPath } from './semantic-path';
import { isSemanticPathConfig, SemanticPathConfig } from './semantic-path.rules';

/** Only arrangement chooses the mode; puzzle/assembly still instantiate their existing board. */
@Component({selector:'qst-arrangement',imports:[Assembly,SemanticPath],changeDetection:ChangeDetectionStrategy.OnPush,
  host:{class:'episode-stage-fill',style:'display:contents'},template:`@if(chain();as semantic){<qst-semantic-path [config]="semantic" [context]="context()"/>}
    @else if(board();as assembly){<qst-assembly [config]="assembly" [context]="context()"/>}`})
export class Arrangement {
  readonly config=input.required<BoardConfig|SemanticPathConfig>();
  readonly context=input.required<EventContext>();
  protected readonly chain=computed(()=>isSemanticPathConfig(this.config())?this.config() as SemanticPathConfig:null);
  protected readonly board=computed(()=>this.chain()?null:this.config() as BoardConfig);
}
