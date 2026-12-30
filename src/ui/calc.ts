/** State of the damage calculator. Lives above the pages so a trainer's Pokémon can be sent to it. */
import { createContext, useMemo, useState } from 'react';
import type { Stats, Trainer } from '../core';
import type { Dex } from './dex';

export interface Fighter { species: number; level: number; nature: number; ability: number; item: number; ivs: Stats; evs: Stats; boosts: Stats; moves: number[]; burned: boolean; hp: number; mega: boolean }
export interface Rules { weather: '' | 'Sun' | 'Rain' | 'Sand' | 'Snow'; doubles: boolean; crit: boolean; screens: [boolean, boolean] }
export interface Calc { sides: [Fighter, Fighter]; rules: Rules; foe: { trainer: number; slot: number } | null; put(i: 0 | 1, f: Partial<Fighter>): void; rule(r: Partial<Rules>): void; face(t: Trainer, slot: number): void; choose(i: 0 | 1, species: number): void; swap(): void }
export const CalcContext = createContext<Calc>(null!);

const six = (n: number): Stats => [n, n, n, n, n, n];
export function fresh(d: Dex, species: number, level: number): Fighter {
  const s = d.species[species] ?? d.listed[0], known = s.learnset.filter((l) => l.level <= level).map((l) => l.move), unique = [...new Set(known.reverse())];
  const hits = unique.filter((m) => d.moves[m]?.power > 0).slice(0, 4);
  return { species: s.id, level, nature: 0, ability: s.abilities[0] ?? 0, item: 0, ivs: six(31), evs: six(0), boosts: six(0), moves: hits.length ? hits : unique.slice(0, 4), burned: false, hp: 100, mega: false };
}
export function useCalc(d: Dex | null): Calc | null {
  const [state, set] = useState<{ dex: Dex; sides: [Fighter, Fighter]; rules: Rules; foe: Calc['foe'] } | null>(null);
  const start = useMemo(() => { if (!d) return null; const starter = [252, 4, 1].map((n) => d.listed.find((s) => s.id === n)).find(Boolean) ?? d.listed[0]; return { dex: d, sides: [fresh(d, starter.id, 50), fresh(d, d.listed.find((s) => s.name === 'Geodude')?.id ?? 1, 50)] as [Fighter, Fighter], rules: { weather: '' as const, doubles: false, crit: false, screens: [false, false] as [boolean, boolean] }, foe: null }; }, [d]);
  const now = state && state.dex === d ? state : start;
  if (!d || !now) return null;
  const save = (x: Partial<typeof now>) => set((old) => ({ ...(old && old.dex === d ? old : now), ...x }));
  const edit = (i: 0 | 1, f: Fighter) => save({ sides: (i ? [now.sides[0], f] : [f, now.sides[1]]) as [Fighter, Fighter] });
  return {
    sides: now.sides, rules: now.rules, foe: now.foe,
    put: (i, f) => edit(i, { ...now.sides[i], ...f }), rule: (r) => save({ rules: { ...now.rules, ...r } }),
    choose: (i, id) => save({ sides: (i ? [now.sides[0], fresh(d, id, now.sides[1].level)] : [fresh(d, id, now.sides[0].level), now.sides[1]]) as [Fighter, Fighter], ...(i ? { foe: null } : {}) }),
    face: (t, slot) => {
      const p = t.party[slot], side: Fighter = { ...fresh(d, p.species, p.level), nature: Math.max(0, p.nature), ability: p.ability || d.species[p.species].abilities[0], item: p.item, ivs: p.ivs[0] < 0 ? six(15) : p.ivs, evs: p.evs, moves: p.moves };
      save({ sides: [now.foe ? now.sides[0] : { ...fresh(d, now.sides[0].species, p.level) }, side], foe: { trainer: t.id, slot } });
    },
    swap: () => save({ sides: [now.sides[1], now.sides[0]], foe: null, rules: { ...now.rules, screens: [now.rules.screens[1], now.rules.screens[0]] } }),
  };
}
