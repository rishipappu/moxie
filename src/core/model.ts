import type { Bitmap } from './gfx';

/** Stat arrays are always ordered HP, Attack, Defense, Sp. Atk, Sp. Def, Speed. */
export type Stats = [number, number, number, number, number, number];
export const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'] as const;

export interface LearnedMove { level: number; move: number }
export interface Evolution { method: number; param: number; target: number; text: string }
export interface Species {
  id: number; name: string; form: string; dex: number; types: number[]; stats: Stats; bst: number;
  catchRate: number; expYield: number; evYield: Stats; heldCommon: number; heldRare: number;
  genderRatio: number; eggCycles: number; friendship: number; growth: number; eggGroups: number[];
  abilities: number[]; hiddenAbility: number; learnset: LearnedMove[];
  tms: number[]; tutors: number[]; eggMoves: number[]; evolutions: Evolution[]; evolvesFrom: number;
  category: string; height: number; weight: number; description: string;
}
export type MoveCategory = 'Physical' | 'Special' | 'Status';
export interface Move {
  id: number; name: string; type: number; category: MoveCategory; power: number; accuracy: number;
  pp: number; priority: number; chance: number; description: string;
}
export interface Item {
  id: number; name: string; price: number; holdable: boolean; description: string;
  /** Move taught when the item is a TM or HM, otherwise 0. */
  teaches: number; isKey: boolean;
}
export interface Ability { id: number; name: string; description: string }
export interface TmHm { label: string; item: number; move: number }

export interface GameMap { index: number; group: number; num: number; name: string; area: string; type: number; section: number }

export type ItemSourceKind = 'ground' | 'hidden' | 'gift' | 'shop' | 'wild' | 'berry' | 'trade' | 'pickup';
export interface ItemSource {
  item: number; kind: ItemSourceKind; map: number; x?: number; y?: number; quantity?: number;
  species?: number; chance?: number; note?: string;
}

export type EncounterMethod = 'Grass / cave' | 'Surfing' | 'Rock Smash' | 'Old Rod' | 'Good Rod' | 'Super Rod';
export interface EncounterSlot { species: number; min: number; max: number; chance: number }
export interface EncounterTable { map: number; variant: number; time: string; method: EncounterMethod; rate: number; slots: EncounterSlot[] }

export interface TrainerMon {
  species: number; level: number; item: number; moves: number[]; ability: number; nature: number;
  gender: '♂' | '♀' | ''; ivs: Stats; evs: Stats; stats: Stats; nickname: string; shiny: boolean;
}
export interface Trainer {
  id: number; name: string; className: string; pic: number; double: boolean; items: number[];
  party: TrainerMon[]; maps: number[]; rematch: boolean; /** Set when this team only appears on some difficulty settings. */ difficulty?: string;
}
export interface Gym { badge: number; /** Such as "Stone Badge". */ badgeName: string; name: string; map: number; maps: number[]; leaders: number[]; trainers: number[]; rematches: number[]; /** Index into `types`, or -1. */ type: number }
export type BossGroup = 'Gym Leaders' | 'Elite Four' | 'Champion' | 'Rivals' | 'Villain bosses' | 'Notable trainers';
/** `cap` is the hack's own level cap where it has one, otherwise the highest level the boss brings. */
export interface BossTeam { trainer: number; label: string; cap: number }
export interface BossFight { label: string; map: number; cap: number; teams: BossTeam[] }
export interface Boss { id: number; group: BossGroup; name: string; className: string; pic: number; badge: number; type: number; fights: BossFight[] }
/** A cap the game enforces until a badge is won, or until something happens on `map`. */
export interface LevelCap { level: number; badge: number; map: number }
export interface StaticBattle { species: number; level: number; item: number; map: number; kind: "battle" | "gift" | "egg" | "trade"; wants?: number }

/** Maps joined edge to edge, measured in 16-pixel blocks. */
export interface Region { name: string; width: number; height: number; towns: number; places: { map: number; x: number; y: number; width: number; height: number }[] }
export interface Atlas { regions: Region[]; /** Draws one map at `scale` pixels a block: 1, 2, 4, 8 or 16. `cut` draws only that part, in blocks, and must lie inside the map. */ picture(map: number, scale: number, cut?: { x: number; y: number; width: number; height: number }): Bitmap | null; /** Width and height in blocks. */ size(map: number): [number, number] | null }

export interface RomData {
  title: string; code: string; revision: number; engine: string; size: number;
  splitByMove: boolean;
  species: Species[]; moves: Move[]; items: Item[]; abilities: Ability[]; types: string[]; tmhm: TmHm[];
  maps: GameMap[]; encounters: EncounterTable[]; trainers: Trainer[]; gyms: Gym[]; bosses: Boss[]; levelCaps: LevelCap[];
  statics: StaticBattle[]; atlas: Atlas; itemSources: ItemSource[]; warnings: string[];
  /** The form a held mega stone or orb leads to, or 0. */
  mega(species: number, item: number): number;
  art: {
    pokemon(species: number, shiny?: boolean): Bitmap | null;
    icon(species: number): Bitmap | null;
    trainer(pic: number): Bitmap | null;
    item(id: number): Bitmap | null;
    /** Badges count from 1. */
    badge(n: number): Bitmap | null;
  };
}
