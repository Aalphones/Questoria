import { neutral, type Controls } from './controller.ts';

export type Recording = { tick: number; input: Controls }[];
export class Replay {
  private index = 0;
  private current = neutral;
  changes: Recording;
  constructor(changes: Recording = []) {
    this.changes = changes;
  }

  record(tick: number, input: Controls): void {
    if (JSON.stringify(this.current) !== JSON.stringify(input)) {
      this.changes.push({ tick, input });
      this.current = input;
    }
  }

  read(tick: number): Controls {
    const change = this.changes[this.index];
    if (change && change.tick === tick) {
      this.current = change.input;
      this.index++;
    }
    return this.current;
  }
}
