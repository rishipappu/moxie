/**
 * Structural searches used when a table's address is unknown (decomp-based hacks) or a hack
 * added tables the original never had. Each one recognises data by its shape, not its address.
 */
import type { Rom } from './rom';
import { encodeText } from './text';

export function findBytes(rom: Rom, pattern: number[], from = 0, limit = 50): number[] {
  const b = rom.bytes, out: number[] = [], first = pattern[0];
  for (let i = b.indexOf(first, from); i >= 0 && out.length < limit; i = b.indexOf(first, i + 1)) {
    let k = 1;
    while (k < pattern.length && b[i + k] === pattern[k]) k++;
    if (k === pattern.length) out.push(i);
  }
  return out;
}
export const findText = (rom: Rom, s: string) => findBytes(rom, [...encodeText(s), 0xff]);

export function isMapHeader(rom: Rom, o: number): boolean {
  if (o < 0 || o & 3 || o + 28 > rom.size) return false;
  const layout = rom.ptr(o);
  if (layout < 0 || layout & 3) return false;
  if (rom.u32(o + 4) !== 0 && !rom.isPtr(o + 4)) return false;
  if (rom.u32(o + 8) !== 0 && !rom.isPtr(o + 8)) return false;
  if (rom.u32(o + 12) !== 0 && !rom.isPtr(o + 12)) return false;
  const w = rom.u32(layout), h = rom.u32(layout + 4);
  if (w < 1 || h < 1 || w > 1024 || h > 1024) return false;
  for (let k = 8; k < 20; k += 4) if (!rom.isPtr(layout + k)) return false;
  const ev = rom.ptr(o + 4);
  return ev < 0 || rom.u8(ev) <= 64;
}

/** gMapGroups: an array of pointers to arrays of pointers to map headers. */
export function findMapGroups(rom: Rom): number {
  const n = rom.size >> 2;
  const header = new Uint8Array(n), entry = new Uint8Array(n);
  const w = new Uint32Array(rom.bytes.buffer.slice(rom.bytes.byteOffset, rom.bytes.byteOffset + n * 4));
  const word = (v: number) => (v >= 0x08000000 && v < 0x08000000 + rom.size && !(v & 3) ? (v - 0x08000000) >> 2 : -1);
  for (let i = 0; i + 7 < n; i++) {
    const l = word(w[i]);
    if (l < 0 || w[l] - 1 >>> 0 >= 1024 || w[l + 1] - 1 >>> 0 >= 1024) continue;
    if (isMapHeader(rom, i * 4)) header[i] = 1;
  }
  for (let i = 0; i < n; i++) { const t = word(w[i]); if (t >= 0 && header[t]) entry[i] = 1; }
  let best = -1, bestLen = 0;
  for (let i = 0; i < n; i++) {
    let len = 0;
    for (let t = word(w[i]); t >= 0 && entry[t]; t = word(w[i + len])) len++;
    if (len > bestLen) { bestLen = len; best = i; }
    if (len) i += len;
  }
  return bestLen >= 10 ? best * 4 : -1;
}

function isWildHeader(rom: Rom, o: number, species: number, columns: number): boolean {
  if (rom.u8(o) > 80 || rom.u16(o + 2) !== 0) return false;
  let any = false;
  for (let k = 0; k < columns; k++) {
    if (rom.u32(o + 4 + k * 4) === 0) continue;
    const info = rom.ptr(o + 4 + k * 4);
    if (info < 0 || info & 3 || rom.u32(info) > 255) return false;
    const slots = rom.ptr(info + 4);
    if (slots < 0) return false;
    const lo = rom.u8(slots), hi = rom.u8(slots + 1), sp = rom.u16(slots + 2);
    if (lo > 100 || hi > 100 || sp >= species) return false;
    any = true;
  }
  return any;
}
export interface WildTable { offset: number; count: number; columns: number }
/** Every run of wild encounter headers that ends with the 0xFF terminator, longest first. */
export function findWildHeaders(rom: Rom, species: number, min: number, shapes = [4]): WildTable[] {
  const out: WildTable[] = [];
  for (const columns of shapes) {
    const size = 4 + columns * 4;
    for (let o = 0; o + size < rom.size; o += 4) {
      if (rom.bytes[o + 2] || rom.bytes[o + 3] || rom.bytes[o] > 80 || !isWildHeader(rom, o, species, columns)) continue;
      let c = 1;
      while (isWildHeader(rom, o + c * size, species, columns)) c++;
      if (c >= min && rom.u16(o + c * size) === 0xffff) { out.push({ offset: o, count: c, columns }); o += c * size - 4; }
    }
  }
  return out.sort((a, b) => b.count - a.count);
}

/** How many of the first groups at `o` hold at least one real map. */
export function countMapGroups(rom: Rom, o: number): number {
  let good = 0;
  for (let g = 0; g < 128; g++) {
    const p = rom.ptr(o + g * 4);
    if (p < 0 || p & 3) break;
    for (let n = 0; n < 24; n++) if (isMapHeader(rom, rom.ptr(p + n * 4))) { good++; break; }
  }
  return good;
}

/** gRegionMapEntries: {x, y, w, h, name*}. Aligned so that the first town is entry 0. */
export function findRegionMap(rom: Rom): number {
  const ok = (o: number) => rom.u8(o) < 64 && rom.u8(o + 1) < 64 && rom.u8(o + 2) <= 16 && rom.u8(o + 3) <= 16 && nameAt(rom, rom.ptr(o + 4), 32);
  // The table opens with Littleroot Town, so follow the pointer to that name when it exists.
  const towns = new Set(['LITTLEROOT TOWN', 'Littleroot Town'].flatMap((n) => findText(rom, n)));
  let best = -1, bestLen = 0;
  for (let o = 4; towns.size && o < rom.size; o += 4) if (rom.bytes[o + 3] >> 1 === 4 && towns.has(rom.ptr(o)) && [0, 1, 2, 3, 10, 20].every((i) => ok(o - 4 + i * 8))) return o - 4;
  for (let o = 0; o + 8 < rom.size; o += 4) {
    if (rom.bytes[o + 7] !== 8 && rom.bytes[o + 7] !== 9) continue;
    if (!ok(o)) continue;
    let c = 1;
    while (ok(o + c * 8)) c++;
    if (c > bestLen) { bestLen = c; best = o; }
    o += (c - 1) * 8;
  }
  return bestLen < 60 ? -1 : best;
}
function nameAt(rom: Rom, o: number, max: number): boolean {
  if (o < 0 || rom.u8(o) === 0xff) return false;
  for (let i = 0; i < max; i++) {
    const c = rom.u8(o + i);
    if (c === 0xff) return i > 2;
    if (!(c === 0 || c === 0x1b || (c >= 0xa1 && c <= 0xee) || c === 0xfe || c === 0xfc)) return false;
  }
  return false;
}

/** Berry trees are planted by one long run of `setberrytree tree, berry, stage` commands. */
export function findBerryTrees(rom: Rom): { tree: number; berry: number }[] {
  const b = rom.bytes;
  let best: { tree: number; berry: number }[] = [];
  for (let i = b.indexOf(0x8a); i >= 0; i = b.indexOf(0x8a, i + 1)) {
    let p = i;
    const run: { tree: number; berry: number }[] = [];
    while (b[p] === 0x8a && b[p + 1] < 128 && b[p + 2] > 0 && b[p + 2] < 80 && b[p + 3] <= 5) { run.push({ tree: b[p + 1], berry: b[p + 2] }); p += 4; }
    if (run.length > best.length && new Set(run.map((r) => r.tree)).size > run.length * 0.9) best = run;
    if (run.length > 1) i = p - 1;
  }
  return best.length >= 10 ? best : [];
}
