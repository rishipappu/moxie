/** Games built with rh-hideout's pokeemerald-expansion. Layout checked against version 1.10. */
import { baseStats, evYield, sum, type GameTables } from './adapter';
import { evolutionText } from './evolution';
import { compressedSprite, rawSprite } from './gfx';
import { findBytes, findMapGroups, findRegionMap, findText, findWildHeaders } from './locate';
import type { Item, Move, Species, Stats, TmHm, Trainer, TrainerMon } from './model';
import type { Rom } from './rom';
import { calcStats, defaultMoves } from './stats';
import { decodeText, pretty } from './text';

export function findExpansionHeader(rom: Rom): number {
  const [o] = findBytes(rom, [...'RHHEXP'].map((c) => c.charCodeAt(0)), 0x100, 1);
  return o !== undefined && o < 0x1000 ? o : -1;
}

export function expansionTables(rom: Rom, head: number): GameTables {
  const version = `${rom.u8(head + 6)}.${rom.u8(head + 7)}.${rom.u8(head + 8)}`, minor = rom.u8(head + 7);
  const warnings: string[] = [];
  const nMoves = rom.u16(head + 10), nSpecies = rom.u16(head + 12), nAbilities = rom.u16(head + 14), abil = rom.ptr(head + 16), nItems = rom.u16(head + 20);
  const spec = rom.ptr(0x1bc), item = rom.ptr(0x1c8), move = rom.ptr(0x1cc), iconPals = rom.ptr(0x140);
  if (spec < 0 || item < 0 || move < 0 || abil < 0) throw new Error(`This game uses pokeemerald-expansion ${version}, and its data tables are not where that engine normally puts them.`);
  const text = (o: number, n?: number) => pretty(decodeText(rom.bytes, o, n));

  // National dex numbers count up for the first species, which reveals the record size.
  let S = 0, DEX = 0;
  search: for (let s = 0x60; s <= 0x200; s += 4) for (let d = 0x20; d < 0x60; d += 2) {
    let i = 1;
    while (i < 100 && rom.u16(spec + i * s + d) === i) i++;
    if (i === 100) { S = s; DEX = d; break search; }
  }
  if (!S) throw new Error(`This game uses pokeemerald-expansion ${version}, whose Pokémon data layout is not supported yet.`);
  const shift = DEX - 60; // everything after the names moves together if a name length changed
  // The level-up list pointer: four pointers in a row (level-up, teachable, egg, evolutions) of which the first leads to {move, level}.
  const isLearnset = (o: number) => { let n = 0, last = 0; while (o >= 0 && n < 80) { const m = rom.u16(o + n * 4), l = rom.u16(o + n * 4 + 2); if (m === 0xffff) return n > 3; if (!m || m >= nMoves || l > 100 || l < last) return false; last = l; n++; } return false; };
  let LEARN = 0;
  for (let k = DEX + 20; k + 16 <= S && !LEARN; k += 4) if ([1, 4, 7, 25, 133, 150].every((i) => isLearnset(rom.ptr(spec + i * S + k)))) LEARN = k;
  if (!LEARN) throw new Error(`This game uses pokeemerald-expansion ${version}, whose move lists could not be located.`);
  if (minor !== 10) warnings.push(`Built with pokeemerald-expansion ${version}. This reader was checked against 1.10, so look out for odd values.`);

  const stride = (base: number, guess: number, ok: (o: number) => boolean) => [guess, ...Array.from({ length: 60 }, (_, i) => 16 + i * 4)].find((s) => [1, 2, 3, 4, 5, 6, 7, 8].every((i) => ok(base + i * s))) ?? guess;
  const MV = stride(move, 52, (o) => rom.isPtr(o) && rom.isPtr(o + 4) && rom.u8(o + 14) > 0 && rom.u8(o + 14) <= 40);
  const IT = 80, AB = 28;

  const moves: Move[] = [];
  for (let i = 0; i < nMoves; i++) {
    const o = move + i * MV, v = rom.u16(o + 10), w = rom.u16(o + 12), power = v >> 7;
    // Up to three additional effects; the first one's chance is what players call the effect chance.
    const extra = (rom.u32(o + 16) >>> 18) & 3, eff = rom.ptr(o + 36);
    moves.push({ id: i, name: text(rom.ptr(o), 40), type: v & 31, category: (['Physical', 'Special', 'Status'] as const)[(v >> 5) & 3] ?? 'Status', power, accuracy: w & 127, pp: rom.u8(o + 14), priority: (rom.u8(o + 16) << 28) >> 28, chance: extra && eff >= 0 ? rom.u8(eff + 3) : 0, description: decodeText(rom.bytes, rom.ptr(o + 4), 200) });
  }

  const items: Item[] = [], tmhm: TmHm[] = [];
  for (let i = 0; i < nItems; i++) {
    const o = item + i * IT, name = text(o + 20, 20), tm = /^(TM|HM)\d+$/.exec(name), teaches = tm ? rom.u16(o + 4) : 0;
    items.push({ id: i, name, price: rom.u32(o), holdable: rom.u8(o + 62) !== 0, description: decodeText(rom.bytes, rom.ptr(o + 12), 300), teaches: teaches < nMoves ? teaches : 0, isKey: (rom.u8(o + 64) & 3) !== 0 && !tm });
    if (tm && teaches && teaches < nMoves) tmhm.push({ label: name, item: i, move: teaches });
  }
  const abilities = [...Array(nAbilities).keys()].map((i) => ({ id: i, name: text(abil + i * AB, 20), description: decodeText(rom.bytes, rom.ptr(abil + i * AB + 20), 200) }));

  const types = findTypes(rom, rom.u8(spec + S + 6));
  const regionMap = findRegionMap(rom);
  const sectionName = (s: number) => (regionMap < 0 ? '' : text(rom.ptr(regionMap + s * 8 + 4), 40));
  const names = { item: (i: number) => items[i]?.name ?? '?', move: (i: number) => moves[i]?.name ?? '?', type: (i: number) => types[i] ?? '?', species: (i: number) => text(spec + i * S + 44, 13), section: sectionName };

  const tmOf = new Map(tmhm.map((t, i) => [t.move, i]));
  const list = (o: number) => { const out: number[] = []; for (let n = 0; o >= 0 && n < 400; n++) { const v = rom.u16(o + n * 2); if (v === 0xffff) break; if (v && v < nMoves) out.push(v); } return out; };
  // Evolution records are 6 bytes, or 8 in builds that pad them. Bulbasaur has exactly one, then an end marker.
  const evoSize = rom.u16(rom.ptr(spec + S + LEARN + 12) + 6) === 0xffff ? 6 : 8;
  const species: Species[] = [];
  for (let i = 0; i < nSpecies; i++) {
    const o = spec + i * S, stats = baseStats(rom, o), teachable = list(rom.ptr(o + LEARN + 4)), learnset = [];
    for (let l = rom.ptr(o + LEARN), n = 0; l >= 0 && n < 200; n++, l += 4) { const m = rom.u16(l); if (m === 0xffff) break; if (m && m < nMoves) learnset.push({ move: m, level: rom.u16(l + 2) }); }
    const evolutions = [];
    for (let e = rom.ptr(o + LEARN + 12), n = 0; e >= 0 && n < 20; n++, e += evoSize) {
      const method = rom.u16(e), param = rom.u16(e + 2), target = rom.u16(e + 4);
      if (method === 0xffff) break;
      if (method && target && target < nSpecies) evolutions.push({ method, param, target, text: evolutionText('expansion', method, param, names) });
    }
    const [a1, a2, a3] = [rom.u16(o + 24), rom.u16(o + 26), rom.u16(o + 28)], held = [rom.u16(o + 14), rom.u16(o + 16)];
    species.push({
      id: i, name: names.species(i), form: '', dex: rom.u16(o + DEX), types: uniq([rom.u8(o + 6), rom.u8(o + 7)]).filter(Boolean), stats, bst: sum(stats),
      catchRate: rom.u8(o + 8), expYield: rom.u16(o + 10), evYield: evYield(rom.u16(o + 12)), heldCommon: held[0], heldRare: held[1],
      genderRatio: rom.u8(o + 18), eggCycles: rom.u8(o + 19), friendship: rom.u8(o + 20), growth: rom.u8(o + 21), eggGroups: uniq([rom.u8(o + 22), rom.u8(o + 23)]),
      abilities: uniq([a1, a2]).filter(Boolean), hiddenAbility: a3, learnset,
      tms: teachable.filter((m) => tmOf.has(m)).map((m) => tmOf.get(m)!).sort((a, b) => a - b), tutors: teachable.filter((m) => !tmOf.has(m)), eggMoves: list(rom.ptr(o + LEARN + 8)),
      evolutions, evolvesFrom: 0, category: text(o + 31, 13), height: rom.u16(o + DEX + 2) / 10, weight: rom.u16(o + DEX + 4) / 10, description: decodeText(rom.bytes, rom.ptr(o + DEX + 16), 400),
    });
    const f = rom.u32(o + 140 + shift), s = species[i];
    s.form = f & 32 ? 'Mega' : f & 64 ? 'Primal' : f & 128 ? 'Ultra' : f & 256 ? 'Gigantamax' : f & 512 ? 'Tera' : f & 1024 ? 'Alolan' : f & 2048 ? 'Galarian' : f & 4096 ? 'Hisuian' : f & 8192 ? 'Paldean' : f & 16 ? 'Totem' : '';
  }

  const { base: tr, row, mon: MON } = findTrainers(rom, nSpecies, nMoves);
  const classes = findClasses(rom), trainers: (Trainer | null)[] = [];
  if (tr < 0) warnings.push('Trainer data could not be located.');
  for (let id = 0, gap = 0; tr >= 0 && id < 3000 && gap < 40; id++) {
    const o = tr + id * row;
    if (!isTrainer(rom, o, nSpecies, nMoves, MON)) { trainers.push(null); gap++; continue; }
    gap = 0;
    const party = rom.ptr(o + 4), size = rom.u8(o + 32), double = !!(rom.u8(o + 30) & 1), mons: TrainerMon[] = [];
    for (let k = 0; k < size; k++) {
      const m = party + k * MON, sp = rom.u16(m + 20), level = rom.u8(m + 26), iv = rom.u32(m + 8), ev = rom.ptr(m + 4), s = species[sp];
      if (!s) break;
      const g = (n: number) => (iv >>> (n * 5)) & 31, ivs: Stats = [g(0), g(1), g(2), g(4), g(5), g(3)];
      const evs: Stats = ev < 0 ? [0, 0, 0, 0, 0, 0] : [0, 1, 2, 3, 4, 5].map((n) => rom.u8(ev + n)) as Stats;
      const custom = [0, 1, 2, 3].map((n) => rom.u16(m + 12 + n * 2)).filter((x) => x && x < nMoves), misc = rom.u8(m + 29), nature = misc & 31, gender = (misc >> 5) & 3;
      mons.push({ species: sp, level, item: rom.u16(m + 22) < nItems ? rom.u16(m + 22) : 0, moves: custom.length ? custom : defaultMoves(s.learnset, level, true), ability: rom.u16(m + 24) || (s.abilities[0] ?? 0), nature: nature < 25 ? nature : 0, gender: gender === 1 ? '♂' : gender === 2 ? '♀' : '', ivs, evs, stats: calcStats(s.stats, ivs, evs, level, nature < 25 ? nature : 0), nickname: decodeText(rom.bytes, rom.ptr(m), 13), shiny: !!(misc & 128) });
    }
    trainers.push({ id, name: text(o + 19, 11), className: (classes < 0 ? '' : text(classes + rom.u8(o + 16) * 16, 13)).replace(/^PKMN\b/i, 'Pokémon'), pic: rom.u8(o + 18), double, items: [0, 1, 2, 3].map((k) => rom.u16(o + 8 + k * 2)).filter((x) => x && x < nItems), party: mons, maps: [], rematch: false });
  }
  while (trainers.length && !trainers[trainers.length - 1]) trainers.pop();

  const mapGroups = findMapGroups(rom), wild = findWildHeaders(rom, nSpecies, 20, [4, 5, 6]);
  if (mapGroups < 0) warnings.push('Maps could not be located, so locations are missing.');
  if (!wild.length) warnings.push('Wild encounter tables could not be located.');
  const pics = findTrainerPics(rom);

  return {
    title: 'Pokémon Emerald hack', engine: `pokeemerald-expansion ${version}`, dialect: 'expansion', mapFamily: 'emerald', badgeFlag: 0x867, splitByMove: true,
    species, moves, items, abilities, types, tmhm, trainers, mapGroups, wildHeaders: wild.slice(0, 1).map((w) => ({ offset: w.offset, label: '', columns: w.columns })),
    sectionName, stockMaps: false, hiddenItem: (r, o) => ({ item: r.u16(o + 8), quantity: 1 }), trades: findTrades(rom, nSpecies, nItems), pickup: [], warnings,
    art: {
      pokemon: (s, shiny) => { const o = spec + s * S + DEX + 28; return compressedSprite(rom, rom.ptr(o), rom.ptr(o + (shiny ? 12 : 8)), 64); },
      icon: (s) => { const o = spec + s * S; return rawSprite(rom, rom.ptr(o + DEX + 44), rom.ptr(iconPals + (rom.u8(o + 138 + shift) & 7) * 8), 32); },
      trainer: (p) => (pics < 0 ? null : compressedSprite(rom, rom.ptr(pics + p * 32 + 4), rom.ptr(pics + p * 32 + 12), 64)),
      item: (i) => compressedSprite(rom, rom.ptr(item + i * IT + 72), rom.ptr(item + i * IT + 76), 24),
    },
  };
}

const uniq = (a: number[]) => [...new Set(a)];

/** gTypesInfo is found by its names. `grass` (Bulbasaur's first type) fixes where the numbering starts. */
function findTypes(rom: Rom, grass: number): string[] {
  const read = (o: number) => pretty(decodeText(rom.bytes, o, 12));
  for (const o of findText(rom, 'Fighting')) for (let s = 16; s <= 64; s += 4) {
    if (read(o + s) !== 'Flying' || read(o + 2 * s) !== 'Poison') continue;
    for (let lead = 1; lead <= 3; lead++) if (read(o + (grass - lead) * s) === 'Grass') {
      const out: string[] = [];
      for (let i = 0; i < 24; i++) { const n = read(o + (i - lead) * s); if (!n && i > 18) break; out.push(n || '???'); }
      return out;
    }
  }
  return ['???', 'Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', '???', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy', 'Stellar'];
}
/** Classes 0 and 1 share a name and class 2 is Hiker. */
function findClasses(rom: Rom): number {
  for (const w of ['Hiker', 'HIKER']) for (const o of findText(rom, w)) if (rom.u8(o - 16) === rom.u8(o - 32) && rom.u8(o - 15) === rom.u8(o - 31) && rom.u8(o - 14) === rom.u8(o - 30)) return o - 32;
  return -1;
}
function isTrainer(rom: Rom, o: number, nSpecies: number, nMoves: number, mon: number): boolean {
  const size = rom.u8(o + 32), p = rom.ptr(o + 4);
  if (size < 1 || size > 6 || p < 0 || p & 3) return false;
  let n = 0;
  while (n < 11 && rom.u8(o + 19 + n) !== 0xff) n++;
  if (n === 11 || rom.u8(o + 16) > 200) return false;
  for (let k = 0; k < size; k++) {
    const m = p + k * mon, sp = rom.u16(m + 20), lv = rom.u8(m + 26);
    if (!sp || sp >= nSpecies || lv < 1 || lv > 100 || rom.u16(m + 12) >= nMoves || rom.u32(m + 8) >>> 30 || (rom.u32(m + 4) && !rom.isPtr(m + 4)) || (rom.u32(m) && !rom.isPtr(m))) return false;
  }
  return true;
}
/** Hacks change both record sizes and may store several difficulties per trainer, so measure the spacing. */
function findTrainers(rom: Rom, nSpecies: number, nMoves: number): { base: number; row: number; mon: number } {
  let hits: number[] = [], mon = 32;
  for (const size of [32, 36, 40, 28]) {
    const found: number[] = [];
    for (let o = 0; o + 40 < rom.size; o += 4) {
      const s = rom.bytes[o + 32];
      if (s && s <= 6 && (rom.bytes[o + 7] === 8 || rom.bytes[o + 7] === 9) && isTrainer(rom, o, nSpecies, nMoves, size)) found.push(o);
    }
    if (found.length > hits.length) { hits = found; mon = size; }
  }
  const gaps = new Map<number, number>();
  for (let i = 1; i < hits.length; i++) { const g = hits[i] - hits[i - 1]; if (g < 400) gaps.set(g, (gaps.get(g) ?? 0) + 1); }
  const row = [...gaps].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  if (!row) return { base: -1, row: 36, mon };
  // Records in one table share the same remainder. Take the longest stretch without a large hole.
  const lanes = new Map<number, number[]>();
  for (const h of hits) { const k = h % row; if (!lanes.has(k)) lanes.set(k, []); lanes.get(k)!.push(h); }
  const lane = [...lanes.values()].sort((a, b) => b.length - a.length)[0];
  let best = lane[0], bestLen = 0, start = 0;
  for (let i = 1; i <= lane.length; i++) if (i === lane.length || lane[i] - lane[i - 1] > row * 30) { if (i - start > bestLen) { bestLen = i - start; best = lane[start]; } start = i; }
  return { base: best - row, row, mon }; // entry 0 is "no trainer"
}
function findTrainerPics(rom: Rom): number {
  const ok = (o: number, i: number) => rom.isPtr(o + 4) && rom.u16(o + 8) === 0x800 && rom.u16(o + 10) === i && rom.isPtr(o + 12) && rom.u16(o + 16) === i;
  for (let o = 0; o + 640 < rom.size; o += 4) if (rom.bytes[o + 9] === 8 && rom.bytes[o + 8] === 0 && ok(o, 0) && [1, 2, 3, 10].every((i) => ok(o + i * 32, i))) return o;
  return -1;
}
function findTrades(rom: Rom, nSpecies: number, nItems: number): number {
  const ok = (o: number) => {
    const sp = rom.u16(o + 12), want = rom.u16(o + 56);
    if (!sp || sp >= nSpecies || !want || want >= nSpecies || rom.u16(o + 40) >= nItems || rom.u8(o + 54) > 1 || rom.u8(o + 20) > 2 || rom.u8(o) < 0xa1 || rom.u8(o + 43) < 0xa1) return false;
    for (let k = 14; k < 20; k++) if (rom.u8(o + k) > 31) return false;
    return decodeText(rom.bytes, o, 12).length > 1 && decodeText(rom.bytes, o + 43, 11).length > 1;
  };
  for (let o = 0; o + 180 < rom.size; o += 4) if (rom.bytes[o] >= 0xa1 && ok(o) && ok(o + 60) && ok(o + 120)) return o;
  return -1;
}
