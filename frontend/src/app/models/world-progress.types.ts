export interface BuildingInstance {
  readonly id: string;
  readonly buildingId: string;
  readonly level: number;
  readonly x: number;
  readonly y: number;
}

export interface ProductionState {
  readonly lastSettledAtMs: number;
  readonly remainderMs: number;
  readonly ready: number;
}

export interface WorldProgressV2 {
  readonly version: 2;
  readonly releaseId: string | null;
  readonly base: { readonly buildings: readonly BuildingInstance[] };
  readonly resources: Readonly<Record<string, number>>;
  readonly items: Readonly<Record<string, number>>;
  readonly production: Readonly<Record<string, ProductionState>>;
  readonly blueprints: readonly string[];
  readonly medals: readonly string[];
  readonly cards: readonly string[];
  readonly completedMissions: readonly string[];
  readonly receipts: readonly string[];
  readonly unlockedAreas: readonly string[];
  readonly unlockedMissions: readonly string[];
}
