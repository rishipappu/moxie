/** The order a player first reaches each area, for lists that follow the story. Side areas sit where they first open up. */
import type { RomData, Trainer } from '../core';
import { pickGuide, walkthrough } from './index';

const flat = (s: string) => s.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();

const HOENN = `Littleroot Town, Route 101, Oldale Town, Route 103, Route 102, Petalburg City, Route 104, Petalburg Woods, Rustboro City, Route 116, Rusturf Tunnel, Route 115,
Route 105, Route 106, Dewford Town, Granite Cave, Route 107, Route 108, Route 109, Slateport City, Trick House, Route 110, Mauville City, Route 117, Verdanturf Town, Route 111, Route 112, Fiery Path, Route 113, Fallarbor Town, Route 114, Meteor Falls,
Mt. Chimney, Jagged Pass, Lavaridge Town, Hot House, Mirage Tower, Desert Ruins, Abandoned Ship, New Mauville, Route 118, Route 119, Fortree City, Scorched Slab, Route 120, Route 121, Safari Zone, Route 122, Mt. Pyre, Route 123, Lilycove City, Magma Hideout, Aqua Hideout,
Route 124, Mossdeep City, Route 125, Shoal Cave, Underwater, Route 126, Route 127, Route 128, Seafloor Cavern, Sootopolis City, Cave of Origin, Route 129, Route 130, Route 131, Pacifidlog Town, Sky Pillar, Route 132, Route 133, Route 134, Island Cave, Ancient Tomb,
Ever Grande City, Victory Road, Desert Underpass, Battle Frontier, Artisan Cave, Altering Cave, Marine Cave, Terra Cave, Trainer Hill, Southern Island, Navel Rock`;
const KANTO = `Pallet Town, Route 1, Viridian City, Route 22, Route 2, Viridian Forest, Pewter City, Route 3, Mt. Moon, Route 4, Cerulean City, Route 24, Route 25, Route 5, Underground Path, Route 6, Vermilion City, S.S. Anne, Route 11, Diglett’s Cave,
Route 9, Route 10, Rock Tunnel, Lavender Town, Route 8, Route 7, Celadon City, Rocket Hideout, Pokémon Tower, Silph Co., Saffron City, Route 12, Route 13, Route 14, Route 15, Route 16, Route 17, Route 18, Fuchsia City, Safari Zone, Power Plant,
Route 19, Route 20, Seafoam Islands, Cinnabar Island, Pokémon Mansion, Route 21, One Island, Kindle Road, Treasure Beach, Two Island, Cape Brink, Three Island, Three Isle Path, Three Isle Port, Bond Bridge, Berry Forest,
Route 23, Victory Road, Indigo Plateau, Pokémon League, Mt. Ember, Ember Spa, Cerulean Cave, Four Island, Icefall Cave, Five Island, Five Isle Meadow, Rocket Warehouse, Memorial Pillar, Water Labyrinth, Resort Gorgeous, Lost Cave, Six Island, Water Path, Green Path, Pattern Bush, Outcast Island, Altering Cave, Ruin Valley,
Seven Island, Trainer Tower, Canyon Entrance, Sevault Canyon, Tanoby Ruins, Monean Chamber, Liptoo Chamber, Weepth Chamber, Dilford Chamber, Scufib Chamber, Rixy Chamber, Viapois Chamber, Navel Rock`;
// Follows the parts of the Unbound Wiki walkthrough, and that wiki's pages for the areas outside it.
const BORRIUS = `Frozen Heights, Route 1, Bellin Town, Icicle Cave, Route 2, Dresco Town, Route 3, Flower Paradise, Grim Woods, Route 4, Cinder Volcano, Route 5, Crater Town, KBT Expressway, Valley Cave, Route 6, Route 7, Frost Mountain, Route 8, Blizzard City, Frozen Forest,
Fallshore City, Route 11, Epidimy Town, Route 10, Tehl Town, Underground Pass, Route 9, Thundercap Mt., Cliff Cave, Tarmigan Town, Tarmigan Mansion, Route 12, Dehara City, Dehara Dept., Game Corner, Ruins of Void, Shadow Base, Route 13, Route 14, Auburn Waterway, Lost Tunnel,
Great Desert, Tomb of Borrius, Gurun Town, Vivill Woods, Vivill Warehouse, Distortion World, Rift Cave, Vivill Town, Route 15, Route 16, Antisis City, Antisis Port, Antisis Sewers, Ferrothorn Turf, Icy Hole, Route 17, Seaport City, S.S. Marine, Polder Town, Cootes Bog, Magnolia Town, Crystal Peak,
Magnolia Fields, Redwood Village, Route 18, Victory Road, Pokémon League, Redwood Forest, Cube Corp., Battle Frontier`;
const ORDERS: Record<string, string> = { Hoenn: HOENN, 'Emerald Imperium': HOENN, Kanto: KANTO, Unbound: BORRIUS };

/** Where each map comes in the story. Areas this has no notes on follow the rest, from the weakest wild Pokémon and trainers to the strongest. */
export function storyOrder(d: RomData): Map<number, number> {
  const known = new Map((ORDERS[pickGuide(d)?.name ?? ''] ?? '').split(/,\s*/).filter(Boolean).map((a, i) => [flat(a), i]));
  const level = new Map<string, number>(), see = (map: number, n: number) => { const a = d.maps[map]?.area; if (a !== undefined && n > 0) level.set(a, Math.min(level.get(a) ?? 999, n)); };
  // Rods and surfing reach low levels everywhere, so walking encounters say more about when an area opens.
  for (const e of d.encounters) if (e.method === 'Grass / cave') for (const s of e.slots) see(e.map, s.min);
  for (const e of d.encounters) if (!level.has(d.maps[e.map]?.area)) see(e.map, Math.max(...e.slots.map((s) => s.max)));
  for (const t of d.trainers) if (!t.rematch) for (const m of t.maps) if (!level.has(d.maps[m]?.area)) see(m, Math.max(...t.party.map((p) => p.level)));
  const rank = (area: string) => known.get(flat(area)) ?? 1000 + (level.get(area) ?? 999);
  const sorted = [...d.maps].sort((a, b) => rank(a.area) - rank(b.area) || a.area.localeCompare(b.area) || a.name.localeCompare(b.name, undefined, { numeric: true }) || a.index - b.index);
  return new Map(sorted.map((m, i) => [m.index, i]));
}

/** Trainers met together. A place comes up again when stronger trainers there have to wait for a later visit. */
export interface Meeting { place: string; trainers: Trainer[] }
const top = (t: Trainer) => Math.max(...t.party.map((p) => p.level));
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[(a.length - 1) >> 1];

/** Trainers in the order a player meets them: by place, and within one by strength. A place that opens early can hold trainers from
 *  late in the game, across water for example. Levels rise steadily through the story, so those go where the story reaches their level. */
export function trainerOrder(d: RomData, order: Map<number, number>): Meeting[] {
  const gymOf = new Map(d.gyms.flatMap((g) => g.maps.map((m) => [m, g] as const))), leads = new Set(d.gyms.flatMap((g) => g.leaders));
  const home = new Map(d.trainers.map((t) => [t.id, [...t.maps].sort((a, b) => order.get(a)! - order.get(b)!)[0]]));
  const areaAt = new Map<string, number>(); for (const m of d.maps) areaAt.set(m.area, Math.min(areaAt.get(m.area) ?? Infinity, order.get(m.index)!));
  // A team flagged as a rematch at the level of the first battle is only another starter's version of it.
  const firsts = new Map<string, number>(), who = (t: Trainer) => `${t.className} ${t.name} ${home.get(t.id)}`;
  for (const t of d.trainers) if (!t.rematch) firsts.set(who(t), Math.max(firsts.get(who(t)) ?? 0, top(t)));
  const again = (t: Trainer) => t.rematch && Math.abs(top(t) - (firsts.get(who(t)) ?? 0)) > 2;

  interface Group { place: string; at: number; gym: boolean; list: Trainer[] }
  const places = new Map<string, Group>();
  for (const t of d.trainers) if (!again(t)) {
    const map = home.get(t.id)!, area = d.maps[map].area, g = gymOf.get(map), place = g ? g.name : area;
    if (!places.has(place)) places.set(place, { place, at: areaAt.get(area)! + (g ? 0.5 : 0), gym: !!g, list: [] });
    places.get(place)!.list.push(t);
  }
  const finals = new Set(d.bosses.filter((b) => /Elite Four|Champion/.test(b.group)).flatMap((b) => b.fights.flatMap((f) => f.teams.map((t) => t.trainer))));
  // The League's town can be reached early, but its battles wait behind Victory Road.
  for (const p of places.values()) if (p.list.some((t) => finals.has(t.id))) p.at = Math.max(p.at, (areaAt.get('Victory Road') ?? 0) + 0.7);
  // Split each place where its levels jump. A gym is always one visit.
  const groups: Group[] = [];
  for (const p of places.values()) {
    p.list.sort((a, b) => top(a) - top(b));
    let now: Group | undefined;
    for (const t of p.list) { if (!now || (!p.gym && top(t) - top(now.list[now.list.length - 1]) > 3)) groups.push((now = { ...p, list: [] })); now.list.push(t); }
  }
  // The level the story has reached at each place: the usual level there, evened out so that it never falls.
  const blocks: { at: number; levels: number[] }[] = [];
  for (const g of [...new Map(groups.filter((x) => !x.gym).reverse().map((x) => [x.place, x])).values()].sort((a, b) => a.at - b.at)) {
    blocks.push({ at: g.at, levels: g.list.map(top) });
    while (blocks.length > 1 && middle(blocks[blocks.length - 2].levels) > middle(blocks[blocks.length - 1].levels)) { const b = blocks.pop()!; blocks[blocks.length - 1].levels.push(...b.levels); }
  }
  const pace = (at: number) => middle((blocks.filter((b) => b.at <= at).pop() ?? blocks[0])?.levels ?? [0]);
  const when = (g: Group) => {
    const low = g.gym ? middle(g.list.map(top)) : top(g.list[0]), here = pace(g.at);
    // Weak trainers in a place from late in the game are from its opening, where the story passes through once.
    if (top(g.list[g.list.length - 1]) < here / 2) return (blocks.find((b) => middle(b.levels) >= low)?.at ?? g.at) - 0.25;
    if (low <= here + (g.gym ? 6 + here / 2 : Math.max(4, here / 5))) return g.at;
    const next = blocks.find((b) => b.at > g.at && middle(b.levels) >= low);
    return next ? next.at - 0.25 : 1e6 + low;
  };
  const line = groups.map((g) => ({ g, w: when(g) })).sort((a, b) => a.w - b.w || a.g.at - b.g.at).map((x) => x.g);

  // The walkthrough knows when each boss is fought. Keep the bosses that already agree with it and move the others only as far as they must go.
  const step = new Map<number, number>();
  walkthrough(d).stops.flatMap((x) => x.fights).forEach((f, i) => { for (const t of f.fight.teams) if (!step.has(t.trainer)) step.set(t.trainer, i); });
  const stepOf = (g: Group) => Math.min(...g.list.map((t) => step.get(t.id) ?? Infinity));
  const known = line.filter((g) => stepOf(g) < Infinity), best: { sum: number; prev: number }[] = [];
  known.forEach((g, i) => { let prev = -1; for (let j = 0; j < i; j++) if (stepOf(known[j]) <= stepOf(g) && (prev < 0 || best[j].sum > best[prev].sum)) prev = j; best.push({ sum: g.list.length + (prev < 0 ? 0 : best[prev].sum), prev }); });
  const kept = new Set<Group>(); for (let i = best.reduce((m, b, k) => (m < 0 || b.sum > best[m].sum ? k : m), -1); i >= 0; i = best[i].prev) kept.add(known[i]);
  for (const g of known.filter((x) => !kept.has(x)).sort((a, b) => stepOf(a) - stepOf(b))) {
    const at = stepOf(g), rooms = new Set(g.list.filter((t) => step.has(t.id)).map((t) => home.get(t.id))), stay = g.gym ? [] : g.list.filter((t) => !rooms.has(home.get(t.id))), go = { ...g, list: g.list.filter((t) => !stay.includes(t)) };
    const from = line.indexOf(g);
    if (stay.length) line[from] = { ...g, list: stay }; else line.splice(from, 1);
    const next = line.findIndex((x) => kept.has(x) && stepOf(x) > at), before = line.reduce((m, x, i) => (kept.has(x) && stepOf(x) <= at ? i : m), -1);
    line.splice(Math.max(before + 1, Math.min(from, next < 0 ? line.length : next)), 0, go); kept.add(go);
  }

  // Gym leaders come last in their gym, and the Elite Four in the order they are fought.
  const rank = (t: Trainer) => (leads.has(t.id) ? 1e6 : finals.has(t.id) ? 1e6 + (step.get(t.id) ?? 999) * 1000 : gymOf.has(home.get(t.id)!) ? 0 : order.get(home.get(t.id)!)! * 1000) + top(t);
  const out: Meeting[] = [];
  for (const g of line) {
    const last = out[out.length - 1], list = [...g.list].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    if (last?.place === g.place) last.trainers.push(...list); else out.push({ place: g.place, trainers: list });
  }
  const later = d.trainers.filter(again).sort((a, b) => top(a) - top(b) || order.get(home.get(a.id)!)! - order.get(home.get(b.id)!)! || a.id - b.id);
  if (later.length) out.push({ place: 'Rematches', trainers: later });
  return out;
}
