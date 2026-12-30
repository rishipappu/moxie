import type { Stats } from './model';

export const NATURES = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky'];
/** The game orders nature effects Atk, Def, Speed, SpA, SpD. These are indexes into Stats. */
const NATURE_STATS = [1, 2, 5, 3, 4];
export function natureEffect(n: number): { up: number; down: number } | null {
  const up = Math.floor(n / 5), down = n % 5;
  return up === down ? null : { up: NATURE_STATS[up], down: NATURE_STATS[down] };
}

export function calcStats(base: Stats, ivs: Stats, evs: Stats, level: number, nature: number): Stats {
  const eff = natureEffect(nature);
  return base.map((b, i) => {
    const core = Math.floor(((2 * b + ivs[i] + Math.floor(evs[i] / 4)) * level) / 100);
    if (i === 0) return b === 1 ? 1 : core + level + 10;
    const v = core + 5;
    return eff?.up === i ? Math.floor((v * 110) / 100) : eff?.down === i ? Math.floor((v * 90) / 100) : v;
  }) as Stats;
}

/** Moves a freshly generated Pokémon knows: the last four it would have learned by level-up. */
export function defaultMoves(learnset: { level: number; move: number }[], level: number, skipLevelZero = false): number[] {
  const known: number[] = [];
  for (const l of learnset) {
    if (l.level > level) break;
    if ((skipLevelZero && l.level === 0) || known.includes(l.move)) continue;
    known.push(l.move);
    if (known.length > 4) known.shift();
  }
  return known;
}

export const GROWTH = ['Medium Fast', 'Erratic', 'Fluctuating', 'Medium Slow', 'Fast', 'Slow'];
export const EGG_GROUPS = ['None', 'Monster', 'Water 1', 'Bug', 'Flying', 'Field', 'Fairy', 'Grass', 'Human-Like', 'Water 3', 'Mineral', 'Amorphous', 'Water 2', 'Ditto', 'Dragon', 'Undiscovered'];
