/** Badge names from what the leaders say, and badge pictures from the trainer card. */
import { draw4bpp, lz77, type Bitmap } from './gfx';
import type { Rom } from './rom';
import { decodeText } from './text';

const SKIP = /^(gym|league|this|that|the|a|another|last|your|my|our|more|new|fine|these|those|all|no|some|collected|official)$/i;
const tidy = (s: string) => s.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase());

/** "Dad received the Stone Badge from Roxanne!" gives "Stone Badge". Empty when no message names one. */
export function badgeName(rom: Rom, texts: number[]): string {
  const said = [...new Set(texts)].map((o) => decodeText(rom.bytes, o, 1500)).filter((s) => /badge/i.test(s));
  for (const rule of [/received the ([\p{L}'’-]+?) ?badge\b/giu, /\bthe ([\p{L}'’-]+?) ?badge\b/giu, /\b(?:league|one|this) ([\p{L}'’-]+?) ?badge\b/giu]) {
    const votes = new Map<string, number>();
    for (const s of said) for (const [, n] of s.matchAll(rule)) if (!SKIP.test(n)) votes.set(tidy(n), (votes.get(tidy(n)) ?? 0) + 1);
    const best = [...votes].sort((a, b) => b[1] - a[1])[0];
    if (best) return `${best[0]} Badge`;
  }
  return '';
}

/** The first bytes of the palette the original trainer cards use for badges. */
const CARD = [0x91, 0x39, 0xff, 0x7f, 0x5a, 0x6b, 0xd6, 0x5a, 0xef, 0x3d, 0x3f, 0x1e, 0xfb, 0x04, 0xed, 0x7e, 0x28, 0x62, 0x5f, 0x33];

function piece(rom: Rom, tiles: Uint8Array, pal: number, n: number): Bitmap | null {
  const cell = new Uint8Array(128);
  for (const [k, from] of [n * 2, n * 2 + 1, n * 2 + 16, n * 2 + 17].entries()) cell.set(tiles.subarray(from * 32, from * 32 + 32), k * 32);
  return cell.some(Boolean) ? draw4bpp(cell, rom.bytes.subarray(pal, pal + 32), 16, 16) : null;
}

/** Unbound draws its card with larger badges, spread over four sheets with neighbouring tags. */
function unbound(rom: Rom): ((n: number) => Bitmap | null) | null {
  const sizes = [0x800, 0x400, 0x200, 0x200], tag = 0x2711;
  for (let o = 0x700000; o + 64 <= rom.size; o += 4) {
    if (rom.u16(o + 6) !== tag || rom.u16(o + 4) !== sizes[0] || !sizes.every((size, k) => rom.u16(o + k * 8 + 4) === size && rom.u16(o + k * 8 + 6) === tag + k && rom.ptr(o + k * 8) >= 0 && rom.u16(o + 32 + k * 8 + 4) === tag + k && rom.ptr(o + 32 + k * 8) >= 0)) continue;
    const place = [[0, 0], [0, 1], [0, 2], [1, 0], [0, 3], [2, 0], [1, 1], [3, 0]];
    return (n) => { const [sheet, frame] = place[n], t = lz77(rom, rom.ptr(o + sheet * 8)), p = lz77(rom, rom.ptr(o + 32 + sheet * 8), 0x40); return t && p ? draw4bpp(t.subarray(frame * 512), p, 32, 32) : null; };
  }
  return null;
}

/** Returns a function that draws badge 1 to 8, or null for each when the ROM keeps them somewhere this reader does not know. */
export function badgeArt(rom: Rom, family: string, cfru: boolean): (badge: number) => Bitmap | null {
  let draw: ((n: number) => Bitmap | null) | null | undefined;
  const find = () => {
    // Hacks on this engine replace the card, and what is left of the old one is not theirs.
    if (cfru) return unbound(rom);
    const b = rom.bytes;
    for (let o = 0x200; o + 32 <= rom.size; o += 4) {
      if (b[o] !== CARD[0] || b[o + 1] !== CARD[1] || !CARD.every((v, k) => b[o + k] === v)) continue;
      if (family === 'rs') { const raw = b.subarray(o - 0x474, o - 0x74); return (n: number) => piece(rom, raw, o, n); }
      // Two sets follow the palette: Hoenn's badges, then Kanto's.
      const sets: Uint8Array[] = [];
      for (let q = o + 32; q < o + 0x800 && sets.length < 2; q += 4) if (rom.u32(q) === 0x40010) { const t = lz77(rom, q, 0x400); if (t) sets.push(t); }
      const tiles = sets[family === 'frlg' ? 1 : 0];
      if (tiles) return (n: number) => piece(rom, tiles, o, n);
    }
    return null;
  };
  return (badge) => { if (badge < 1 || badge > 8) return null; if (draw === undefined) draw = find(); return draw?.(badge - 1) ?? null; };
}
