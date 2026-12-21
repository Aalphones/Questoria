import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import type { MissionData } from '../../../models/dynamic-data.types';
import type { EventContext } from '../../../models/event-runtime.types';
import { EpisodeRun } from '../../episode/episode-run';

@Component({
  selector: 'qst-data-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-step.html',
  styleUrl: './data-step.scss',
})
export class DataStep implements OnInit {
  readonly config = input.required<MissionData>();
  readonly context = input.required<EventContext>();
  private readonly finish = inject(EpisodeRun).bindFinish();

  ngOnInit(): void {
    this.finish({ kind: 'story', data: this.config() });
  }
}
