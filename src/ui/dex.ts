/** The parsed ROM plus look-up tables the screens share. */
import { createContext, useContext } from 'react';
import { parseRom, type Bitmap, type EncounterTable, type ItemSource, type RomData, type Species, type StaticBattle, type Trainer } from '../core';
import { walkthrough, type Guide, type Stop } from '../guides';
import { storyOrder, trainerOrder, type Meeting } from '../guides/order';
import { toPng } from './png';

export interface Dex extends RomData {
  /** Species worth listing: skips blank slots. */
  listed: Species[];
  trainerById: Map<number, Trainer>;
  sourcesByItem: Map<number, ItemSource[]>; sourcesByMap: Map<number, ItemSource[]>;
  tablesByMap: Map<number, EncounterTable[]>; staticsByMap: Map<number, StaticBattle[]>; trainersByMap: Map<number, Trainer[]>;
  /** Which region of the atlas draws a map. */
  regionOf: Map<number, number>;
  foundAt: Map<number, Set<number>>;
  /** When the player first reaches each map, counted from the start of the game. */
  order: Map<number, number>;
  /** Every trainer, by place, in the order the player meets them. */
  meetings: Meeting[];
  difficulties: string[];
  modern: boolean;
  guide: Guide; stops: Stop[];
  /** Every move a Pokémon can know: by level, machine, tutor or egg, or from the Pokémon it evolves from. */
  learnable(species: number): Set<number>;
  /** Artwork as a data URI, made once. */
  picture(key: string, make: () => Bitmap | null, zoom: number, opaque?: boolean): string;
}

function group<K, V>(list: V[], key: (v: V) => K): Map<K, V[]> {
  const m = new Map<K, V[]>();
  for (const v of list) { const k = key(v), a = m.get(k); if (a) a.push(v); else m.set(k, [v]); }
  return m;
}
export function buildDex(bytes: Uint8Array): Dex {
  const d = parseRom(bytes), foundAt = new Map<number, Set<number>>();
  const add = (s: number, m: number) => { if (!foundAt.has(s)) foundAt.set(s, new Set()); foundAt.get(s)!.add(m); };
  for (const e of d.encounters) for (const s of e.slots) add(s.species, e.map);
  for (const s of d.statics) add(s.species, s.map);
  const order = storyOrder(d), meetings = trainerOrder(d, order), met = meetings.flatMap((m) => m.trainers), turn = new Map(met.map((t, i) => [t.id, i]));
  const trainersByMap = new Map<number, Trainer[]>();
  for (const t of met) for (const m of t.maps) { if (!trainersByMap.has(m)) trainersByMap.set(m, []); trainersByMap.get(m)!.push(t); }
  const used = new Set(d.trainers.flatMap((t) => (t.difficulty ? t.difficulty.split(', ') : []))), art = new Map<string, string>(), known = new Map<number, Set<number>>();
  return {
    ...d, foundAt, trainersByMap, order, meetings, gyms: d.gyms.map((g) => ({ ...g, trainers: [...g.trainers].sort((a, b) => (turn.get(a) ?? 0) - (turn.get(b) ?? 0)) })),
    listed: d.species.filter((s) => s.id && s.bst > 0 && s.name && !/^[?\- ]+$/.test(s.name)),
    trainerById: new Map(d.trainers.map((t) => [t.id, t])),
    sourcesByItem: group(d.itemSources, (s) => s.item), sourcesByMap: group(d.itemSources, (s) => s.map),
    tablesByMap: group(d.encounters, (e) => e.map), staticsByMap: group(d.statics, (s) => s.map),
    regionOf: new Map(d.atlas.regions.flatMap((r, i) => r.places.map((p) => [p.map, i] as const))),
    difficulties: ['Vanilla', 'Difficult', 'Expert', 'Insane'].filter((x) => used.has(x)),
    modern: d.types.includes('Fairy'),
    ...(({ guide, stops }) => ({ guide, stops }))(walkthrough(d)),
    learnable(id) {
      let out = known.get(id);
      if (!out) { out = learnable(d, id); known.set(id, out); }
      return out;
    },
    picture(key, make, zoom, opaque) { let u = art.get(key); if (u === undefined) { const b = make(); u = b ? toPng(b, zoom, opaque) : ''; art.set(key, u); } return u; },
  };
}
function learnable(d: RomData, id: number): Set<number> {
  const out = new Set<number>(), seen = new Set<number>();
  let at = id;
  while (at && d.species[at] && !seen.has(at)) {
    seen.add(at);
    const s: Species = d.species[at], take = (x: Species) => { for (const l of x.learnset) out.add(l.move); for (const n of x.tms) if (d.tmhm[n]) out.add(d.tmhm[n].move); for (const m of [...x.tutors, ...x.eggMoves]) out.add(m); };
    // A form taken in battle keeps the moves of the Pokémon it was.
    const kin = /^(Mega|Primal|Gigantamax)/.test(s.form) ? d.species.find((x) => x.name === s.name && x.dex === s.dex && !x.form) : undefined;
    take(s); if (kin) take(kin);
    at = (kin ?? s).evolvesFrom;
  }
  // Sketch copies any move for good.
  if ([...out].some((m) => d.moves[m]?.name === 'Sketch')) for (const m of d.moves) out.add(m.id);
  out.delete(0);
  return out;
}
export const DexContext = createContext<Dex>(null!);
export const useDex = () => useContext(DexContext);

/** Case and accent insensitive matching, every word must appear. */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase();
export function matcher(query: string): (text: string) => boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return (text) => { const t = fold(text); return words.every((w) => t.includes(w)); };
}
export const topLevel = (t: Trainer) => Math.max(...t.party.map((p) => p.level));
/** The form is part of the name: Mega Sharpedo, Mega Charizard X, Paldean Wooper, Unown B. */
export function monLabel({ name, form }: { name: string; form: string }): string {
  if (!form || form === 'Normal' || name.endsWith(` ${form}`)) return name;
  const mega = /^(Mega|Primal)(?: ([A-Z]))?$/.exec(form);
  if (mega) return `${mega[1]} ${name}${mega[2] ? ` ${mega[2]}` : ''}`;
  if (name === 'Unown') return `${name} ${form}`;
  // Hacks can hold forms this reader has no name for.
  if (/^Alternate \d|\/| form$/.test(form)) return `${name} (${form.replace(/ form$/, '')})`;
  return `${form} ${name}`;
}
/** The team a trainer fields on the chosen difficulty. */
export const fits = (t: Trainer, level: string) => !level || !t.difficulty || t.difficulty.split(', ').includes(level);
