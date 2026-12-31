/** Draws maps from their layouts and tilesets, and stitches connected ones into regions. */
import { lz77, type Bitmap } from './gfx';
import type { Atlas, GameMap, Region } from './model';
import type { Rom } from './rom';

const OUTDOOR = new Set([1, 2, 3, 5, 6]);

interface Tileset { tiles: Uint8Array; palettes: number; metatiles: number }

export function buildAtlas(rom: Rom, maps: (GameMap & { header: number })[], frlg: boolean, home: string): Atlas {
  const inTiles = frlg ? 640 : 512, inBlocks = inTiles, inPals = frlg ? 7 : 6;
  const layoutOf = (m: number) => {
    const o = maps[m] ? rom.ptr(maps[m].header) : -1, width = rom.u32(o), height = rom.u32(o + 4), data = rom.ptr(o + 12);
    return o < 0 || data < 0 || width < 1 || height < 1 || width * height > 0x4000 ? null : { width, height, data, primary: rom.ptr(o + 16), secondary: rom.ptr(o + 20) };
  };
  const tilesets = new Map<number, Tileset | null>();
  const tileset = (o: number): Tileset | null => {
    if (o < 0) return null;
    if (!tilesets.has(o)) {
      const at = rom.ptr(o + 4), tiles = rom.u8(o) ? lz77(rom, at) : at < 0 ? null : rom.bytes.subarray(at, at + 1024 * 32);
      tilesets.set(o, tiles && { tiles, palettes: rom.ptr(o + 8), metatiles: rom.ptr(o + 12) });
    }
    return tilesets.get(o)!;
  };

  /** One 16x16 block, shrunk to `k` pixels a side. */
  const blockCache = new Map<string, Uint8Array>();
  function block(p: Tileset | null, s: Tileset | null, id: number, k: number, pair: string): Uint8Array {
    const key = `${pair}.${id}.${k}`, hit = blockCache.get(key);
    if (hit) return hit;
    const rgb = new Uint8Array(16 * 16 * 3), set = id < inBlocks ? p : s, at = set && set.metatiles >= 0 ? set.metatiles + (id < inBlocks ? id : id - inBlocks) * 16 : -1;
    if (at >= 0) for (let i = 0; i < 8; i++) {
      const e = rom.u16(at + i * 2), t = e & 0x3ff, pal = e >> 12, from = t < inTiles ? p : s, base = (t < inTiles ? t : t - inTiles) * 32;
      const colors = pal < inPals ? p : s;
      if (!from || !colors || colors.palettes < 0) continue;
      const x0 = (i & 1) * 8, y0 = ((i >> 1) & 1) * 8;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const sx = e & 0x400 ? 7 - x : x, sy = e & 0x800 ? 7 - y : y, b = from.tiles[base + sy * 4 + (sx >> 1)] ?? 0, c = sx & 1 ? b >> 4 : b & 15;
        if (!c) continue;
        const v = rom.u16(colors.palettes + pal * 32 + c * 2), o = ((y0 + y) * 16 + x0 + x) * 3;
        rgb[o] = (v & 31) << 3; rgb[o + 1] = ((v >> 5) & 31) << 3; rgb[o + 2] = ((v >> 10) & 31) << 3;
      }
    }
    const n = 16 / k, out = new Uint8Array(k * k * 3);
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum += rgb[((y * n + j) * 16 + x * n + i) * 3 + c];
      out[(y * k + x) * 3 + c] = sum / (n * n);
    }
    if (blockCache.size > 20000) blockCache.clear();
    blockCache.set(key, out);
    return out;
  }

  function picture(m: number, k: number, cut?: { x: number; y: number; width: number; height: number }): Bitmap | null {
    const l = layoutOf(m);
    if (!l) return null;
    const p = tileset(l.primary), s = tileset(l.secondary);
    if (!p && !s) return null;
    const x0 = cut?.x ?? 0, y0 = cut?.y ?? 0, across = cut?.width ?? l.width, down = cut?.height ?? l.height;
    const width = across * k, height = down * k, rgba = new Uint8ClampedArray(width * height * 4).fill(255), pair = `${l.primary}.${l.secondary}`;
    for (let by = 0; by < down; by++) for (let bx = 0; bx < across; bx++) {
      const b = block(p, s, rom.u16(l.data + ((by + y0) * l.width + bx + x0) * 2) & 0x3ff, k, pair);
      for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) {
        const o = ((by * k + y) * width + bx * k + x) * 4, i = (y * k + x) * 3;
        rgba[o] = b[i]; rgba[o + 1] = b[i + 1]; rgba[o + 2] = b[i + 2];
      }
    }
    return { width, height, rgba };
  }

  // Follow the north/south/east/west links between maps.
  const byKey = new Map(maps.map((m) => [`${m.group}.${m.num}`, m.index])), done = new Set<number>(), regions: Region[] = [];
  const links = (m: number) => {
    const o = rom.ptr(maps[m].header + 12), n = o < 0 ? 0 : rom.u32(o), list = o < 0 ? -1 : rom.ptr(o + 4), out: { dir: number; offset: number; map: number }[] = [];
    if (list >= 0 && n <= 16) for (let i = 0; i < n; i++) {
      const at = list + i * 12, map = byKey.get(`${rom.u8(at + 8)}.${rom.u8(at + 9)}`), dir = rom.u8(at);
      if (map !== undefined && dir >= 1 && dir <= 4) out.push({ dir, offset: rom.u32(at + 4) | 0, map });
    }
    return out;
  };
  for (const start of maps) {
    if (done.has(start.index) || !layoutOf(start.index)) continue;
    const places: Region['places'] = [], queue = [{ map: start.index, x: 0, y: 0 }];
    done.add(start.index);
    while (queue.length) {
      const c = queue.shift()!, l = layoutOf(c.map)!;
      places.push({ map: c.map, x: c.x, y: c.y, width: l.width, height: l.height });
      for (const k of links(c.map)) {
        const o = layoutOf(k.map);
        if (!o || done.has(k.map)) continue;
        const x = k.dir === 3 ? c.x - o.width : k.dir === 4 ? c.x + l.width : c.x + k.offset, y = k.dir === 2 ? c.y - o.height : k.dir === 1 ? c.y + l.height : c.y + k.offset;
        // A hack can link maps in ways that fold over each other; those start their own region.
        const clash = [...places, ...queue.map((q) => ({ ...q, ...layoutOf(q.map)! }))].some((p) => Math.min(p.x + p.width, x + o.width) - Math.max(p.x, x) > 4 && Math.min(p.y + p.height, y + o.height) - Math.max(p.y, y) > 4);
        if (clash) continue;
        done.add(k.map); queue.push({ map: k.map, x, y });
      }
    }
    const outside = places.filter((p) => OUTDOOR.has(maps[p.map].type));
    if (!outside.length) continue;
    const x0 = Math.min(...places.map((p) => p.x)), y0 = Math.min(...places.map((p) => p.y));
    for (const p of places) { p.x -= x0; p.y -= y0; }
    const towns = places.filter((p) => maps[p.map].type === 1 || maps[p.map].type === 2);
    const biggest = [...(towns.length ? towns : outside)].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    regions.push({ name: maps[biggest.map].area, places, towns: towns.length, width: Math.max(...places.map((p) => p.x + p.width)), height: Math.max(...places.map((p) => p.y + p.height)) });
  }
  const area = (r: Region) => r.places.reduce((n, p) => n + p.width * p.height, 0);
  regions.sort((a, b) => area(b) - area(a));
  if (regions[0] && home) regions[0].name = home;
  // Hacks keep spare copies of a map for other seasons or cutscenes. Show each picture once.
  const drawn = new Set<string>();
  for (let i = 0; i < regions.length; i++) {
    const fresh = regions[i].places.filter((p) => { const k = `${maps[p.map].area}.${p.width}.${p.height}`; return p.width * p.height > 100 && !drawn.has(k) && (drawn.add(k), true); });
    if (!fresh.length) regions.splice(i--, 1);
  }
  const seen = new Map<string, number>();
  for (const r of regions) { const n = (seen.get(r.name) ?? 0) + 1; seen.set(r.name, n); if (n > 1) r.name += ` ${n}`; }
  const size = (m: number): [number, number] | null => { const l = layoutOf(m); return l && [l.width, l.height]; };
  return { regions, picture, size };
}
