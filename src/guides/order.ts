/** The order a player first reaches each area, for lists that follow the story. Side areas sit where they first open up. */
import type { RomData } from '../core';
import { pickGuide } from './index';

const flat = (s: string) => s.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();

const HOENN = `Littleroot Town, Route 101, Oldale Town, Route 103, Route 102, Petalburg City, Route 104, Petalburg Woods, Rustboro City, Route 116, Rusturf Tunnel, Route 115,
Route 105, Route 106, Dewford Town, Granite Cave, Route 107, Route 108, Route 109, Slateport City, Trick House, Route 110, Mauville City, Route 117, Verdanturf Town, Route 111, Route 112, Fiery Path, Route 113, Fallarbor Town, Route 114, Meteor Falls,
Mt. Chimney, Jagged Pass, Lavaridge Town, Hot House, Mirage Tower, Desert Ruins, Abandoned Ship, New Mauville, Route 118, Route 119, Fortree City, Scorched Slab, Route 120, Route 121, Safari Zone, Route 122, Mt. Pyre, Route 123, Lilycove City, Magma Hideout, Aqua Hideout,
Route 124, Mossdeep City, Route 125, Shoal Cave, Underwater, Route 126, Route 127, Route 128, Seafloor Cavern, Sootopolis City, Cave of Origin, Route 129, Route 130, Route 131, Pacifidlog Town, Sky Pillar, Route 132, Route 133, Route 134, Island Cave, Ancient Tomb,
Ever Grande City, Victory Road, Desert Underpass, Battle Frontier, Artisan Cave, Altering Cave, Marine Cave, Terra Cave, Trainer Hill, Southern Island, Navel Rock`;
const KANTO = `Pallet Town, Route 1, Viridian City, Route 22, Route 2, Viridian Forest, Pewter City, Route 3, Mt. Moon, Route 4, Cerulean City, Route 24, Route 25, Route 5, Underground Path, Route 6, Vermilion City, S.S. Anne, Route 11, Diglett’s Cave,
Route 9, Route 10, Rock Tunnel, Lavender Town, Route 8, Route 7, Celadon City, Rocket Hideout, Pokémon Tower, Saffron City, Silph Co., Route 12, Route 13, Route 14, Route 15, Route 16, Route 17, Route 18, Fuchsia City, Safari Zone, Power Plant,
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
