/** Gemeinsame, zustandsfreie Rastergeometrie für Stadt und Strategiepartie. */
import type { CityArea } from '../../models/economy.types';

const CELL_PATTERN = /^(0|-?[1-9]\d{0,5}),(0|-?[1-9]\d{0,5})$/;
export interface Cell {
  readonly x: number;
  readonly y: number;
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseCell(cell: string): Cell | null {
  const match = CELL_PATTERN.exec(cell);
  return match === null ? null : { x: Number(match[1]), y: Number(match[2]) };
}

export function contains(area: CityArea, { x, y }: Cell): boolean {
  return x >= area.x && x < area.x + area.columns && y >= area.y && y < area.y + area.rows;
}

export function cellsOf(area: CityArea): Cell[] {
  const cells: Cell[] = [];
  for (let y = area.y; y < area.y + area.rows; y++) {
    for (let x = area.x; x < area.x + area.columns; x++) cells.push({ x, y });
  }
  return cells;
}

export function translate<Item extends Cell>(item: Item, by: Cell): Item {
  return { ...item, x: item.x + by.x, y: item.y + by.y };
}

export function intersection(one: CityArea, other: CityArea): CityArea | null {
  const x = Math.max(one.x, other.x);
  const y = Math.max(one.y, other.y);
  const columns = Math.min(one.x + one.columns, other.x + other.columns) - x;
  const rows = Math.min(one.y + one.rows, other.y + other.rows) - y;
  return columns > 0 && rows > 0 ? { x, y, columns, rows } : null;
}

export function overlaps(one: CityArea, other: CityArea): boolean {
  return (
    one.x < other.x + other.columns &&
    other.x < one.x + one.columns &&
    one.y < other.y + other.rows &&
    other.y < one.y + one.rows
  );
}

/** Gemeinsame Kante, eine Ecke genügt nicht. */
export function touches(one: CityArea, other: CityArea): boolean {
  const sharesColumns = one.x < other.x + other.columns && other.x < one.x + one.columns;
  const sharesRows = one.y < other.y + other.rows && other.y < one.y + one.rows;
  return (
    (sharesColumns && (one.y + one.rows === other.y || other.y + other.rows === one.y)) ||
    (sharesRows && (one.x + one.columns === other.x || other.x + other.columns === one.x))
  );
}


/** Grundflächen prüfen, zuerst Gelände aller Zellen, dann Belegung. Kantenkontakt ist erlaubt. */
export function placementProblem<Reason extends string>(
  area: CityArea,
  ground: (cell: Cell) => Reason | null,
  occupied: (cell: Cell) => boolean,
): Reason | 'occupied' | null {
  const cells = cellsOf(area);
  for (const cell of cells) {
    const error = ground(cell);
    if (error !== null) return error;
  }
  return cells.some(occupied) ? 'occupied' : null;
}

export function footprintAt(cell: Cell, width: number, height: number): CityArea {
  return { x: cell.x, y: cell.y, columns: width, rows: height };
}

/** Deterministische viergerichtete Navigation, keine diagonalen Abkürzungen. */
export function pathTo(start: Cell, target: Cell, passable: (cell: Cell) => boolean, maxCells: number): Cell[] | null {
  if (!passable(target)) return null;
  const startKey = cellKey(start.x, start.y);
  const targetKey = cellKey(target.x, target.y);
  const queue: Cell[] = [start];
  const parents = new Map<string, Cell | null>([[startKey, null]]);
  for (let i = 0; i < queue.length && i < maxCells; i++) {
    const cell = queue[i];
    if (cellKey(cell.x, cell.y) === targetKey) {
      const route: Cell[] = [];
      let step: Cell | null = cell;
      while (step !== null && cellKey(step.x, step.y) !== startKey) {
        route.push(step);
        step = parents.get(cellKey(step.x, step.y)) ?? null;
      }
      return route.reverse();
    }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const next = { x: cell.x + dx, y: cell.y + dy };
      const key = cellKey(next.x, next.y);
      if (parents.has(key) || !passable(next)) continue;
      parents.set(key, cell);
      queue.push(next);
    }
  }
  return null;
}

/** One deterministic multi-source breadth-first search, path includes its
 * first and last cells. Existing city/pathTo behavior is unchanged. */
export function pathBetween(starts:readonly Cell[],targets:readonly Cell[],passable:(cell:Cell)=>boolean,maxCells:number):Cell[]|null{
  const goals=new Set(targets.filter(passable).map(p=>cellKey(p.x,p.y)));
  if(!goals.size)return null;
  const queue:Cell[]=[];
  const parents=new Map<string,Cell|null>();
  for(const p of starts){const key=cellKey(p.x,p.y);if(!parents.has(key)){parents.set(key,null);queue.push(p);}}
  for(let i=0;i<queue.length&&i<maxCells;i++){
    const p=queue[i],key=cellKey(p.x,p.y);
    if(goals.has(key)){
      const path:Cell[]=[];let step:Cell|null=p;
      while(step){path.push(step);step=parents.get(cellKey(step.x,step.y))??null;}
      return path.reverse();
    }
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]){
      const next={x:p.x+dx,y:p.y+dy},k=cellKey(next.x,next.y);
      if(!parents.has(k)&&passable(next)){parents.set(k,p);queue.push(next);}
    }
  }
  return null;
}

/** Edge-neighbour cells in stable order, no diagonals. Shared by city road
 * qualification, strategy routes and terrain connections. */
export function borderCells({ x, y, columns, rows }: CityArea): Cell[] {
  const points:Cell[]=[];
  for(let col=x;col<x+columns;col++) points.push({x:col,y:y-1},{x:col,y:y+rows});
  for(let row=y;row<y+rows;row++) points.push({x:x-1,y:row},{x:x+columns,y:row});
  return points;
}
