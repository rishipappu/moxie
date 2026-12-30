/** Walks event script bytecode to find trainers, items, shops and scripted Pokémon on each map. */
import type { Rom } from './rom';
import { Thumb, type Hook } from './thumb';

// Argument bytes for each script command. 0x5C (trainerbattle) is variable and handled separately.
const COMMON = [0,0,0,0,4,4,5,5,1,1,2,2,0,0,1,5,2,5,5,5,2,8,4,4,4,4,4,2,2,5,5,5,8,4,4,4,4,2,4,0,2,2,2,2,4,0,0,2,0,2,0,3,2,0,2,1,1,7,7,7,2,7,7,7,7,7,4,0,4,4,4,4,2,4,4,2,2,2,2,6,8,2,4,2,4,2,4,6,4,4,0,3,0,0,0,0,2,2,2,6,2,3,0,4,0,0,0,0,0,0,2,4,5,5,4,4,4,4,0,1,4,14,2,4,2,3,1,3,3,3,3,3,3,5,4,4,4,2,3,0,0,0,0,2,5,5,5,3,2,3,2,1,2,2,1,4,2,3,2,2,0,4,8,0,2,0,1,2,5,4,8,2,4,4,0,4,4,7,0,2,2,2,5,0,4,4,4,5,5,4,4,5,2,2,2,1,7,0];
const TAILS = {
  rs: [0],
  emerald: [3,0,0,0,0,0,0,2,2,0,0,7,3,2,0,2,0,7,0,0,0,4,1,3,3,4,7,3,5],
  frlg: [3,1,4,0,0,0,5,2,2,0,2,7,3,4,5,0],
  expansion: [3,0,0,0,0,0,0,2,2,0,0,7,3,2,0,2,0,7,0,0,0,4,1,3,3,4,7,3,5,15,6,0],
};
export type ScriptDialect = keyof typeof TAILS | 'cfru';

export interface ScriptEvents {
  trainers: { id: number }[];
  items: { item: number; quantity: number; found: boolean }[];
  shops: number[][];
  wild: { species: number; level: number; item: number }[];
  gifts: { species: number; level: number; item: number; egg: boolean }[];
  flags: number[];
  trades: number[];
  /** Offsets of the messages shown. */
  texts: number[];
}
export const noEvents = (): ScriptEvents => ({ trainers: [], items: [], shops: [], wild: [], gifts: [], flags: [], trades: [], texts: [] });

type Vars = Record<number, number>;
const SPECIAL = [0x8000, 0x8001, 0x8002, 0x8003, 0x8004, 0x8005, 0x8006, 0x8007, 0x8008, 0x8009, 0x800a, 0x800b, 0x800d];
const FRLG_SPECIAL_VARS = 0x15fd0c, DIFFICULTY_VAR = 0x50df;

export class ScriptWalker {
  private len: number[];
  private createMon = new Map<number, number>();
  /** Script paths abandoned because a byte was not a known command. */
  unknown = 0;
  /** Chosen difficulty while walking, and whether anything asked for it. */
  difficulty = 0;
  difficultyUsed = false;
  private nativeCache = new Map<string, Vars>();
  constructor(private rom: Rom, private dialect: ScriptDialect, private limits: { species: number; items: number }) {
    this.len = COMMON.concat(TAILS[dialect === 'cfru' ? 'frlg' : dialect]);
    // Unbound swaps four unused FireRed commands for its own, which take no arguments.
    if (dialect === 'cfru') for (const op of [0x81, 0x8a, 0xb1, 0xb2]) if (rom.u32(0x15f9b4 + op * 4) >= 0x08800000) this.len[op] = 0;
    if (dialect === 'expansion') { this.len[0xb6] = 10; this.len[0x79] = 0; this.len[0xaa] = 9; }
  }

  walk(start: number, out: ScriptEvents, seen: Set<number>) {
    const stack: { at: number; vars: Vars }[] = [{ at: start, vars: {} }];
    while (stack.length) {
      const { at, vars } = stack.pop()!;
      this.run(at, vars, out, seen, stack);
    }
  }

  private run(pc: number, vars: Vars, out: ScriptEvents, seen: Set<number>, stack: { at: number; vars: Vars }[]) {
    const r = this.rom;
    const val = (v: number) => (v < 0x4000 ? v : vars[v] ?? -1);
    const branch = (o: number) => { const t = r.ptr(o); if (t >= 0 && !seen.has(t)) stack.push({ at: t, vars: { ...vars } }); };
    let copied = -1;
    for (let steps = 0; steps < 4000; steps++) {
      if (pc < 0 || pc >= r.size || seen.has(pc)) return;
      seen.add(pc);
      const op = r.u8(pc), a = pc + 1;
      if (op === 0x5c) { pc = this.trainerBattle(a, val, out, branch); if (pc < 0) return; continue; }
      const len = this.len[op];
      if (len === undefined) { this.unknown++; return; }
      let next = a + len;
      switch (op) {
        case 0x02: case 0x03: case 0x08: case 0x0c: case 0x0d: case 0x24: case 0x5e: case 0x5f: return;
        case 0x04: branch(a); break;
        case 0x05: { const t = r.ptr(a); if (t < 0) return; next = t; break; }
        case 0x06: case 0x07: branch(a + 1); break;
        case 0xb9: case 0xba: case 0xbb: case 0xbc: return; // relocatable mystery-event scripts
        case 0x0f: if (r.ptr(a + 1) >= 0) out.texts.push(r.ptr(a + 1)); break;
        case 0x67: if (r.ptr(a) >= 0) out.texts.push(r.ptr(a)); break;
        case 0x16: vars[r.u16(a)] = r.u16(a + 2); break;
        case 0x19: { const s = r.u16(a + 2); if (vars[s] !== undefined) vars[r.u16(a)] = vars[s]; else delete vars[r.u16(a)];
          if (r.u16(a) === 0x8004 && s === 0x8008) copied = steps; break; }
        case 0x1a: { const v = val(r.u16(a + 2)); if (v >= 0) vars[r.u16(a)] = v; else delete vars[r.u16(a)]; break; }
        case 0x26: if (copied === steps - 1 && vars[0x8004] !== undefined) out.trades.push(vars[0x8004]); break;
        case 0x23: if (this.dialect === 'cfru') Object.assign(vars, this.cfruNative(r.u32(a), vars)); next = this.native(a, val, out); break;
        case 0x09: { const std = r.u8(a);
          // Item 0 means the item is stored on the map object itself, as newer engines do for item balls.
          if (std === 1 && this.dialect === 'expansion' && vars[0x8000] === undefined) out.items.push({ item: 0, quantity: 1, found: true });
          else if (std === 0 || std === 1) this.item(vars[0x8000] ?? -1, vars[0x8001] ?? 1, std === 1, out); break; }
        case 0x44: this.item(val(r.u16(a)), val(r.u16(a + 2)), false, out); break;
        case 0x29: out.flags.push(r.u16(a)); break;
        case 0x86: this.shop(r.ptr(a), out); break;
        case 0xb6: this.mon(out.wild, val(r.u16(a)), r.u8(a + 2), r.u16(a + 3));
          if (len === 10 && r.u16(a + 5)) this.mon(out.wild, val(r.u16(a + 5)), r.u8(a + 7), r.u16(a + 8)); break;
        case 0x79: if (len) this.mon(out.gifts, val(r.u16(a)), r.u8(a + 2), r.u16(a + 3)); break;
        case 0x7a: this.mon(out.gifts, val(r.u16(a)), 5, 0, true); break;
      }
      pc = next;
    }
  }

  private mon(list: any[], species: number, level: number, item: number, egg = false) {
    if (species > 0 && species < this.limits.species && level > 0 && level <= 100) list.push({ species, level, item: item < this.limits.items ? item : 0, egg });
  }
  private item(item: number, quantity: number, found: boolean, out: ScriptEvents) {
    if (item > 0 && item < this.limits.items) out.items.push({ item, quantity: quantity > 0 && quantity < 1000 ? quantity : 1, found });
  }
  private shop(o: number, out: ScriptEvents) {
    const list: number[] = [];
    for (; o >= 0 && list.length < 100; o += 2) { const v = this.rom.u16(o); if (!v) break; if (v >= this.limits.items) return; list.push(v); }
    if (list.length) out.shops.push(list);
  }

  private trainerBattle(a: number, val: (v: number) => number, out: ScriptEvents, branch: (o: number) => void): number {
    const r = this.rom, type = r.u8(a), add = (raw: number) => { const id = val(raw); if (id > 0 && id < 0x2000) out.trainers.push({ id }); };
    if (this.dialect === 'cfru' && type >= 10) {
      if (type > 16) { this.unknown++; return -1; }
      add(r.u16(a + 1));
      if (type === 10) { add(r.u16(a + 3)); return a + 19; }
      if (type === 11 || type === 16) { add(r.u16(a + 3)); return a + 33; }
      if (type === 12) return a + 13;
      return a + 5 + 4 * [2, 3, 1][type - 13];
    }
    if (this.dialect === 'expansion' && type === 13) { add(r.u16(a + 1)); add(r.u16(a + 7)); return a + 13; }
    const pointers = [2, 3, 3, 1, 3, 2, 4, 3, 4, 2, 2, 2, 2][type];
    if (pointers === undefined) { this.unknown++; return -1; }
    add(r.u16(a + 1));
    for (let i = 0; i < 3 && i < pointers; i++) if (r.ptr(a + 5 + i * 4) >= 0 && type !== 9) out.texts.push(r.ptr(a + 5 + i * 4));
    if (type === 1 || type === 2) branch(a + 5 + 8);
    if (type === 6 || type === 8) branch(a + 5 + 12);
    return a + 5 + pointers * 4;
  }

  /** CFRU hacks often pick a trainer in machine code, so run the function and read back the script variables. */
  private cfruNative(fn: number, vars: Vars): Vars {
    if (fn < 0x08800000 || !(fn & 1)) return {};
    const inputs = SPECIAL.map((v) => vars[v] ?? 0), key = [fn, this.difficulty, ...inputs].join();
    const known = this.nativeCache.get(key);
    if (known) { if (known[-1]) this.difficultyUsed = true; return known; }
    const slot = (v: number) => this.rom.u32(FRLG_SPECIAL_VARS + (v - 0x8000) * 4), result: Vars = {};
    let asked = false;
    const varGet: Hook = ([v]) => { v &= 0xffff; if (v === DIFFICULTY_VAR) { asked = true; return this.difficulty; } return v >= 0x8000 && v < 0x8014 ? cpu.read16(slot(v)) : v < 0x4000 ? v : 0; };
    const cpu = new Thumb(this.rom, new Map<number, Hook>([[0x0806e568, varGet], [0x0806e6d0, () => 0]]));
    SPECIAL.forEach((v, i) => cpu.write16(slot(v), inputs[i]));
    if (cpu.call(fn)) SPECIAL.forEach((v, i) => { const x = cpu.read16(slot(v)); if (x !== inputs[i]) result[v] = x; });
    if (asked) { result[-1] = 1; this.difficultyUsed = true; }
    this.nativeCache.set(key, result);
    return result;
  }

  /** callnative may be followed by inline arguments. Only the "give a Pokémon" helper matters here. */
  private native(a: number, val: (v: number) => number, out: ScriptEvents): number {
    const r = this.rom, fn = r.u32(a), p = a + 4;
    if (this.dialect !== 'expansion') return p;
    const side = r.u8(p), slot = r.u8(p + 1), species = r.u16(p + 2), level = r.u16(p + 4), flags = r.u32(p + 6);
    const looksRight = side <= 1 && slot <= 6 && flags < 1 << 24 && level > 0 && (level <= 100 || level >= 0x4000) &&
      ((species > 0 && species < this.limits.species) || (species >= 0x4000 && species < 0x8100));
    if (looksRight) {
      this.createMon.set(fn, (this.createMon.get(fn) ?? 0) + 1);
      const item = flags & 1 ? r.u16(p + 10) : 0;
      this.mon(side === 0 ? out.gifts : out.wild, val(species), val(level), item);
      let bits = 0;
      for (let f = flags; f; f >>>= 1) bits += f & 1;
      return p + 10 + bits * 2;
    }
    return this.resync(p);
  }
  /** Pick the shortest inline-argument length after which the bytecode decodes cleanly. */
  private resync(p: number): number {
    for (const skip of [0, 2, 3, 4, 1, 6, 8, 12]) if (this.plausible(p + skip)) return p + skip;
    return p;
  }
  private plausible(pc: number): boolean {
    const r = this.rom, pointerAt: Record<number, number> = { 0x04: 0, 0x05: 0, 0x06: 1, 0x07: 1, 0x0f: 1, 0x67: 0, 0x4f: 2, 0x23: 0 };
    for (let i = 0; i < 5; i++) {
      const op = r.u8(pc);
      if (op === 0x02 || op === 0x03) return true;
      if (op <= 0x01 || this.len[op] === undefined) return false;
      if (pointerAt[op] !== undefined && r.u32(pc + 1 + pointerAt[op]) !== 0 && !r.isPtr(pc + 1 + pointerAt[op])) return false;
      if (op === 0x05 || op === 0x5c) return true;
      pc += 1 + this.len[op];
    }
    return true;
  }
}

/** Script entry points listed in a map header's script table. */
export function mapScriptRoots(rom: Rom, o: number): number[] {
  const roots: number[] = [];
  for (let i = 0; o >= 0 && i < 12; i++, o += 5) {
    const type = rom.u8(o);
    if (type === 0 || type > 8) break;
    const p = rom.ptr(o + 1);
    if (p < 0) continue;
    if (type === 2 || type === 4) { for (let q = p, n = 0; rom.u16(q) !== 0 && n < 32; q += 8, n++) { const s = rom.ptr(q + 4); if (s >= 0) roots.push(s); } }
    else roots.push(p);
  }
  return roots;
}
