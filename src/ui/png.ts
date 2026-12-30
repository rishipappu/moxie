/** Turns decoded artwork into PNG data URIs, the one image form that phones and browsers both take. */
import { zlibSync } from 'fflate';
import type { Bitmap } from '../core';

const TABLE = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64(b: Uint8Array): string {
  const out: string[] = [];
  for (let i = 0; i < b.length; i += 3072) {
    let s = '';
    for (let k = i; k < Math.min(b.length, i + 3072); k += 3) { const v = (b[k] << 16) | ((b[k + 1] ?? 0) << 8) | (b[k + 2] ?? 0); s += ABC[v >> 18] + ABC[(v >> 12) & 63] + (k + 1 < b.length ? ABC[(v >> 6) & 63] : '=') + (k + 2 < b.length ? ABC[v & 63] : '='); }
    out.push(s);
  }
  return out.join('');
}
function chunk(name: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = name.charCodeAt(i);
  out.set(data, 8); v.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
  return out;
}
/** `zoom` repeats pixels, so art stays crisp where the platform would blur it. `opaque` drops the alpha channel. */
export function toPng(b: Bitmap, zoom = 1, opaque = false): string {
  const w = b.width * zoom, h = b.height * zoom, n = opaque ? 3 : 4, raw = new Uint8Array((w * n + 1) * h);
  for (let y = 0; y < b.height; y++) {
    const row = y * zoom * (w * n + 1);
    let p = row + 1;
    for (let x = 0; x < b.width; x++) { const o = (y * b.width + x) * 4; for (let z = 0; z < zoom; z++) for (let c = 0; c < n; c++) raw[p++] = b.rgba[o + c]; }
    for (let z = 1; z < zoom; z++) raw.copyWithin(row + z * (w * n + 1), row, row + w * n + 1);
  }
  const head = new Uint8Array(13), v = new DataView(head.buffer);
  v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = opaque ? 2 : 6;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlibSync(raw, { level: 3 })), chunk('IEND', new Uint8Array(0))];
  const all = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
  let at = 0;
  for (const x of parts) { all.set(x, at); at += x.length; }
  return 'data:image/png;base64,' + base64(all);
}
