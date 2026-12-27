export interface BuildingInstance {
  readonly id: string;
  readonly buildingId: string;
  readonly level: number;
  readonly x: number;
  readonly y: number;
}

/** Stand eines Gebäudes, das herstellt, samt seinem eigenen Lager. */
export interface ProductionState {
  readonly lastSettledAtMs: number;
  readonly remainderMs: number;
  /** Stück im Lager des Gebäudes. Sie gehören erst nach dem Abholen zum Zentrallager. */
  readonly ready: number;
  /** Rohstoff im Lager. Fehlt bei leerem Lager und bei Ständen vor dem Gebäudelager. */
  readonly resourceId?: string;
  /** Gewähltes Rezept, nur bei Gebäuden mit mehreren Arten. */
  readonly recipeId?: string;
}

/** Ein Einzelauftrag aus einem älteren Stand. Er wandert nach seiner Fertigzeit ins Gebäudelager. */
export interface OrderState {
  readonly recipeId: string;
  readonly resourceId: string;
  readonly units: number;
  readonly readyAtMs: number;
}

export interface WorldProgress {
  readonly version: 3;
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
  /** Straßenfelder der Stadt als „x,y“. */
  readonly roads: readonly string[];
  /** Laufende Aufträge je Gebäude-Instanz. */
  readonly orders: Readonly<Record<string, OrderState>>;
  /** Schon verbuchte Knöpfe und Fundstücke je Mission als „spalte,zeile“. */
  readonly foundButtons: Readonly<Record<string, readonly string[]>>;
  /** Berührte Knöpfe je Mission für Sterne und Erfolge, auch wenn das Lager voll war. */
  readonly touchedButtons?: Readonly<Record<string, readonly string[]>>;
  /** Missionen, in denen ein geschaffter Lauf alle Fäden fand. */
  readonly fullThreadMissions?: readonly string[];
  /** Gekauftes Bauland: Viertel-IDs und Randstücke „land:x:y:spalten:zeilen:vorlage“. */
  readonly parcels?: readonly string[];
  /** Wahrzeichen, das seinen Platz räumen musste → sein Feld als „x,y“. */
  readonly sites?: Readonly<Record<string, string>>;
}
