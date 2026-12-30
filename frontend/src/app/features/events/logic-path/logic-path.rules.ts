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
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
export function neighbor(pos: number, heading: number, columns: number, length: number): number {
  const x = pos % columns + DX[heading];
  const y = Math.floor(pos / columns) + DY[heading];
  return x < 0 || x >= columns || y < 0 || y * columns + x >= length ? -1 : y * columns + x;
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
export function traceRobot(c: RobotConfig, program: readonly Command[]): readonly RobotState[] {
  const states: RobotState[] = [startRobot(c)];
  for (let i = 0; i < program.length && states[states.length - 1].steps < c.max_steps; i++) {
    const cmd = program[i];
    if (cmd === 'twice' || cmd === 'if_blocked') {
      const next = program[++i];
      if (!next || next === 'twice' || next === 'if_blocked') break;
      const prev = states[states.length - 1];
      if (cmd === 'if_blocked' && !prev.blocked) continue;
      states.push(robotStep(c, prev, next));
      if (cmd === 'twice' && states[states.length - 1].steps < c.max_steps) states.push(robotStep(c, states[states.length - 1], next));
    } else states.push(robotStep(c, states[states.length - 1], cmd));
  }
  return states;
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
