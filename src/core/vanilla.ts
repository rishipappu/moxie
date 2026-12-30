/** Ruby, Sapphire, Emerald, FireRed, LeafGreen, and binary hacks of them (including CFRU/DPE hacks). */
import { baseStats, evYield, sum, type GameTables, type MapLookup } from './adapter';
import { evolutionText } from './evolution';
import { compressedSprite, lz77, rawSprite } from './gfx';
import { countMapGroups, findBytes, findMapGroups, isMapHeader, findWildHeaders } from './locate';
import type { Item, Move, Species, Stats, TmHm, Trainer, TrainerMon } from './model';
import data from './profiles.json';
import type { Rom } from './rom';
import { calcStats, defaultMoves } from './stats';
import { decodeText, pretty } from './text';
import { Thumb } from './thumb';

type Profile = { family: 'emerald' | 'frlg' | 'rs'; tables: Record<string, number[]> };
const PROFILES = data.profiles as unknown as Record<string, Profile>;
const TITLES: Record<string, string> = { BPEE: 'Pokémon Emerald', BPRE: 'Pokémon FireRed', BPGE: 'Pokémon LeafGreen', AXVE: 'Pokémon Ruby', AXPE: 'Pokémon Sapphire' };
export const isKnownCode = (code: string) => code in TITLES;

export function vanillaTables(rom: Rom, code: string, revision: number): GameTables {
  const profile = PROFILES[code + revision] ?? PROFILES[code + 0];
  const fam = profile.family, stock = profile.tables, warnings: string[] = [];
  const text = (o: number, n?: number) => pretty(decodeText(rom.bytes, o, n));

  // Hacks move tables and patch the pointers to them. Ask the places that point at each table.
  const at: Record<string, number> = {};
  for (const [key, [home, ...refs]] of Object.entries(stock)) {
    const votes = new Map<number, number>();
    for (const r of refs) { const p = rom.ptr(r); if (p > 0x200) votes.set(p, (votes.get(p) ?? 0) + 1); }
    const [best] = [...votes].sort((a, b) => b[1] - a[1]);
    at[key] = best?.[0] ?? home;
  }
  const mapLookup = fam === 'frlg' && countMapGroups(rom, at.mapGroups) < 10 ? patchedMapLookup(rom) : undefined;
  if (countMapGroups(rom, at.mapGroups) < 10) at.mapGroups = countMapGroups(rom, stock.mapGroups[0]) >= 10 ? stock.mapGroups[0] : findMapGroups(rom);
  const moved = (k: string) => at[k] !== stock[k]?.[0];

  // CFRU stores a pointer in place of a name that is too long for its slot.
  const slotText = (q: number, n: number) => { const hi = rom.u8(q + 3); return cfru && (hi === 8 || hi === 9) && rom.ptr(q) >= 0 && rom.u8(q) !== 0xff ? text(rom.ptr(q), 40) : text(q, n); };

  // Species
  const cfru = fam === 'frlg' && moved('learnsets') && packedLearnsets(rom, at.learnsets);
  let nSpecies = 412;
  if (moved('speciesInfo') || moved('frontPics')) { nSpecies = 0; while (nSpecies < 4000 && rom.u16(at.frontPics + nSpecies * 8 + 6) === nSpecies && rom.isPtr(at.frontPics + nSpecies * 8)) nSpecies++; if (nSpecies < 412) nSpecies = 412; }
  const expanded = nSpecies > 440;
  if (!expanded && nSpecies > 412) nSpecies = 412;

  // Moves
  const nameLen = 13;
  let nMoves = 355;
  if (moved('moves')) {
    const ok = (i: number) => { const o = at.moves + i * 12; return rom.u8(o + 2) < 32 && rom.u8(o + 3) <= 101 && rom.u8(o + 4) > 0 && rom.u8(o + 4) <= 64 && terminated(rom, at.moveNames + i * nameLen, nameLen); };
    while (nMoves < 2000 && ok(nMoves)) nMoves++;
  }
  let splitByMove = false;
  for (let i = 1; i < 355; i++) if (rom.u8(at.moves + i * 12 + 10)) splitByMove = true;
  const moves: Move[] = [];
  for (let i = 0; i < nMoves; i++) {
    const o = at.moves + i * 12, power = rom.u8(o + 1), type = rom.u8(o + 2);
    const category = splitByMove ? (['Physical', 'Special', 'Status'] as const)[rom.u8(o + 10)] ?? 'Status' : power === 0 ? 'Status' : type < 9 ? 'Physical' : 'Special';
    moves.push({ id: i, name: text(at.moveNames + i * nameLen, nameLen), type, category, power, accuracy: rom.u8(o + 3), pp: rom.u8(o + 4), chance: rom.u8(o + 5), priority: rom.s8(o + 7), description: i ? decodeText(rom.bytes, rom.ptr(at.moveDescriptions + (i - 1) * 4), 200) : '' });
  }

  // Items
  let nItems = { emerald: 377, frlg: 375, rs: 349 }[fam];
  if (moved('items')) while (nItems < 3000 && terminated(rom, at.items + nItems * 44, 14) && rom.u8(at.items + nItems * 44 + 26) <= 8 && (rom.u32(at.items + nItems * 44 + 20) === 0 || rom.isPtr(at.items + nItems * 44 + 20))) nItems++;
  const keyPocket = fam === 'frlg' ? 2 : 5;
  const items: Item[] = [];
  for (let i = 0; i < nItems; i++) {
    const o = at.items + i * 44;
    items.push({ id: i, name: slotText(o, 14), price: rom.u16(o + 16), holdable: rom.u8(o + 18) !== 0, description: decodeText(rom.bytes, rom.ptr(o + 20), 300), teaches: 0, isKey: rom.u8(o + 26) === keyPocket });
  }

  // TMs and HMs. The move table lists every TM and then every HM (which starts with Cut, Fly, Surf).
  let nTm = 50;
  while (nTm < 250 && !(rom.u16(at.tmhmMoves + nTm * 2) === 15 && rom.u16(at.tmhmMoves + nTm * 2 + 2) === 19 && rom.u16(at.tmhmMoves + nTm * 2 + 4) === 57)) nTm++;
  if (nTm === 250) nTm = 50;
  const tmhm: TmHm[] = [];
  for (let i = 0; i < nTm + 8; i++) tmhm.push({ label: i < nTm ? `TM${String(i + 1).padStart(2, '0')}` : `HM${String(i - nTm + 1).padStart(2, '0')}`, item: 0, move: rom.u16(at.tmhmMoves + i * 2) });
  for (const it of items) {
    const m = /^(TM|HM)(\d+)$/.exec(it.name);
    const t = m && tmhm[m[1] === 'TM' ? +m[2] - 1 : nTm + +m[2] - 1];
    if (t && !t.item) { t.item = it.id; it.teaches = t.move; }
  }

  // Abilities
  const abLen = [13, 17].find((s) => [...Array(70).keys()].every((i) => terminated(rom, at.abilityNames + i * s, s) && (!i || rom.u8(at.abilityNames + i * s) >= 0xbb))) ?? 13;
  const nAbilities = abLen === 17 ? 255 : 78;
  const abilities = [...Array(nAbilities).keys()].map((i) => ({ id: i, name: text(at.abilityNames + i * abLen, abLen), description: decodeText(rom.bytes, rom.ptr(at.abilityDescriptions + i * 4), 200) }));

  // Evolutions
  let evos = 5;
  if (moved('evolutions')) evos = [5, 6, 7, 8, 10, 12, 16].find((n) => [1, 4, 7].every((s) => rom.u16(at.evolutions + s * n * 8 + 4) === s + 1)) ?? 5;

  // Learnable-move bitfields widen when a hack adds TMs or tutors.
  const tmBytes = moved('tmhmLearnsets') && nTm > 56 ? Math.ceil((nTm + 8) / 32) * 4 : 8;
  const hasTutors = !!stock.tutorMoves;
  let tutorBytes = fam === 'emerald' ? 4 : 2, nTutors = fam === 'emerald' ? 30 : 15;
  if (hasTutors && moved('tutorLearnsets') && expanded) {
    const family = (s: number) => { let d = 0; for (const a of [1, 2, 4, 5, 7, 8, 16, 17, 43, 60, 63, 66, 74, 92]) for (let k = 0; k < s; k++) d += bits(rom.u8(at.tutorLearnsets + a * s + k) ^ rom.u8(at.tutorLearnsets + (a + 1) * s + k)); return d / s; };
    tutorBytes = [2, 4, 8, 12, 16, 20, 24].sort((a, b) => family(a) - family(b))[0];
    nTutors = 0;
    while (nTutors < tutorBytes * 8 && rom.u16(at.tutorMoves + nTutors * 2) > 0 && rom.u16(at.tutorMoves + nTutors * 2) < nMoves) nTutors++;
  }
  const eggs = eggMoveMap(rom, at.eggMoves, nSpecies, nMoves);

  const names = {
    item: (i: number) => items[i]?.name ?? '?', move: (i: number) => moves[i]?.name ?? '?', type: (i: number) => types[i] ?? '?',
    species: (i: number) => text(at.speciesNames + i * 11, 11), section: (i: number) => sectionName(i),
  };
  let nTypes = 18;
  if (expanded) for (let i = 1; i < nMoves; i++) nTypes = Math.max(nTypes, Math.min(24, moves[i].type + 1));
  const types = [...Array(nTypes).keys()].map((i) => typeName(text(at.typeNames + i * 7, 7)));

  const dexSize = fam === 'emerald' ? 32 : 36;
  const species: Species[] = [];
  for (let i = 0; i < nSpecies; i++) {
    const o = at.speciesInfo + i * 28, stats = baseStats(rom, o), dex = i ? rom.u16(at.natDex + (i - 1) * 2) : 0;
    const entry = at.dexEntries + dex * dexSize;
    const page2 = fam === 'rs' ? decodeText(rom.bytes, rom.ptr(entry + 20), 300) : '';
    const flags = (table: number, stride: number, count: number) => { const out: number[] = []; for (let k = 0; k < count; k++) if ((rom.u8(table + i * stride + (k >> 3)) >> (k & 7)) & 1) out.push(k); return out; };
    const evolutions = [];
    for (let k = 0; k < evos; k++) {
      const e = at.evolutions + (i * evos + k) * 8, method = rom.u16(e), param = rom.u16(e + 2), target = rom.u16(e + 4);
      if (method && target && target < nSpecies) evolutions.push({ method, param, target, text: evolutionText(cfru ? 'cfru' : 'vanilla', method, param, names) });
    }
    const a1 = rom.u8(o + 22), a2 = rom.u8(o + 23);
    species.push({
      id: i, name: names.species(i), form: '', dex, types: uniq([rom.u8(o + 6), rom.u8(o + 7)]), stats, bst: sum(stats),
      catchRate: rom.u8(o + 8), expYield: rom.u8(o + 9), evYield: evYield(rom.u16(o + 10)), heldCommon: rom.u16(o + 12), heldRare: rom.u16(o + 14),
      genderRatio: rom.u8(o + 16), eggCycles: rom.u8(o + 17), friendship: rom.u8(o + 18), growth: rom.u8(o + 19), eggGroups: uniq([rom.u8(o + 20), rom.u8(o + 21)]),
      abilities: uniq([a1, a2]).filter(Boolean), hiddenAbility: cfru ? rom.u8(o + 26) : 0,
      learnset: learnset(rom, rom.ptr(at.learnsets + i * 4), cfru, nMoves),
      tms: flags(at.tmhmLearnsets, tmBytes, tmhm.length), tutors: hasTutors ? uniq(flags(at.tutorLearnsets, tutorBytes, nTutors).map((k) => rom.u16(at.tutorMoves + k * 2))) : [],
      eggMoves: eggs.get(i) ?? [], evolutions, evolvesFrom: 0,
      category: dex ? text(entry, 12) : '', height: rom.u16(entry + 12) / 10, weight: rom.u16(entry + 14) / 10,
      description: dex ? [decodeText(rom.bytes, rom.ptr(entry + 16), 400), page2].filter(Boolean).join(' ') : '',
    });
  }

  // Trainers
  const className = (c: number) => slotText(at.trainerClassNames + c * 13, 13);
  const spreads = cfru ? findSpreads(rom) : -1;
  let nTrainers = { emerald: 855, frlg: 743, rs: 694 }[fam];
  if (moved('trainers') || expanded) while (nTrainers < 4000 && isTrainer(rom, at.trainers + nTrainers * 40, nSpecies)) nTrainers++;
  const trainers: (Trainer | null)[] = [];
  for (let id = 0; id < nTrainers; id++) {
    const o = at.trainers + id * 40, size = rom.u8(o + 32), party = rom.ptr(o + 36);
    if (!id || party < 0 || !size || size > 6) { trainers.push(null); continue; }
    const flags = rom.u8(o) & 3, custom = !!(flags & 1), held = !!(flags & 2), stride = custom ? 16 : 8;
    const double = rom.u8(o + 24) !== 0, female = rom.u8(o + 2) & 0x80;
    let hash = 0;
    const mons: TrainerMon[] = [];
    for (let k = 0; k < size; k++) {
      const m = party + k * stride, ivByte = rom.u16(m), level = rom.u8(m + 2), sp = rom.u16(m + 4);
      if (sp >= nSpecies) break;
      if (!level || !species[sp].bst) continue; // blank slot left in by a hack
      for (let q = o + 4; q < o + 16 && rom.u8(q) !== 0xff; q++) hash += rom.u8(q);
      for (let q = at.speciesNames + sp * 11, n = 0; n < 11 && rom.u8(q) !== 0xff; q++, n++) hash += rom.u8(q);
      const low = double ? 0x80 : female ? 0x78 : 0x88, s = species[sp], base = s.stats;
      let nature = ((hash * 256 + low) >>> 0) % 25, ivs = Array(6).fill(Math.floor(((ivByte & 0xff) * 31) / 255)) as Stats, evs: Stats = [0, 0, 0, 0, 0, 0], ability = s.abilities[0] ?? 0;
      if (cfru) {
        // CFRU ignores the stored IVs and uses the value as an index into a table of EV spreads.
        nature = -1; ability = 0; ivs = [-1, -1, -1, -1, -1, -1];
        const e = spreads + (ivByte & 0xff) * 10;
        if (spreads >= 0 && ivByte & 0xff) {
          nature = rom.u8(e); const iv = rom.u8(e + 1) || -1; ivs = [iv, iv, iv, iv, iv, iv];
          evs = [rom.u8(e + 2), rom.u8(e + 3), rom.u8(e + 4), rom.u8(e + 6), rom.u8(e + 7), rom.u8(e + 5)];
          const slot = rom.u8(e + 9); ability = slot === 0 ? s.hiddenAbility || (s.abilities[0] ?? 0) : slot === 1 ? s.abilities[0] ?? 0 : slot === 2 ? s.abilities[1] ?? s.abilities[0] ?? 0 : 0;
        }
      }
      const list = custom ? [0, 1, 2, 3].map((j) => rom.u16(m + (held ? 8 : 6) + j * 2)).filter((x) => x && x < nMoves) : defaultMoves(s.learnset, level);
      const g = s.genderRatio;
      mons.push({ species: sp, level, item: held ? rom.u16(m + 6) : 0, moves: list, ability, nature, gender: g === 255 || cfru ? '' : g === 254 || (g !== 0 && g > low) ? '♀' : '♂', ivs, evs, stats: calcStats(base, ivs.map((x) => (x < 0 ? 31 : x)) as Stats, evs, level, Math.max(0, nature)), nickname: '', shiny: false });
    }
    trainers.push({ id, name: text(o + 4, 12), className: className(rom.u8(o + 1)).replace(/^PKMN\b/i, 'Pokémon'), pic: rom.u8(o + 3), double, items: [0, 1, 2, 3].map((k) => rom.u16(o + 16 + k * 2)).filter((x) => x && x < nItems), party: mons, maps: [], rematch: false });
  }
  if (cfru) warnings.push('This hack can scale trainer levels to your team. The levels shown are the ones stored in the ROM.');
  if (cfru) warnings.push('Trainer Pokémon marked “varies” get their nature, ability or IVs from the game at battle time. Their stats assume 31 IVs and a neutral nature.');

  // Wild encounters, plus the extra time-of-day tables that CFRU hacks add.
  const wildHeaders = [{ offset: at.wildHeaders, label: '' }];
  if (cfru) {
    const extra = findWildHeaders(rom, nSpecies, 2).filter((h) => h.offset !== at.wildHeaders && h.offset > 0x800000);
    const refs = extra.map((h) => ({ ...h, ref: findBytes(rom, le(h.offset + 0x08000000), 0x800000, 4) })).filter((h) => h.ref.length);
    const near = refs.flatMap((h) => h.ref.map((r) => ({ offset: h.offset, r }))).sort((a, b) => a.r - b.r);
    // The lookup code loads night, morning, then evening, so their addresses sit side by side.
    const i = near.findIndex((h, k) => near[k + 2] && near[k + 2].r - h.r <= 24 && new Set([h.offset, near[k + 1].offset, near[k + 2].offset]).size === 3);
    if (i >= 0) ['Night', 'Morning', 'Evening'].forEach((label, k) => wildHeaders.push({ offset: near[i + k].offset, label }));
    else if (near[0]) wildHeaders.push({ offset: near[0].offset, label: 'Night' });
  }

  const sectionName = (s: number) => text(rom.ptr(fam === 'frlg' ? at.regionMap + (s - 0x58) * 4 : at.regionMap + s * 8 + 4), 40);

  const pickup: GameTables['pickup'] = [];
  if (!expanded && fam === 'emerald' && !moved('pickup')) {
    for (let i = 0; i < 18; i++) pickup.push({ item: rom.u16(at.pickup + i * 2), chance: 0, note: 'Pickup ability, common' });
    for (let i = 0; i < 11; i++) pickup.push({ item: rom.u16(at.rarePickup + i * 2), chance: 1, note: 'Pickup ability, 1% at higher levels' });
  } else if (!expanded) {
    for (let i = 0, last = 0; i < 20; i++) {
      const upTo = fam === 'frlg' ? rom.u8(at.pickup + i * 4 + 2) : rom.u16(at.pickup + i * 4 + 2);
      if (upTo <= last || upTo > 100) break;
      pickup.push({ item: rom.u16(at.pickup + i * 4), chance: upTo - last, note: 'Pickup ability' }); last = upTo;
    }
  }

  // Item icons: Ruby and Sapphire have none. Hacks may relocate the table without a stock reference.
  let icons = at.itemIcons ?? -1;
  if (icons >= 0 && (moved('itemIcons') || moved('items')) && !lz77(rom, rom.ptr(icons + 8), 0x1000)) {
    const sig = [...rom.bytes.subarray(stock.itemIcons[0] + 13 * 8, stock.itemIcons[0] + 14 * 8)];
    icons = findBytes(rom, sig, 0x800000).map((o) => o - 13 * 8).find((o) => lz77(rom, rom.ptr(o + 8), 0x1000)) ?? stock.itemIcons[0];
  }

  if (moved('speciesInfo') || moved('trainers') || moved('moves')) warnings.unshift('This looks like a modified ROM. Tables were followed to their new locations.');
  return {
    title: expanded || moved('speciesInfo') ? `${TITLES[code]} hack` : TITLES[code], engine: cfru ? 'FireRed with the CFRU engine' : TITLES[code], dialect: cfru ? 'cfru' : fam, mapFamily: fam,
    badgeFlag: { emerald: 0x867, frlg: 0x820, rs: 0x807 }[fam], splitByMove, species, moves, items, abilities, types, tmhm, trainers,
    mapGroups: at.mapGroups, mapLookup, wildHeaders, sectionName, stockMaps: !moved('mapGroups') && !expanded,
    hiddenItem: (r, o) => (fam === 'frlg' ? { item: r.u16(o + 8), quantity: r.u8(o + 11) & 0x7f || 1 } : { item: r.u16(o + 8), quantity: 1 }),
    trades: at.trades, pickup, warnings,
    art: {
      pokemon: (s, shiny) => compressedSprite(rom, rom.ptr(at.frontPics + s * 8), rom.ptr((shiny ? at.shinyPalettes : at.monPalettes) + s * 8), 64),
      icon: (s) => rawSprite(rom, rom.ptr(at.monIcons + s * 4), rom.ptr(at.monIconPalettes + rom.u8(at.monIconPalIdx + s) * 8), 32),
      trainer: (p) => compressedSprite(rom, rom.ptr(at.trainerPics + p * 8), rom.ptr(at.trainerPalettes + p * 8), 64),
      item: (i) => (icons < 0 ? null : compressedSprite(rom, rom.ptr(icons + i * 8), rom.ptr(icons + i * 8 + 4), 24)),
    },
  };
}

const le = (v: number) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
const uniq = (a: number[]) => [...new Set(a)];
const bits = (v: number) => { let n = 0; for (; v; v >>= 1) n += v & 1; return n; };
const TYPE_FIX: Record<string, string> = { Fight: 'Fighting', Electr: 'Electric', Psychc: 'Psychic' };
const typeName = (s: string) => TYPE_FIX[s] ?? s;

function terminated(rom: Rom, o: number, n: number) { for (let i = 1; i < n; i++) if (rom.u8(o + i) === 0xff) return true; return false; }

function packedLearnsets(rom: Rom, table: number): boolean {
  // CFRU stores {u16 move, u8 level}. Bulbasaur's list must start at level 1 or lower and never go down.
  let good = 0;
  for (const s of [1, 4, 7, 25, 150]) {
    const o = rom.ptr(table + s * 4);
    let last = 0, n = 0;
    while (o >= 0 && n < 60 && rom.u8(o + n * 3 + 2) !== 0xff && rom.u8(o + n * 3 + 2) >= last && rom.u8(o + n * 3 + 2) <= 100 && rom.u16(o + n * 3) < 2000) { last = rom.u8(o + n * 3 + 2); n++; }
    if (n > 4 && rom.u8(o + n * 3 + 2) === 0xff) good++;
  }
  return good >= 4;
}
function learnset(rom: Rom, o: number, packed: boolean, nMoves: number) {
  const out: { level: number; move: number }[] = [];
  for (let n = 0; o >= 0 && n < 200; n++) {
    let level: number, move: number;
    if (packed) { move = rom.u16(o + n * 3); level = rom.u8(o + n * 3 + 2); if (level === 0xff) break; }
    else { const v = rom.u16(o + n * 2); if (v === 0xffff) break; move = v & 0x1ff; level = v >> 9; }
    if (move && move < nMoves) out.push({ level, move });
  }
  return out;
}
function eggMoveMap(rom: Rom, o: number, nSpecies: number, nMoves: number) {
  const map = new Map<number, number[]>();
  let cur: number[] | null = null;
  for (let n = 0; n < 30000; n++) {
    const v = rom.u16(o + n * 2);
    if (v === 0xffff) break;
    if (v > 20000) { cur = []; if (v - 20000 < nSpecies) map.set(v - 20000, cur); } else if (cur && v < nMoves) cur.push(v);
  }
  return map;
}
function isTrainer(rom: Rom, o: number, nSpecies: number) {
  const n = rom.u8(o + 32), p = rom.ptr(o + 36);
  return rom.u8(o) <= 3 && n >= 1 && n <= 6 && p >= 0 && terminated(rom, o + 4, 12) && rom.u16(p + 4) > 0 && rom.u16(p + 4) < nSpecies && rom.u8(p + 2) <= 100;
}
/** Some hacks replace the function that turns (group, number) into a map header. Run it to list the maps. */
function patchedMapLookup(rom: Rom): MapLookup | undefined {
  const lookup: MapLookup = (group, num) => {
    const cpu = new Thumb(rom, new Map());
    return cpu.call(0x08055238, 2000, [group, num]) ? { entry: cpu.lastWord - 0x08000000, header: cpu.r0 - 0x08000000 } : null;
  };
  let good = 0;
  for (let g = 0; g < 40; g++) if (isMapHeader(rom, lookup(g, 0)?.header ?? -1)) good++;
  return good >= 30 ? lookup : undefined;
}
/** Find CFRU's trainer EV spread table: {nature, IVs, 6 EVs, ball, ability}, starting with an empty row. */
function findSpreads(rom: Rom): number {
  const b = rom.bytes;
  let best = -1, bestScore = 0;
  for (let o = 0x800000; o + 400 < b.length; o++) {
    if (b[o] || b[o + 1] || b[o + 8] || b[o + 9] || b[o + 11] > 31 || b[o + 10] > 24 || b[o + 21] > 31 || b[o + 20] > 24) continue;
    if (b[o + 2] || b[o + 3] || b[o + 4] || b[o + 5] || b[o + 6] || b[o + 7]) continue;
    let full = 0, n = 1;
    for (; n < 256; n++) {
      const e = o + n * 10, t = b[e + 2] + b[e + 3] + b[e + 4] + b[e + 5] + b[e + 6] + b[e + 7];
      if (b[e] > 24 || b[e + 1] > 31 || b[e + 9] > 4 || t > 512) break;
      if (t >= 500) full++;
    }
    if (full > bestScore) { bestScore = full; best = o; }
  }
  return bestScore >= 8 ? best : -1;
}
