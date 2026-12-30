import type { Rom } from './rom';
import type { Bitmap } from './gfx';
import type { ScriptDialect } from './scripts';
import type { Ability, Item, Move, Species, TmHm, Trainer } from './model';

/** Everything that differs between engines. The rest of the parser works from this. */
export type MapLookup = (group: number, num: number) => { entry: number; header: number } | null;

export interface GameTables {
  title: string; engine: string; dialect: ScriptDialect; mapFamily: string; badgeFlag: number;
  splitByMove: boolean;
  species: Species[]; moves: Move[]; items: Item[]; abilities: Ability[]; types: string[]; tmhm: TmHm[];
  trainers: (Trainer | null)[];
  mapGroups: number; /** `columns` is how many encounter-type pointers each header holds (4 in the original games). */
  /** For hacks that hide the map table: ask the game's own lookup function instead. */
  mapLookup?: MapLookup;
  wildHeaders: { offset: number; label: string; columns?: number }[];
  sectionName(section: number): string;
  /** True when the map table is where the original game keeps it, so stock map labels are safe. */
  stockMaps: boolean;
  hiddenItem(rom: Rom, bgEvent: number): { item: number; quantity: number };
  trades: number; pickup: { item: number; chance: number; note: string }[];
  warnings: string[];
  art: { pokemon(s: number, shiny?: boolean): Bitmap | null; icon(s: number): Bitmap | null; trainer(p: number): Bitmap | null; item(i: number): Bitmap | null };
}

/** EV yields are packed two bits each in the order HP, Atk, Def, Speed, SpA, SpD. */
export function evYield(v: number): [number, number, number, number, number, number] {
  const g = (i: number) => (v >> (i * 2)) & 3;
  return [g(0), g(1), g(2), g(4), g(5), g(3)];
}
/** Base stats are stored HP, Atk, Def, Speed, SpA, SpD. */
export function baseStats(rom: Rom, o: number): [number, number, number, number, number, number] {
  return [rom.u8(o), rom.u8(o + 1), rom.u8(o + 2), rom.u8(o + 4), rom.u8(o + 5), rom.u8(o + 3)];
}
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
