import type { Hearing, HelpDegree } from '../models/learning.types';

/** Actual committed response, separate from the event's eventual score.
 * Structural type also fits the journal's DataValue contract. */
export type LearningAttempt = Readonly<Hearing & {
  item:number; given:string; expected:string|null; correct:boolean;
  help:HelpDegree; occurredAt:string; durationMs:number;
}>;
export const MAX_ATTEMPT_HISTORY=50;
export const MAX_ATTEMPT_ITEM=1000;
export const MAX_ATTEMPT_TEXT=1000;
export function isAttemptHelp(v:unknown):v is HelpDegree{
  return v==='none'||v==='orientation'||v==='shown'||v==='read_aloud';
}
export function isAttemptHearing(v:unknown):v is Hearing{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='audioFailed,mode')return false;
  const h=v as Hearing;return ['read','heard','assisted'].includes(h.mode)&&typeof h.audioFailed==='boolean';
}
export function readLearningAttempts(value:unknown):readonly LearningAttempt[]|null{
  if(!Array.isArray(value)||value.length>MAX_ATTEMPT_HISTORY)return null;
  let previous=-1;
  for(const x of value){
    if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).sort().join(',')!==
      'audioFailed,correct,durationMs,expected,given,help,item,mode,occurredAt'||
      !Number.isInteger(x.item)||x.item<=previous||x.item<0||x.item>MAX_ATTEMPT_ITEM||
      typeof x.given!=='string'||x.given.length>MAX_ATTEMPT_TEXT||
      !(x.expected===null||typeof x.expected==='string'&&x.expected.length<=MAX_ATTEMPT_TEXT)||
      typeof x.correct!=='boolean'||!isAttemptHelp(x.help)||!['read','assisted','heard'].includes(x.mode)||
      typeof x.audioFailed!=='boolean'||typeof x.occurredAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x.occurredAt)||
      !Number.isFinite(Date.parse(x.occurredAt))||!Number.isInteger(x.durationMs)||x.durationMs<0||x.durationMs>600000)return null;
    previous=x.item;
  }
  return value;
}
export function appendLearningAttempt(history:readonly LearningAttempt[],next:Omit<LearningAttempt,'item'>,legacyMisses=0):readonly LearningAttempt[]{
  const item=history.length?history[history.length-1].item+1:Math.max(0,Math.floor(legacyMisses));
  if(item>MAX_ATTEMPT_ITEM)return history;
  return [...history.slice(-(MAX_ATTEMPT_HISTORY-1)),{...next,item}];
}
