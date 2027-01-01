import { gridNeighbor } from '../../../models/learning/path-topology';

export type Move = 'forward' | 'back' | 'left' | 'right' | 'north' | 'east' | 'south' | 'west' | 'act';
export type Command = Move | 'twice' | 'if_blocked';
export interface LogicBase {
  readonly question: string;
  readonly question_simple?: string;
  readonly question_audio_path?: string;
  readonly hint?: boolean;
  readonly background?: string;
}
export interface RobotConfig extends LogicBase {
  readonly mode: 'robot' | 'path';
  readonly board: readonly string[];
  readonly direction?: number;
  readonly commands: readonly Command[];
  readonly max_commands: number;
  readonly max_steps: number;
  readonly solution: readonly Command[];
  readonly sprite?: string;
  readonly art?: Readonly<Partial<Record<'command_block'|'floor'|'wall'|'goal'|'key'|'door_closed'|'door_open'|'switch_off'|'switch_on',string>>>;
}
export interface PipeCell {
  readonly ports: number;
  readonly rotation?: number;
  readonly fixed?: boolean;
  readonly source?: boolean;
  readonly goal?: boolean;
  readonly switch?: boolean;
}
export interface NetworkConfig extends LogicBase {
  readonly mode: 'network';
  readonly columns: number;
  readonly cells: readonly PipeCell[];
  readonly solution: readonly number[];
  readonly network_art?: Readonly<Partial<Record<'source'|'goal'|'connector'|'switch_off'|'switch_on',string>>>;
}
export type LogicConfig = RobotConfig | NetworkConfig;
export interface RobotState {
  readonly position: number;
  readonly heading: number;
  readonly keys: boolean;
  readonly visited: readonly number[];
  readonly switched: readonly number[];
  readonly steps: number;
  readonly blocked: boolean;
}
export const COMMANDS: readonly Command[] = ['forward', 'back', 'left', 'right', 'north', 'east', 'south', 'west', 'act', 'twice', 'if_blocked'];
export const LABELS: Readonly<Record<Command, string>> = { forward: '↑ Vor', back: '↓ Zurück', left: '↶ Links drehen', right: '↷ Rechts drehen', north: '↑ Nord', east: '→ Ost', south: '↓ Süd', west: '← West', act: '✦ Schalten', twice: '2× Nächster', if_blocked: 'Wenn blockiert: Nächster' };
export function neighbor(pos: number, heading: number, columns: number, length: number): number {
  return gridNeighbor(pos, heading, columns, length);
}
export function tileAt(c: RobotConfig, pos: number): string {
  return c.board[Math.floor(pos / c.board[0].length)]?.[pos % c.board[0].length] ?? '#';
}
export function startRobot(c: RobotConfig): RobotState {
  return { position: c.board.join('').indexOf('S'), heading: c.direction ?? 1, keys: false, visited: [], switched: [], steps: 0, blocked: false };
}
function canEnter(c: RobotConfig, pos: number, keys: boolean): boolean {
  return pos >= 0 && tileAt(c, pos) !== '#' && (tileAt(c, pos) !== 'D' || keys);
}
export function robotStep(c: RobotConfig, s: RobotState, move: Move): RobotState {
  if (s.steps >= c.max_steps) return s;
  if (move === 'left' || move === 'right') return { ...s, heading: (s.heading + (move === 'left' ? 3 : 1)) % 4, steps: s.steps + 1, blocked: false };
  if (move === 'act') return { ...s, switched: tileAt(c, s.position) === 'X' && !s.switched.includes(s.position) ? [...s.switched, s.position] : s.switched, steps: s.steps + 1, blocked: false };
  const heading = move === 'forward' ? s.heading : move === 'back' ? (s.heading + 2) % 4 : ['north', 'east', 'south', 'west'].indexOf(move);
  const pos = neighbor(s.position, heading, c.board[0].length, c.board.join('').length);
  if (!canEnter(c, pos, s.keys)) return { ...s, steps: s.steps + 1, blocked: true };
  return { ...s, position: pos, heading: move === 'back' ? s.heading : heading, keys: s.keys || tileAt(c, pos) === 'K',
    visited: tileAt(c, pos) === 'G' && !s.visited.includes(pos) ? [...s.visited, pos] : s.visited, steps: s.steps + 1, blocked: false };
}
export function robotSolved(c: RobotConfig, s: RobotState): boolean {
  return s.visited.length === [...c.board.join('')].filter(cell => cell === 'G').length &&
    s.switched.length === [...c.board.join('')].filter(cell => cell === 'X').length && tileAt(c, s.position) === 'G';
}
/** Bounded, deterministic interpreter; modifiers affect only the next primitive. */
export interface RobotFrame { readonly state:RobotState; readonly commandIndex:number; }
export function traceRobotFrames(c: RobotConfig, program: readonly Command[]): readonly RobotFrame[] {
  const frames:RobotFrame[] = [{state:startRobot(c),commandIndex:-1}];
  const current=()=>frames[frames.length-1].state;
  const step=(move:Move,index:number)=>frames.push({state:robotStep(c,current(),move),commandIndex:index});
  for (let i=0;i<program.length && current().steps<c.max_steps;i++) {
    const cmd=program[i];
    if(cmd==='twice'||cmd==='if_blocked'){
      const next=program[++i];
      if(!next||next==='twice'||next==='if_blocked')break;
      if(cmd==='if_blocked'&&!current().blocked)continue;
      step(next,i);
      if(cmd==='twice'&&current().steps<c.max_steps)step(next,i);
    }else step(cmd,i);
  }
  return frames;
}
export function traceRobot(c: RobotConfig, program: readonly Command[]): readonly RobotState[] {
  return traceRobotFrames(c,program).map(frame=>frame.state);
}
/** Target is an insertion boundary in the original sequence; keep ordering
 * deterministic even when dragging a block past its own position. */
export function editProgram(program:readonly Command[],command:Command,from:number|null,target:number|null,max:number):readonly Command[]{
  if(from!==null&&(!Number.isInteger(from)||from<0||from>=program.length||program[from]!==command))return program;
  if(target===null)return from===null?program:program.filter((_,i)=>i!==from);
  if(!Number.isInteger(target)||target<0||target>program.length||(from===null&&program.length>=max))return program;
  if(from!==null&&(target===from||target===from+1))return program;
  const next=program.filter((_,i)=>i!==from);
  next.splice(target-(from!==null&&from<target?1:0),0,command);
  return next;
}
export function insertionBoundary(x:number,y:number,rects:readonly {left:number;right:number;top:number;bottom:number}[]):number{
  if(!rects.length)return 0;
  let best=0,dist=Infinity;
  for(let i=0;i<rects.length;i++){
    const r=rects[i],dy=Math.max(r.top-y,0,y-r.bottom),dx=Math.max(r.left-x,0,x-r.right);
    const d=dy*dy+dx*dx;
    if(d<dist){dist=d;best=i;}
  }
  return best+(x>=(rects[best].left+rects[best].right)/2?1:0);
}
/**
 * A witness is only proof that the author supplied a solvable board, never
 * the sole correct program. Search the actual bounded interpreter state.
 * If the search budget is exhausted the hint stays neutral.
 */
export function robotHint(c:RobotConfig, program:readonly Command[],budget=30000):{kind:'ready'|'extend'|'neutral';command?:Command}{
  if(program.length>c.max_commands||program.some(cmd=>!c.commands.includes(cmd)))return {kind:'neutral'};
  const primitive=c.commands.filter((cmd):cmd is Move=>cmd!=='twice'&&cmd!=='if_blocked');
  const pending=program.at(-1), modifier=pending==='twice'||pending==='if_blocked'?pending:null;
  const prefix=modifier?program.slice(0,-1):program;
  if(!executable(prefix))return {kind:'neutral'};
  const base=traceRobot(c,prefix).at(-1)!;
  if(!modifier&&robotSolved(c,base))return {kind:'ready'};
  interface Candidate{state:RobotState;left:number;first:Command|null}
  const queue:Candidate[]=[];const seen=new Set<string>();
  const append=(state:RobotState,left:number,first:Command|null)=>{
    if(left<0||state.steps>c.max_steps)return;
    const key=[state.position,state.heading,Number(state.keys),Number(state.blocked),state.steps,left,[...state.visited].sort((a,b)=>a-b).join(','),[...state.switched].sort((a,b)=>a-b).join(',')].join('|');
    if(seen.has(key)||queue.length>=budget)return;seen.add(key);queue.push({state,left,first});
  };
  if(modifier){
    for(const cmd of primitive){
      let next=base;
      if(modifier!=='if_blocked'||base.blocked)next=robotStep(c,base,cmd);
      if(modifier==='twice'&&next.steps<c.max_steps)next=robotStep(c,next,cmd);
      append(next,c.max_commands-program.length-1,cmd);
    }
  }else append(base,c.max_commands-program.length,null);
  for(const row of queue){
    if(row.first&&robotSolved(c,row.state))return {kind:'extend',command:row.first};
    if(row.left<=0||row.state.steps>=c.max_steps)continue;
    for(const cmd of primitive){
      append(robotStep(c,row.state,cmd),row.left-1,row.first??cmd);
      if(row.left>=2&&c.commands.includes('twice')){
        const once=robotStep(c,row.state,cmd);
        if(once.steps<c.max_steps)append(robotStep(c,once,cmd),row.left-2,row.first??'twice');
      }
      // A conditional on a blocked state is equivalent to its primitive; an
      // untriggered conditional is a no-op, never needed in a shortest extension.
    }
  }
  return {kind:'neutral'};
}
export function networkHint(c:NetworkConfig,turns:readonly number[]):number|null{
  if(networkSolved(c,turns))return null;
  let best:number|null=null,bestGain=0;
  const flow=poweredCells(c,turns).length;
  for(let i=0;i<c.cells.length;i++){
    if(c.cells[i].fixed)continue;
    const next=[...turns];next[i]=(next[i]+1)%(c.cells[i].switch?2:4);
    if(networkSolved(c,next))return i;
    const gain=poweredCells(c,next).length-flow;
    if(gain>bestGain){best=i;bestGain=gain;}
  }
  // An authored witness remains a possible route, not a proof of wrongness.
  return best??(c.solution.findIndex((v,i)=>!c.cells[i].fixed&&v!==turns[i])>=0
    ?c.solution.findIndex((v,i)=>!c.cells[i].fixed&&v!==turns[i]):null);
}
export function executable(program: readonly Command[]): boolean {
  return program.every((cmd, i) => cmd !== 'twice' && cmd !== 'if_blocked' ||
    (!!program[i + 1] && program[i + 1] !== 'twice' && program[i + 1] !== 'if_blocked'));
}
export function rotatePorts(ports: number, rotation: number): number {
  return ((ports << rotation) | (ports >> (4 - rotation))) & 15;
}
/** Connectivity requires reciprocal ports; switches can disconnect or reconnect a cell. */
export function poweredCells(c: NetworkConfig, rotations: readonly number[]): readonly number[] {
  const masks = c.cells.map((cell, index) => {
    const turn = rotations[index] ?? cell.rotation ?? 0;
    return cell.switch ? (turn % 2 === 0 ? cell.ports : 0) : rotatePorts(cell.ports, turn);
  });
  const result = c.cells.flatMap((cell, index) => cell.source ? [index] : []);
  for (const pos of result) {
    for (let dir = 0; dir < 4; dir++) {
      if (!(masks[pos] & (1 << dir))) continue;
      const next = neighbor(pos, dir, c.columns, c.cells.length);
      if (next >= 0 && masks[next] & (1 << ((dir + 2) % 4)) && !result.includes(next)) result.push(next);
    }
  }
  return result;
}
export function networkSolved(c: NetworkConfig, turns: readonly number[]): boolean {
  const powered = poweredCells(c, turns);
  return c.cells.every((cell, index) => !cell.goal || powered.includes(index));
}
export function isLogicConfig(value: unknown): value is LogicConfig {
  if (!value || typeof value !== 'object') return false;
  const c = value as LogicConfig;
  if (typeof c.question !== 'string' || !c.question.trim() || !Array.isArray(c.solution)) return false;
  if (c.mode === 'network') {
    return Number.isInteger(c.columns) && c.columns >= 2 && c.columns <= 8 && Array.isArray(c.cells) &&
      c.cells.length >= c.columns && c.cells.length <= c.columns * 8 && c.cells.length % c.columns === 0 &&
      c.cells.every(cell => cell && Number.isInteger(cell.ports) && cell.ports >= 0 && cell.ports <= 15 &&
        Number.isInteger(cell.rotation ?? 0) && (cell.rotation ?? 0) >= 0 && (cell.rotation ?? 0) < 4) &&
      c.cells.some(cell => cell.source) && c.cells.some(cell => cell.goal) &&
      c.solution.length === c.cells.length && c.solution.every((turn, i) => Number.isInteger(turn) && turn >= 0 && turn < 4 &&
        (!c.cells[i].fixed || turn === (c.cells[i].rotation ?? 0))) && networkSolved(c, c.solution);
  }
  if (c.mode !== 'robot' && c.mode !== 'path') return false;
  if (!Array.isArray(c.board) || c.board.length < 2 || c.board.length > 8 ||
      !c.board.every(row => typeof row === 'string' && /^[.SG#KDX]{2,8}$/.test(row) && row.length === c.board[0].length) ||
      c.board.join('').split('S').length !== 2 || !c.board.some(row => row.includes('G')) || !Array.isArray(c.commands) ||
      !c.commands.length || new Set(c.commands).size !== c.commands.length || !c.commands.every(cmd => COMMANDS.includes(cmd)) ||
      !Number.isInteger(c.direction ?? 1) || (c.direction ?? 1) < 0 || (c.direction ?? 1) > 3 ||
      !Number.isInteger(c.max_commands) || c.max_commands < 1 || c.max_commands > 40 ||
      !Number.isInteger(c.max_steps) || c.max_steps < 1 || c.max_steps > 80 ||
      !c.solution.length || c.solution.length > c.max_commands || !c.solution.every(cmd => c.commands.includes(cmd)) || !executable(c.solution)) return false;
  const states = traceRobot(c, c.solution);
  return robotSolved(c, states[states.length - 1]);
}
