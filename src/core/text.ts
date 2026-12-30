const CHARS: Record<number, string> = { 0x00: ' ', 0x1b: 'é', 0x2d: '&', 0x2e: '+', 0x34: 'Lv', 0x35: '=', 0x36: ';', 0x51: '¿', 0x52: '¡', 0x53: 'PK', 0x54: 'MN', 0x5a: 'Í', 0x5b: '%', 0x5c: '(', 0x5d: ')', 0x68: 'â', 0x6f: 'í', 0x79: '↑', 0x7a: '↓', 0x7b: '←', 0x7c: '→', 0x84: 'ᵉ', 0x85: '<', 0x86: '>', 0xa0: 'ʳᵉ', 0xab: '!', 0xac: '?', 0xad: '.', 0xae: '-', 0xaf: '·', 0xb0: '…', 0xb1: '“', 0xb2: '”', 0xb3: '‘', 0xb4: '’', 0xb5: '♂', 0xb6: '♀', 0xb7: '$', 0xb8: ',', 0xb9: '×', 0xba: '/', 0xef: '►', 0xf0: ':', 0xf1: 'Ä', 0xf2: 'Ö', 0xf3: 'Ü', 0xf4: 'ä', 0xf5: 'ö', 0xf6: 'ü' };
'ÀÁÂÇÈÉÊËÌ ÎÏÒÓÔŒÙÚÛÑßàá çèéêëì îïòóôœùúûñºª'.split('').forEach((c, i) => { if (c !== ' ') CHARS[i + 1] = c; });
for (let i = 0; i < 10; i++) CHARS[0xa1 + i] = String(i);
for (let i = 0; i < 26; i++) { CHARS[0xbb + i] = String.fromCharCode(65 + i); CHARS[0xd5 + i] = String.fromCharCode(97 + i); }
/** Extra argument bytes that follow each 0xFC control code. */
const CONTROL_ARGS = [0, 1, 1, 1, 3, 1, 1, 0, 1, 0, 0, 2, 1, 2, 1, 0, 2, 1, 1, 1, 1, 1, 1, 0, 0];

/** Decode a 0xFF-terminated Gen 3 string of at most `max` bytes. */
export function decodeText(b: Uint8Array, o: number, max = 1000): string {
  let s = '';
  if (o < 0) return s;
  for (const end = Math.min(b.length, o + max); o < end; o++) {
    const c = b[o];
    if (c === 0xff) break;
    if (c === 0xfe || c === 0xfa || c === 0xfb) s += ' ';
    else if (c === 0xfc) o += 1 + (CONTROL_ARGS[b[o + 1]] ?? 0);
    else if (c === 0xfd) o++;
    else s += CHARS[c] ?? '';
  }
  return s.replace(/- (?=[a-z])/g, '').replace(/\s+/g, ' ').trim();
}

/** Encode plain ASCII letters, digits and spaces for signature searches. */
export function encodeText(s: string): number[] {
  return [...s].map((c) => {
    const n = c.charCodeAt(0);
    if (n >= 65 && n <= 90) return 0xbb + n - 65;
    if (n >= 97 && n <= 122) return 0xd5 + n - 97;
    if (n >= 48 && n <= 57) return 0xa1 + n - 48;
    return c === '-' ? 0xae : 0;
  });
}

const KEEP = new Set(['TM', 'HM', 'HP', 'PP', 'EXP', 'PC', 'TV', 'SS', 'VS', 'ID', 'RS', 'MCHN', 'XY', 'DNA', 'PKMN', 'II', 'III']);
/** The original games store names in capitals. Turn "MR. MIME" into "Mr. Mime". */
export function pretty(s: string): string {
  if (/[a-zà-èê-ÿ]/.test(s.replace(/PKMN|Lv/g, ''))) return s;
  return s.replace(/[A-ZÀ-Þé]+(?:['’][A-Z]+)?/g, (w, i: number) => {
    if (KEEP.has(w) && !(w === 'EXP')) return w;
    if (/^(TM|HM)$/.test(w)) return w;
    if (i > 0 && /[0-9]/.test(s[i - 1]) && w.length === 1) return w;
    return w[0] + w.slice(1).toLowerCase();
  });
}
