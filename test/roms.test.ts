/** Checks against real games. No ROM ships with the code: put your own files in a folder and run
 *  ROM_DIR=/path npm test. Expected names: emerald.gba, firered.gba, imperium.gba, unbound.gba. */
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { expect } from 'expect';
import { parseRom, type RomData } from '../src/core';
import { walkthrough } from '../src/guides';
import { buildDex } from '../src/ui/dex';
import { storyOrder, trainerOrder } from '../src/guides/order';

const cases = [
  { file: 'emerald', first: ['Route 101', 'Route 103', 'Route 102', 'Petalburg City'], badges: 'Stone Knuckle Dynamo Heat Balance Feather Mind Rain', region: 'Hoenn', types: 'Rock Fighting Electric Fire Normal Flying Psychic Water', caps: [15, 19, 24, 29, 31, 33, 42, 46], leaders: ['Roxanne', 'Brawly', 'Wattson', 'Flannery', 'Norman', 'Winona', 'Tate&Liza', 'Juan'], species: 412, encounters: 300 },
  { file: 'firered', first: ['Pallet Town', 'Route 1', 'Viridian City', 'Route 22'], badges: 'Boulder Cascade Thunder Rainbow Soul Marsh Volcano Earth', region: 'Kanto', types: 'Rock Water Electric Grass Poison Psychic Fire Ground', caps: [14, 21, 24, 29, 43, 43, 47, 50], leaders: ['Brock', 'Misty', 'Lt. Surge', 'Erika', 'Koga', 'Sabrina', 'Blaine', 'Giovanni'], species: 412, encounters: 300 },
  { file: 'imperium', first: ['Route 101', 'Route 103', 'Route 102', 'Petalburg City'], badges: 'Stone Knuckle Dynamo Heat Balance Feather Mind Rain', region: 'Hoenn', types: 'Rock Fighting Electric Fire Normal Flying Psychic Fairy', caps: [15, 25, 34, 47, 59, 68, 76, 82], leaders: ['Roxanne', 'Brawly', 'Wattson', 'Flannery', 'Norman', 'Winona', 'Tate', 'Juan'], species: 1536, encounters: 300 },
  { file: 'unbound', first: ['Route 1', 'Icicle Cave', 'Route 2', 'Dresco Town'], badges: 'Leaf Vision Wings Fall Battery Ring Swamp Time', region: 'Borrius', types: 'Grass Dark Flying Normal Electric Fighting Water Bug', caps: null, leaders: ['Mirskle', 'Véga', 'Alice', 'Mel', 'Galavan', 'Big Mo', 'Tessy', 'Benjamin'], species: 1294, encounters: 400 },
];
for (const c of cases) {
  const path = `${process.env.ROM_DIR}/${c.file}.gba`;
  describe(c.file, { skip: !process.env.ROM_DIR || !existsSync(path) }, () => {
    let d: RomData;
    const load = () => (d ??= parseRom(new Uint8Array(readFileSync(path))));
    it('finds all eight gyms in badge order', () => { load(); expect(d.gyms.map((g) => g.badge)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); expect(d.gyms.map((g) => d.trainers.find((t) => t.id === g.leaders[0])!.name)).toEqual(c.leaders); });
    it('names and draws every badge', () => { load(); expect(d.gyms.map((g) => g.badgeName)).toEqual(c.badges.split(' ').map((x) => `${x} Badge`)); for (const g of d.gyms) { const b = d.art.badge(g.badge)!; expect(b.width).toBe(c.file === 'unbound' ? 32 : 16); expect(b.rgba.some(Boolean)).toBe(true); } });
    it('lists areas in story order', () => {
      load(); const order = storyOrder(d), wild = new Set(d.encounters.map((e) => e.map));
      const areas = [...new Set(d.maps.filter((m) => wild.has(m.index)).sort((a, b) => order.get(a.index)! - order.get(b.index)!).map((m) => m.area))];
      expect(order.size).toBe(d.maps.length); expect(areas.slice(0, 4)).toEqual(c.first); expect(areas.indexOf('Victory Road')).toBeGreaterThan(areas.length / 2);
    });
    it('lists every trainer once, in the order they are met', () => {
      load(); const met = trainerOrder(d, storyOrder(d)).flatMap((m) => m.trainers), at = new Map(met.map((t, i) => [t.id, i]));
      expect(met.length).toBe(d.trainers.length); expect(at.size).toBe(met.length);
      const leaders = walkthrough(d).stops.flatMap((s) => s.fights).filter((f) => f.boss.group === 'Gym Leaders').map((f) => Math.min(...f.fight.teams.map((t) => at.get(t.trainer)!)));
      expect(new Set(leaders).size).toBeGreaterThan(6); expect(leaders).toEqual([...leaders].sort((a, b) => a - b));
    });
    it('reads the big tables', () => { load(); expect(d.species.length).toBe(c.species); expect(d.encounters.length).toBeGreaterThan(c.encounters); expect(d.species[1].name).toBe('Bulbasaur'); expect(d.species[1].bst).toBe(318); });
    it('has no dangling references', () => {
      load();
      for (const s of d.species) { for (const l of s.learnset) expect(d.moves[l.move]).toBeDefined(); for (const e of s.evolutions) expect(d.species[e.target].bst).toBeGreaterThan(0); }
      for (const t of d.trainers) for (const p of t.party) { expect(d.species[p.species]).toBeDefined(); expect(p.level).toBeGreaterThan(0); expect(p.level).toBeLessThanOrEqual(100); for (const m of p.moves) expect(d.moves[m]).toBeDefined(); }
      for (const s of d.itemSources) expect(d.items[s.item]).toBeDefined();
    });
    it('knows gym types and level caps', () => {
      load(); expect(d.gyms.map((g) => d.types[g.type]).join(' ')).toBe(c.types);
      const caps = d.gyms.map((g) => d.bosses.find((b) => b.fights.some((f) => f.teams.some((t) => t.trainer === g.leaders[0])))!.fights[0].cap);
      if (c.caps) expect(caps).toEqual(c.caps); else expect(caps.every((n, i) => !i || n > caps[i - 1])).toBe(true);
    });
    it('caps each gym at its highest level Pokémon', () => {
      load(); const by = new Map(d.trainers.map((t) => [t.id, t])), top = (id: number) => Math.max(...by.get(id)!.party.map((p) => p.level));
      for (const g of d.gyms) for (const b of d.bosses.filter((x) => x.fights[0].teams.some((t) => g.leaders.includes(t.trainer)))) for (const t of b.fights[0].teams) { expect(t.cap).toBe(top(t.trainer)); expect(Math.max(...g.trainers.map(top))).toBeLessThanOrEqual(t.cap); }
    });
    it('draws the region map', () => {
      load(); const r = d.atlas.regions[0]; expect(r.name).toBe(c.region); expect(r.places.length).toBeGreaterThan(30);
      for (const p of r.places.slice(0, 5)) expect(d.atlas.picture(p.map, 4)!.width).toBe(p.width * 4);
    });
    it('has a walkthrough whose fights are in the ROM', () => { load(); const w = walkthrough(d); expect(w.stops.length).toBeGreaterThan(15); expect(w.stops.filter((s) => s.cap).length).toBeGreaterThan(8); });
    it('names forms and pairs mega stones', () => {
      load(); if (c.species < 1000) return;
      const megas = d.trainers.flatMap((t) => t.party).filter((p) => d.mega(p.species, p.item)); expect(megas.length).toBeGreaterThan(5);
      for (const p of megas) expect(d.species[d.mega(p.species, p.item)].form).toMatch(/Mega|Primal|Ultra/);
    });
    it('limits moves to ones a Pokémon can learn', () => {
      const x = buildDex(new Uint8Array(readFileSync(path))), can = (mon: string) => { const set = x.learnable(x.listed.find((s) => s.name === mon)!.id); return new Set([...set].map((m) => x.moves[m].name)); };
      const lizard = can('Charizard'); expect(lizard.has('Flamethrower')).toBe(true); expect(lizard.has('Surf')).toBe(false); expect(lizard.size).toBeLessThan(150);
      expect([...can('Ditto')]).toEqual(['Transform']);
      expect(can('Scizor').has('Quick Attack')).toBe(true); // known from its days as a Scyther
    });
    it('draws the spot an item is found', () => {
      load(); const s = d.itemSources.find((y) => y.kind === 'ground' && d.atlas.size(y.map)![0] >= 11 && d.atlas.size(y.map)![1] >= 7)!, whole = d.atlas.picture(s.map, 16)!, cut = { x: 2, y: 0, width: 9, height: 7 }, part = d.atlas.picture(s.map, 16, cut)!;
      expect([part.width, part.height]).toEqual([144, 112]);
      for (const [px, py] of [[0, 0], [143, 111], [70, 40]]) expect([...part.rgba.slice((py * 144 + px) * 4, (py * 144 + px) * 4 + 3)]).toEqual([...whole.rgba.slice((py * whole.width + px + 32) * 4, (py * whole.width + px + 32) * 4 + 3)]);
      expect(d.itemSources.filter((y) => y.kind === 'shop').every((y) => y.x !== undefined)).toBe(true);
    });
    it('decodes artwork', () => { load(); for (const id of [1, 25, 150]) { expect(d.art.pokemon(id)).not.toBeNull(); expect(d.art.icon(id)).not.toBeNull(); } });
  });
}
