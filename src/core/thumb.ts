/**
 * A very small Thumb (ARM7) interpreter. Some hacks pick a trainer in machine code, for example
 * "gym leader 3 on the chosen difficulty". Running that function is the reliable way to learn the answer.
 */
import type { Rom } from './rom';

export type Hook = (args: number[]) => number;
const BASE = 0x08000000, STOP = 0x0fffff00;

export class Thumb {
  /** What the last finished call returned. */
  r0 = 0;
  /** Last ROM word loaded, which for a table lookup is the table entry. */
  lastWord = 0;
  private mem = new Map<number, number>();
  constructor(private rom: Rom, private hooks: Map<number, Hook>) {}

  read8(a: number): number { a >>>= 0; return a >= BASE && a < BASE + this.rom.size ? this.rom.u8(a - BASE) : this.mem.get(a) ?? 0; }
  read16(a: number) { return this.read8(a) | (this.read8(a + 1) << 8); }
  read32(a: number) { if (a >= BASE) this.lastWord = a; return (this.read16(a) | (this.read16(a + 2) << 16)) >>> 0; }
  write8(a: number, v: number) { a >>>= 0; if (a >= 0x02000000 && a < 0x08000000) this.mem.set(a, v & 255); }
  write16(a: number, v: number) { this.write8(a, v); this.write8(a + 1, v >> 8); }
  write32(a: number, v: number) { this.write16(a, v & 0xffff); this.write16(a + 2, v >>> 16); }

  /** Runs a function until it returns. False means it used something unsupported or ran too long. */
  call(address: number, limit = 6000, args: number[] = []): boolean {
    const r = new Array<number>(16).fill(0);
    args.forEach((x, i) => { r[i] = x; });
    let n = false, z = false, c = false, v = false;
    r[13] = 0x03007e00; r[14] = STOP | 1;
    let pc = address & ~1;
    const nz = (x: number) => { x >>>= 0; n = x > 0x7fffffff; z = x === 0; return x; };
    const add = (a: number, b: number, carry = 0) => { a >>>= 0; b >>>= 0; const s = a + b + carry, x = s >>> 0; c = s > 0xffffffff; v = ((~(a ^ b) & (a ^ x)) >>> 31) === 1; return nz(x); };
    const sub = (a: number, b: number, carry = 1) => add(a, ~b, carry);
    const shift = (op: number, x: number, s: number) => {
      x >>>= 0;
      if (s === 0) return nz(x);
      if (op === 0) { c = s <= 32 && ((s === 32 ? x : x >>> (32 - s)) & 1) === 1; return nz(s > 31 ? 0 : x << s); }
      if (op === 1) { c = s <= 32 && ((x >>> (s - 1)) & 1) === 1; return nz(s > 31 ? 0 : x >>> s); }
      if (op === 2) { const k = Math.min(s, 32); c = ((k === 32 ? x >>> 31 : x >> (k - 1)) & 1) === 1; return nz(k === 32 ? x >> 31 : x >> k); }
      s &= 31; if (s) x = ((x >>> s) | (x << (32 - s))) >>> 0; c = x >>> 31 === 1; return nz(x);
    };
    const cond = (k: number) => [z, !z, c, !c, n, !n, v, !v, c && !z, !c || z, n === v, n !== v, !z && n === v, z || n !== v][k];

    for (let steps = 0; steps < limit; steps++) {
      if (pc === STOP) { this.r0 = r[0] >>> 0; return true; }
      const hook = this.hooks.get(pc);
      if (hook) { r[0] = hook(r.slice(0, 4)) >>> 0; pc = r[14] & ~1; continue; }
      if (pc < BASE || pc >= BASE + this.rom.size) return false;
      const op = this.read16(pc), next = pc + 2, lo = op & 7, mid = (op >> 3) & 7, hi = (op >> 6) & 7, imm8 = op & 255, reg8 = (op >> 8) & 7;
      r[15] = pc + 4;
      pc = next;
      switch (op >> 12) {
        case 0: case 1: {
          const kind = (op >> 11) & 3, imm = (op >> 6) & 31;
          if (kind < 3) r[lo] = shift(kind, r[mid], imm || (kind ? 32 : 0));
          else { const b = op & 0x400 ? hi : r[hi]; r[lo] = op & 0x200 ? sub(r[mid], b) : add(r[mid], b); }
          break;
        }
        case 2: if (op & 0x800) sub(r[reg8], imm8); else r[reg8] = nz(imm8); break;
        case 3: r[reg8] = op & 0x800 ? sub(r[reg8], imm8) : add(r[reg8], imm8); break;
        case 4: {
          if (op & 0x800) { r[reg8] = this.read32((r[15] & ~3) + imm8 * 4); break; }
          if (op & 0x400) {
            const rd = lo | ((op >> 4) & 8), rs = (op >> 3) & 15, what = (op >> 8) & 3;
            if (what === 0) { r[rd] = (r[rd] + r[rs]) >>> 0; if (rd === 15) pc = r[15] & ~1; }
            else if (what === 1) sub(r[rd], r[rs]);
            else if (what === 2) { r[rd] = r[rs]; if (rd === 15) pc = r[15] & ~1; }
            else { const to = r[rs]; if (op & 0x80) r[14] = next | 1; if (!(to & 1)) return false; pc = to & ~1; }
            break;
          }
          const a = r[lo], b = r[mid];
          switch ((op >> 6) & 15) {
            case 0: r[lo] = nz(a & b); break;
            case 1: r[lo] = nz(a ^ b); break;
            case 2: r[lo] = shift(0, a, b & 255); break;
            case 3: r[lo] = shift(1, a, b & 255); break;
            case 4: r[lo] = shift(2, a, b & 255); break;
            case 5: r[lo] = add(a, b, c ? 1 : 0); break;
            case 6: r[lo] = sub(a, b, c ? 1 : 0); break;
            case 7: r[lo] = shift(3, a, b & 255); break;
            case 8: nz(a & b); break;
            case 9: r[lo] = sub(0, b); break;
            case 10: sub(a, b); break;
            case 11: add(a, b); break;
            case 12: r[lo] = nz(a | b); break;
            case 13: r[lo] = nz(Math.imul(a, b)); break;
            case 14: r[lo] = nz(a & ~b); break;
            case 15: r[lo] = nz(~b); break;
          }
          break;
        }
        case 5: {
          const a = r[mid] + r[hi];
          switch ((op >> 9) & 7) {
            case 0: this.write32(a, r[lo]); break;
            case 1: this.write16(a, r[lo]); break;
            case 2: this.write8(a, r[lo]); break;
            case 3: r[lo] = ((this.read8(a) << 24) >> 24) >>> 0; break;
            case 4: r[lo] = this.read32(a); break;
            case 5: r[lo] = this.read16(a); break;
            case 6: r[lo] = this.read8(a); break;
            case 7: r[lo] = ((this.read16(a) << 16) >> 16) >>> 0; break;
          }
          break;
        }
        case 6: case 7: case 8: {
          const imm = (op >> 6) & 31, load = op & 0x800;
          if (op >> 12 === 6) { const a = r[mid] + imm * 4; if (load) r[lo] = this.read32(a); else this.write32(a, r[lo]); }
          else if (op >> 12 === 7) { const a = r[mid] + imm; if (load) r[lo] = this.read8(a); else this.write8(a, r[lo]); }
          else { const a = r[mid] + imm * 2; if (load) r[lo] = this.read16(a); else this.write16(a, r[lo]); }
          break;
        }
        case 9: { const a = r[13] + imm8 * 4; if (op & 0x800) r[reg8] = this.read32(a); else this.write32(a, r[reg8]); break; }
        case 10: r[reg8] = op & 0x800 ? r[13] + imm8 * 4 : (r[15] & ~3) + imm8 * 4; break;
        case 11: {
          if ((op & 0xf00) === 0) r[13] += (op & 0x80 ? -4 : 4) * (op & 0x7f);
          else if ((op & 0x600) === 0x400) {
            if (op & 0x800) { for (let k = 0; k < 8; k++) if (op & (1 << k)) { r[k] = this.read32(r[13]); r[13] += 4; } if (op & 0x100) { pc = this.read32(r[13]) & ~1; r[13] += 4; } }
            else { if (op & 0x100) { r[13] -= 4; this.write32(r[13], r[14]); } for (let k = 7; k >= 0; k--) if (op & (1 << k)) { r[13] -= 4; this.write32(r[13], r[k]); } }
          } else return false;
          break;
        }
        case 12: { let a = r[reg8]; for (let k = 0; k < 8; k++) if (op & (1 << k)) { if (op & 0x800) r[k] = this.read32(a); else this.write32(a, r[k]); a += 4; } if (!(op & 0x800 && op & (1 << reg8))) r[reg8] = a; break; }
        case 13: { const k = (op >> 8) & 15; if (k > 13) return false; if (cond(k)) pc = r[15] + ((op << 24) >> 23); break; }
        case 14: if (op & 0x800) return false; pc = r[15] + ((op << 21) >> 20); break;
        default: {
          if (op & 0x800) return false;
          const low = this.read16(next); if (low >> 11 !== 31) return false;
          r[14] = (next + 2) | 1; pc = r[15] + ((op << 21) >> 9) + (low & 0x7ff) * 2;
        }
      }
    }
    return false;
  }
}
