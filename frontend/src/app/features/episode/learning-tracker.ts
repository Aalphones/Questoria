import { Service, effect, inject, signal, untracked } from '@angular/core';

import type { Episode, EventType, WorldRelease } from '../../models/content.types';
import type { DataPool, MissionData } from '../../models/dynamic-data.types';
import type { HelpDegree, LearningReport, LearningResult, LearningRunKey } from '../../models/learning.types';
import { LearningLogService } from '../../services/learning-log.service';
import { personalOrigins, type TaskSetBindings } from '../../services/personal-task-sets';
import { targetStage } from '../../services/learning-adapt';
import { originsOf } from '../../services/learning-origin';
import { recordsOf, type LearningRecord } from '../../services/learning-record';
import { isAttemptHelp, readLearningAttempts, type LearningAttempt } from '../../services/learning-attempt';
import { EpisodeRun, type StepOutcome } from './episode-run';

/** Die Aufgabe, wie sie auf der Bühne stand. */
export interface LearningTask {
  readonly type: EventType;
  /** Fertig aufgelöst, so sah sie die Komponente. */
  readonly config: unknown;
  /** Dieselbe Konfiguration mit ihren `$bind`-Feldern. */
  readonly raw: unknown;
  readonly data: MissionData | undefined;
  readonly episode: Episode;
  readonly pools: readonly DataPool[];
  readonly taskSets?: TaskSetBindings;
}

function sourceOf(task: LearningTask, item: number) {
  const entries = originsOf({ config: configOfItem(task.raw, item) }, task.episode, task.data, task.pools);
  const sources = entries.map(origin => task.pools.find(pool => pool.id === origin.pool_id)
    ?.entries.find(entry => entry.id === origin.entry_id));
  const entry = sources.find(source => source?.learning_objective) ?? sources.find(source => source?.stage);
  return { entries, entry };
}

/** Ordnet jedem Ergebnis des Laufs seine Aufgabe zu und gibt beides an das Lernprotokoll. */
@Service()
export class LearningTracker {
  private readonly run = inject(EpisodeRun);
  private readonly log = inject(LearningLogService);

  /** Je Schritt, weil beim Melden schon der nächste an der Reihe ist. */
  private readonly tasks = new Map<string, LearningTask>();
  private readonly shownHelp = new Map<string,Map<number,HelpDegree>>();
  private readonly keys=new Map<string,LearningRunKey>();
  private readonly sent=new Set<string>();
  readonly answerHelp=signal<HelpDegree>('none');
  private helpSlot='';

  constructor(){
    // Cursor changes only after the actual run-save/journal operation succeeded.
    // Re-emitting a saved response after reload is safe: server PK(run,step,round,item).
    effect(()=>{
      const slot=this.run.slot(),cursor=this.run.cursor(),step=this.run.eventIndex(),round=this.run.round();
      const attempts=readLearningAttempts(cursor?.interaction?.['learningAttempts']);
      if(attempts?.length)untracked(()=>this.reportAttempts(slot,step,round,attempts));
    });
  }
  markAnswerHelp(help:HelpDegree='shown'):void{
    if(this.answerHelp()==='shown'||this.answerHelp()==='read_aloud')return;
    if(help!=='none')this.answerHelp.set(help);
  }

  hint(task: LearningTask, item: number) {
    const stages = this.run.adaptation()?.stages;
    if (!stages) return;
    const { entry } = sourceOf(task, item);
    if (!entry?.learning_objective || !entry.help_text) return;
    const interaction = this.run.cursor()?.interaction;
    const missed = interaction && (interaction['firstTryCorrect'] === false ||
      (Array.isArray(interaction['pickedIndexes']) && interaction['pickedIndexes'].length > 0) ||
      ['retries', 'mistakes', 'mistakeCount', 'missCount', 'multiAttempts', 'assemblyAttempts']
        .some(key => Number(interaction[key]) > 0));
    const slot=this.run.slot();
    const help:HelpDegree=entry.help_kind==='orientation'?'orientation':'shown';
    return { text: entry.help_text, audio: entry.help_audio_path, degree:help, visible: targetStage(entry, stages) === 1 || !!missed,
      onShown:()=>{
        const items=this.shownHelp.get(slot)??new Map<number,HelpDegree>();
        items.set(item,help);this.shownHelp.set(slot,items);
        if(slot===this.run.slot())this.markAnswerHelp(help);
      } };
  }

  remember(task: LearningTask,world:WorldRelease,episodeId:string): void {
    const slot=untracked(this.run.slot);
    this.tasks.set(slot,task);
    this.keys.set(slot,{run_id:this.run.runId,world_id:world.world_id,release_id:world.release_id,episode_id:episodeId});
    if(this.helpSlot!==slot){
      this.helpSlot=slot;
      const help=this.run.cursor()?.interaction?.['learningHelp'];
      this.answerHelp.set(isAttemptHelp(help)?help:'none');
    }
    const attempts=readLearningAttempts(this.run.cursor()?.interaction?.['learningAttempts']);
    if(attempts?.length)this.reportAttempts(slot,this.run.eventIndex(),this.run.round(),attempts);
  }

  private reportAttempts(slot:string,step:number,round:number,attempts:readonly LearningAttempt[]):void{
    const task=this.tasks.get(slot),key=this.keys.get(slot);
    if(!task||!key?.run_id||!['number_line','quantity_board','cell_grid','measuring_tool'].includes(task.type))return;
    const {entries,entry}=sourceOf(task,0);
    const question=(task.config as {question?:string})?.question??null;
    const rows:LearningResult[]=[];
    for(const a of attempts){
      const identity=slot+'/'+a.item;
      if(this.sent.has(identity))continue;
      this.sent.add(identity);
      rows.push({evidence:a.item===0?'answer':'activity',help:a.mode==='assisted'?'read_aloud':a.help,
        stage:entry?.stage??2,...(this.run.gameProfile()?{game_stage:this.run.gameProfile()!.stage}:{}),
        step,round,item:a.item,event_type:task.type,...personalOrigins(entries,task.taskSets),
        question,given:a.given,expected:a.expected,correct:a.correct,retries:a.item,
        duration_ms:a.durationMs,mode:a.mode,audio_failed:a.audioFailed,occurred_at:a.occurredAt});
    }
    if(rows.length)this.report(key,'open',rows);
  }

  report(
    key: LearningRunKey,
    status: LearningReport['status'],
    results: LearningReport['results'] = [],
  ): void {
    this.log.add({ ...key, status, results });
  }

  reportOutcome(world: WorldRelease, episodeId: string, finished: StepOutcome): void {
    const task = this.tasks.get(finished.slot);

    if (task === undefined) return;

    // If completion raced a final cursor write, the same stable item IDs fill only the missing rows.
    if(finished.outcome.learningAttempts?.length)this.reportAttempts(finished.slot,finished.step,finished.round,finished.outcome.learningAttempts);
    const results = recordsOf(task.type, task.config, finished.outcome).map(
      (record: LearningRecord): LearningResult => {
        const { entries, entry } = sourceOf(task, record.item);
        const help=finished.mode==='assisted'?'read_aloud':this.shownHelp.get(finished.slot)?.get(record.item)??'none';
        return {
          ...record,
          help,
          stage: entry?.stage ?? 2,
          ...(this.run.gameProfile()?{game_stage:this.run.gameProfile()!.stage}:{}),
          step: finished.step,
          round: finished.round,
          event_type: task.type,
          ...personalOrigins(entries, task.taskSets),
          duration_ms: finished.durationMs,
          mode: finished.mode,
          audio_failed: finished.audioFailed,
          occurred_at: finished.occurredAt,
        };
      },
    );

    this.tasks.delete(finished.slot);
    this.keys.delete(finished.slot);
    for(const id of this.sent)if(id.startsWith(finished.slot+'/'))this.sent.delete(id);
    this.shownHelp.delete(finished.slot);
    if (results.length === 0) return;

    const key: LearningRunKey = {
      run_id: finished.runId,
      world_id: world.world_id,
      release_id: world.release_id,
      episode_id: episodeId,
    };
    this.report(key, 'open', results);
  }
}

/**
 * Beim Klettern gehört jedes Tor zu eigenen Einträgen. Bindet der Content alle Tore auf einmal,
 * zeigt die Referenz auf den Platz dieses Tors.
 */
function configOfItem(raw: unknown, item: number): unknown {
  const gates = (raw as { readonly gates?: unknown } | null)?.gates;

  if (Array.isArray(gates)) return gates[item];

  if (gates === undefined) return raw;
  const template = (gates as { readonly $bind?: unknown } | undefined)?.$bind;

  if (typeof template !== 'string') return raw;

  return { $bind: template.replace(/\}$/, `.${item}}`) };
}
