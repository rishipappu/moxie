/** Joins maps, scripts, encounters and trainers into gyms, bosses and item locations. */
import type { GameTables, MapLookup } from './adapter';
import { findBerryTrees, isMapHeader } from './locate';
import { buildAtlas } from './atlas';
import { badgeArt, badgeName } from './badges';
import { findLevelCaps, groupBosses, gymType } from './bosses';
import type { BossGroup, EncounterMethod, EncounterTable, GameMap, Gym, ItemSource, RomData, StaticBattle, Trainer } from './model';
import { megaForm, nameForms, readStones } from './forms';
import data from './profiles.json';
import type { Rom } from './rom';
import { mapScriptRoots, noEvents, ScriptWalker, type ScriptEvents } from './scripts';

const STOCK_MAPS = data.maps as unknown as Record<string, Record<string, [string, number, number]>>;
const letters = (s: string) => s.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
const OUTDOOR = new Set([1, 2, 3, 6]); // town, city, route, ocean route
const INDOOR = 8;
/** Unbound's settings, in the order the game numbers them. */
const DIFFICULTIES = ['Difficult', 'Vanilla', 'Expert', 'Insane'];

function homeRegion(maps: GameMap[]) {
  const has = (n: RegExp) => maps.some((m) => n.test(m.area) && m.type === 1 || m.type === 2 && n.test(m.area));
  return has(/^littleroot/i) ? 'Hoenn' : has(/^pallet/i) ? 'Kanto' : has(/^(frozen heights|icicle)|^bellin/i) ? 'Borrius' : has(/^new bark/i) ? 'Johto' : has(/^twinleaf/i) ? 'Sinnoh' : '';
}

interface RawMap extends GameMap { header: number; events: ScriptEvents }

export function buildWorld(rom: Rom, t: GameTables): Omit<RomData, 'code' | 'revision' | 'size'> {
  const { species, items, warnings } = t;
  for (const s of species) for (const e of s.evolutions) if (species[e.target] && !species[e.target].evolvesFrom && !s.evolutions.some((x) => x !== e && x.target === e.target && x.method < e.method)) species[e.target].evolvesFrom = s.id;

  nameForms(species, t.dialect === 'expansion' || t.dialect === 'cfru' ? t.dialect : 'vanilla', rom.ascii(0xac, 4), t.types);
  const stones = t.dialect === 'expansion' ? readStones(rom, species, items) : null;
  const mega = (id: number, item: number) => (!item || !items[item] ? 0 : stones?.has(item) ? stones.get(item)!.find((x) => species[x].name === species[id].name && x !== id) ?? 0 : megaForm(species, id, items[item].name));

  // Maps
  const maps: RawMap[] = [], byKey = new Map<string, number>();
  if (t.mapGroups >= 0) {
    const lookup: MapLookup = t.mapLookup ?? ((g, n) => { const p = rom.ptr(t.mapGroups + g * 4), entry = p + n * 4; return p < 0 || p & 3 ? null : { entry, header: rom.ptr(entry) }; });
    const starts: number[] = [];
    for (let g = 0; g < 128; g++) { const first = lookup(g, 0); if (!first || (t.mapLookup && !isMapHeader(rom, first.header))) break; starts.push(first.entry); }
    const stops = new Set([...starts, t.mapGroups]);
    starts.forEach((p, g) => {
      // Hacks leave holes where they deleted maps, so skip bad entries instead of stopping at them.
      for (let n = 0, bad = 0; n < 256 && bad < 24 && (n === 0 || !stops.has(p + n * 4)); n++) {
        const header = lookup(g, n)?.header ?? -1;
        if (!isMapHeader(rom, header)) { bad++; continue; }
        bad = 0;
        const section = rom.u8(header + 0x14), layout = rom.u16(header + 0x12), area = t.sectionName(section) || 'Unnamed area';
        const stock = STOCK_MAPS[t.mapFamily]?.[`${g}.${n}`];
        const useStock = stock && (t.stockMaps || (stock[1] === section && stock[2] === layout && letters(stock[0]).startsWith(letters(area))));
        byKey.set(`${g}.${n}`, maps.length);
        maps.push({ index: maps.length, group: g, num: n, name: useStock ? stock[0] : '', area, type: rom.u8(header + 0x17), section, header, events: noEvents() });
      }
    });
  }

  // Scripts
  const walker = new ScriptWalker(rom, t.dialect, { species: species.length, items: items.length });
  const sources: ItemSource[] = [], statics: StaticBattle[] = [], trainerMaps = new Map<number, Set<number>>(), warps = new Map<number, number[]>();
  const trees = new Map(findBerryTrees(rom).map((x) => [x.tree, x.berry]));
  const firstBerry = items.findIndex((i) => /^cheri berry$/i.test(i.name));
  const seenSource = new Set<string>();
  const addSource = (s: ItemSource) => { const spot = s.kind === 'gift' || s.kind === 'shop' ? '' : `${s.x},${s.y}`, k = [s.item, s.kind, s.map, spot, s.species, s.note].join(); if (s.item > 0 && s.item < items.length && !seenSource.has(k)) { seenSource.add(k); sources.push(s); } };
  const difficultyOf = new Map<number, Set<string>>();
  const tradeAt = new Map<number, number>();

  for (const m of maps) {
    const ev = rom.ptr(m.header + 4);
    const run = (script: number, x?: number, y?: number, template = 0) => {
      if (script < 0) return;
      const e = noEvents();
      walker.difficulty = 0; walker.difficultyUsed = false;
      walker.walk(script, e, new Set());
      if (walker.difficultyUsed) {
        // The script picks a team by difficulty, so walk it once per setting.
        const teams = [e.trainers.map((x) => x.id)];
        for (let d = 1; d < DIFFICULTIES.length; d++) { walker.difficulty = d; const more = noEvents(); walker.walk(script, more, new Set()); teams.push(more.trainers.map((x) => x.id)); }
        for (const id of new Set(teams.flat())) {
          const when = DIFFICULTIES.filter((_, d) => teams[d].includes(id));
          if (when.length < DIFFICULTIES.length) { difficultyOf.set(id, new Set([...(difficultyOf.get(id) ?? []), ...when])); }
          if (!teams[0].includes(id)) e.trainers.push({ id });
        }
      }
      for (const i of e.items) addSource({ item: i.item || template, kind: i.found ? 'ground' : 'gift', map: m.index, quantity: i.quantity, x, y });
      for (const shop of e.shops) for (const item of shop) addSource({ item, kind: 'shop', map: m.index, x, y });
      for (const [list, kind] of [[e.wild, 'battle'], [e.gifts, 'gift']] as const) for (const w of list) {
        const k = 'egg' in w && w.egg ? 'egg' : kind;
        if (!statics.some((s) => s.map === m.index && s.species === w.species && s.level === w.level && s.kind === k)) statics.push({ species: w.species, level: w.level, item: w.item, map: m.index, kind: k });
        if (w.item) addSource({ item: w.item, kind: 'gift', map: m.index, x, y, note: `Held by ${species[w.species].name}` });
      }
      for (const n of e.trades) if (n < 16) tradeAt.set(n, m.index);
      for (const x of e.trainers) if (!m.events.trainers.some((y) => y.id === x.id)) m.events.trainers.push(x);
      m.events.shops.push(...e.shops); m.events.flags.push(...e.flags); m.events.texts.push(...e.texts);
    };
    if (ev >= 0) {
      const [no, nw, nc, nb] = [0, 1, 2, 3].map((k) => rom.u8(ev + k)), [po, pw, pc, pb] = [4, 8, 12, 16].map((k) => rom.ptr(ev + k));
      for (let i = 0; i < no && po >= 0; i++) {
        const o = po + i * 24, x = rom.s16(o + 4), y = rom.s16(o + 6);
        if (rom.u8(o + 2) === 255) continue; // clone of an object on a neighbouring map
        run(rom.ptr(o + 16), x, y, rom.u16(o + 14));
        const berry = trees.get(rom.u16(o + 14));
        if (berry && firstBerry > 0 && rom.u8(o + 9) === 0x0c && t.mapFamily !== 'frlg') addSource({ item: firstBerry + berry - 1, kind: 'berry', map: m.index, x, y });
      }
      for (let i = 0; i < nc && pc >= 0; i++) run(rom.ptr(pc + i * 16 + 12));
      for (let i = 0; i < nb && pb >= 0; i++) {
        const o = pb + i * 12, kind = rom.u8(o + 5);
        if (kind >= 5 && kind <= 7) { const h = t.hiddenItem(rom, o); addSource({ item: h.item, kind: 'hidden', map: m.index, x: rom.u16(o), y: rom.u16(o + 2), quantity: h.quantity }); }
        else if (kind < 5) run(rom.ptr(o + 8), rom.u16(o), rom.u16(o + 2));
      }
      warps.set(m.index, [...Array(pw >= 0 ? nw : 0).keys()].map((i) => byKey.get(`${rom.u8(pw + i * 8 + 7)}.${rom.u8(pw + i * 8 + 6)}`) ?? -1).filter((x) => x >= 0));
    }
    for (const r of mapScriptRoots(rom, rom.ptr(m.header + 8))) run(r);
    for (const { id } of m.events.trainers) { if (!trainerMaps.has(id)) trainerMaps.set(id, new Set()); trainerMaps.get(id)!.add(m.index); }
  }
  if (walker.unknown > maps.length / 4) warnings.push('Some event scripts use commands this reader does not know, so a few locations may be missing.');

  // Trainers
  const all = t.trainers, located: Trainer[] = [];
  for (const [id, where] of trainerMaps) { const tr = all[id]; if (tr?.party.length) { tr.maps = [...where]; tr.difficulty = DIFFICULTIES.filter((d) => difficultyOf.get(id)?.has(d)).join(', '); located.push(tr); } }
  const signature = (x: Trainer) => `${x.className}|${x.name}`, firsts = new Map(located.map((x) => [signature(x), x]));
  for (const tr of all) if (tr && !tr.maps.length && tr.party.length && firsts.has(signature(tr))) { tr.maps = firsts.get(signature(tr))!.maps; tr.rematch = true; located.push(tr); }
  located.sort((a, b) => a.id - b.id);
  const isLeader = (x: Trainer) => /^(gym )?leader$/i.test(x.className);

  // Gyms: a map where a Leader battle hands out a badge, plus the rooms reachable from it without going outside.
  const gyms: Gym[] = [];
  for (const m of maps) {
    const fights = [...new Set(m.events.trainers.map((x) => x.id))].map((id) => all[id]).filter((x): x is Trainer => !!x?.party.length);
    const badge = m.events.flags.find((f) => f >= t.badgeFlag && f < t.badgeFlag + 8);
    let leaders = fights.filter(isLeader);
    if (!leaders.length) continue;
    if (badge === undefined && (OUTDOOR.has(m.type) || gyms.some((g) => leaders.some((l) => g.leaders.some((x) => all[x]!.name === l.name))))) continue;
    // Some hacks put the leader on an outdoor-type rooftop map. It has few exits, unlike a real town.
    const rooms = [m.index], exits = new Set(warps.get(m.index) ?? []), rooftop = OUTDOOR.has(m.type);
    if (!rooftop || exits.size <= 4) for (let i = 0; i < rooms.length && rooms.length < 12; i++) for (const w of warps.get(rooms[i]) ?? []) if (!rooms.includes(w) && maps[w].section === m.section && !OUTDOOR.has(maps[w].type) && (rooftop || maps[w].type === m.type)) rooms.push(w);
    const inRooms = [...new Set(rooms.flatMap((r) => maps[r].events.trainers.map((x) => x.id)))].map((id) => all[id]).filter((x): x is Trainer => !!x?.party.length);
    leaders = inRooms.filter(isLeader);
    const names = new Set(leaders.map((l) => l.name));
    gyms.push({ badge: badge === undefined ? 0 : badge - t.badgeFlag + 1, badgeName: '', name: `${m.area} Gym`, map: m.index, type: -1, maps: rooms, leaders: leaders.map((l) => l.id), trainers: inRooms.filter((x) => !isLeader(x)).map((x) => x.id), rematches: located.filter((x) => x.rematch && isLeader(x) && names.has(x.name)).map((x) => x.id) });
  }
  // Drop duplicate rooms (hacks copy gym maps for cutscenes) and arenas where known leaders only fight again.
  for (let i = gyms.length - 1; i >= 0; i--) {
    const g = gyms[i], twin = gyms.find((x, k) => k !== i && g.badge && x.badge === g.badge && g.leaders.some((l) => x.leaders.includes(l)) && (x.trainers.length > g.trainers.length || (x.trainers.length === g.trainers.length && k < i)));
    const named = (l: number) => all[l]!.name;
    if (twin || (!g.badge && g.leaders.every((l) => gyms.some((x) => x.badge && x.leaders.some((y) => named(y) === named(l)))))) gyms.splice(i, 1);
  }
  for (const g of gyms) if (g.badge) g.badgeName = badgeName(rom, maps[g.map].events.texts) || badgeName(rom, g.maps.flatMap((m) => maps[m].events.texts)) || `Badge ${g.badge}`;
  for (const g of gyms) g.type = gymType(g, (id) => all[id], species, t.types);
  const top = (g: Gym) => Math.max(...g.leaders.flatMap((l) => all[l]!.party.map((p) => p.level)));
  gyms.sort((a, b) => (a.badge || 99) - (b.badge || 99) || top(a) - top(b));

  // Bosses
  const groupOf = (x: Trainer): BossGroup | null => {
    const c = x.className;
    if (isLeader(x)) return 'Gym Leaders';
    if (/elite (four|4)/i.test(c)) return 'Elite Four';
    if (/champion/i.test(c)) return 'Champion';
    if (/rival/i.test(c)) return 'Rivals';
    if (/\b(boss|admin|commander|executive)\b|(magma|aqua|rocket|shadow) leader|leader$/i.test(c)) return 'Villain bosses';
    if (/^pok[eé]mon trainer|^trainer$/i.test(c)) return /^(brendan|may|wally|gary|blue|terry)$/i.test(x.name) ? 'Rivals' : 'Notable trainers';
    return null;
  };
  const order: BossGroup[] = ['Gym Leaders', 'Elite Four', 'Champion', 'Rivals', 'Villain bosses', 'Notable trainers'];
  const levelCaps = t.dialect === 'expansion' ? findLevelCaps(rom, t.badgeFlag, (f) => maps.findIndex((m) => m.events.flags.includes(f))) : [];
  const bosses = groupBosses(located.flatMap((trainer) => { const group = groupOf(trainer); return group ? [{ group, trainer }] : []; }), order, maps, species, t.types, gyms, levelCaps);

  // Encounters
  const encounters: EncounterTable[] = [], LAND = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1], WATER = [60, 30, 5, 4, 1];
  type Column = [EncounterMethod, number, number[]][];
  const GRASS: Column = [['Grass / cave', 0, LAND]], SURF: Column = [['Surfing', 0, WATER]], ROCKS: Column = [['Rock Smash', 0, WATER]];
  const RODS: Column = [['Old Rod', 0, [70, 30]], ['Good Rod', 2, [60, 20, 20]], ['Super Rod', 5, [40, 40, 15, 4, 1]]];
  // One hack engine gives the Old Rod a third slot. Its odds are in code, not data, so they stay unknown (0).
  const RODS11: Column = [['Old Rod', 0, [0, 0, 0]], ['Good Rod', 3, [60, 20, 20]], ['Super Rod', 6, [40, 40, 15, 4, 1]]];
  for (const { offset, label, columns = 4 } of t.wildHeaders) {
    const size = 4 + columns * 4, rows: number[] = [];
    for (let o = offset; rows.length < 1000 && rom.u8(o) !== 0xff; o += size) rows.push(o);
    // With extra columns, tell them apart by how many slots their entries hold.
    const layout: (Column | null)[] = columns === 4 ? [GRASS, SURF, ROCKS, RODS] : [...Array(columns).keys()].map((c) => {
      const tally = new Map<number, number>();
      for (const o of rows) { const info = rom.ptr(o + 4 + c * 4), n = (info - rom.ptr(info + 4)) / 4; if (info >= 0) tally.set(n, (tally.get(n) ?? 0) + 1); }
      const n = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0];
      return n === 12 ? GRASS : n === 10 ? RODS : n === 11 ? RODS11 : n === 5 ? (c === 1 ? SURF : ROCKS) : null;
    });
    const count = new Map<number, number>();
    for (const o of rows) {
      const map = byKey.get(`${rom.u8(o)}.${rom.u8(o + 1)}`);
      if (map === undefined) continue;
      const variant = (count.get(map) ?? 0) + 1; count.set(map, variant);
      layout.forEach((column, c) => {
        const info = rom.ptr(o + 4 + c * 4), list = info < 0 ? -1 : rom.ptr(info + 4);
        if (list < 0 || !rom.u8(info)) return;
        for (const [method, from, chances] of column ?? []) {
          const slots = chances.map((chance, i) => { const s = list + (from + i) * 4, a = rom.u8(s), b = rom.u8(s + 1); return { species: rom.u16(s + 2), min: Math.min(a, b), max: Math.max(a, b), chance }; });
          const real = slots.filter((s) => s.species > 0 && s.species < species.length);
          if (real.length) encounters.push({ map, variant, time: label, method, rate: rom.u8(info), slots: real });
        }
      });
    }
    for (const e of encounters) if (e.time === label && count.get(e.map) === 1) e.variant = 0;
  }

  // What wild Pokémon carry
  const wild = new Set(encounters.flatMap((e) => e.slots.map((s) => s.species)));
  for (const s of species) {
    if (!wild.has(s.id) && !statics.some((x) => x.species === s.id && x.kind === 'battle')) continue;
    if (s.heldCommon && s.heldCommon === s.heldRare) addSource({ item: s.heldCommon, kind: 'wild', map: -1, species: s.id, chance: 100 });
    else { if (s.heldCommon) addSource({ item: s.heldCommon, kind: 'wild', map: -1, species: s.id, chance: 50 }); if (s.heldRare) addSource({ item: s.heldRare, kind: 'wild', map: -1, species: s.id, chance: 5 }); }
  }
  for (const [n, map] of tradeAt) {
    const o = t.trades + n * 60, give = rom.u16(o + 12), want = rom.u16(o + 56), item = rom.u16(o + 40);
    if (t.trades < 0 || !species[give]?.bst || !species[want]?.bst) continue;
    statics.push({ species: give, level: 0, item, map, kind: 'trade', wants: want });
    if (item) addSource({ item, kind: 'trade', map, note: `Held by the ${species[give].name} you get for ${species[want].name}` });
  }
  for (const p of t.pickup) addSource({ item: p.item, kind: 'pickup', map: -1, chance: p.chance || undefined, note: p.note });

  // Map names for hacks: say what a place is when we can tell, otherwise number it.
  const perArea = new Map<string, number>();
  for (const m of maps) if (!m.name) perArea.set(m.area, (perArea.get(m.area) ?? 0) + 1);
  for (const m of maps) {
    if (m.name) continue;
    if (OUTDOOR.has(m.type) || perArea.get(m.area) === 1) { m.name = m.area; continue; }
    const gym = gyms.find((g) => g.maps.includes(m.index));
    m.name = `${m.area}, ${gym ? 'Gym' : m.events.shops.length && m.type === INDOOR ? 'shop' : m.type === INDOOR ? 'building' : 'part'} ${m.group}.${m.num}`;
  }

  return {
    title: t.title, engine: t.engine, splitByMove: t.splitByMove, species, moves: t.moves, items, abilities: t.abilities, types: t.types, tmhm: t.tmhm,
    atlas: buildAtlas(rom, maps, /^BP[RG]/.test(rom.ascii(0xac, 4)) || t.dialect === 'cfru', homeRegion(maps)),
    maps: maps.map(({ header: _h, events: _e, ...m }) => m), encounters, trainers: located, gyms, bosses, levelCaps, statics, itemSources: sources, mega, warnings, art: { ...t.art, badge: badgeArt(rom, t.mapFamily, t.dialect === 'cfru') },
  };
}
