import type { Rom } from './rom';

export interface Bitmap { width: number; height: number; rgba: Uint8ClampedArray }

/** GBA BIOS LZ77 (type 0x10). Returns null when the data is not a valid stream. */
export function lz77(rom: Rom, o: number, limit = 0x20000): Uint8Array | null {
  if (o < 0 || rom.u8(o) !== 0x10) return null;
  const size = rom.u32(o) >>> 8;
  if (!size || size > limit) return null;
  const out = new Uint8Array(size);
  let s = o + 4, d = 0;
  while (d < size) {
    if (s >= rom.size) return null;
    const flags = rom.u8(s++);
    for (let bit = 7; bit >= 0 && d < size; bit--) {
      if ((flags >> bit) & 1) {
        const a = rom.u8(s++), b = rom.u8(s++);
        const back = (((a & 15) << 8) | b) + 1;
        if (back > d) return null;
        for (let n = (a >> 4) + 3; n > 0 && d < size; n--, d++) out[d] = out[d - back];
      } else out[d++] = rom.u8(s++);
    }
  }
  return out;
}

/** Draw 8x8 4bpp tiles into an RGBA bitmap. Colour 0 is transparent. */
export function draw4bpp(tiles: Uint8Array, palette: Uint8Array, width: number, height: number): Bitmap {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const tw = width / 8;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const b = tiles[((y >> 3) * tw + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1)] ?? 0;
    const c = x & 1 ? b >> 4 : b & 15;
    if (!c) continue;
    const v = (palette[c * 2] ?? 0) | ((palette[c * 2 + 1] ?? 0) << 8), p = (y * width + x) * 4;
    for (let k = 0; k < 3; k++) { const q = (v >> (k * 5)) & 31; rgba[p + k] = (q << 3) | (q >> 2); }
    rgba[p + 3] = 255;
  }
  return { width, height, rgba };
}

export function compressedSprite(rom: Rom, pic: number, pal: number, size: number): Bitmap | null {
  const t = lz77(rom, pic), p = lz77(rom, pal, 0x400);
  return t && p && t.length >= (size * size) / 2 ? draw4bpp(t, p, size, size) : null;
}

export function rawSprite(rom: Rom, pic: number, pal: number, size: number): Bitmap | null {
  if (pic < 0 || pal < 0) return null;
  return draw4bpp(rom.bytes.subarray(pic, pic + (size * size) / 2), rom.bytes.subarray(pal, pal + 32), size, size);
}
