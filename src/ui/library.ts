/** What the library page knows about each ROM without opening it. */
import { unzipSync } from 'fflate';
import { RomError } from '../core';
import type { Dex } from './dex';
import { toPng } from './png';
import { COVERS, gameOf, type Game } from './covers';

export interface Picked { name: string; bytes: Uint8Array }
export interface Entry { id: string; name: string; game: string; theme: Game; size: number; opened: number; pokemon: number; places: number; bosses: number; picture: string; /** Set for original games, whose cartridge says which printing it is. */ version?: string }

/** Accepts a raw ROM, or a zip with one inside. */
export function unpack(bytes: Uint8Array): Uint8Array {
  if (!bytes.length) throw new RomError('That file is empty, or too large to be a GBA ROM.');
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return bytes;
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes, { filter: (f) => /\.(gba|agb|bin)$/i.test(f.name) && f.originalSize <= 64 * 1024 * 1024 }); }
  catch { throw new RomError('That .zip could not be opened. Unzip it first, then choose the .gba file.'); }
  const [first] = Object.values(files).sort((a, b) => b.length - a.length);
  if (!first) throw new RomError('There is no .gba file inside that .zip.');
  return first;
}
/** The same file always gets the same id, so adding it twice keeps one copy. */
export function romId(b: Uint8Array): string {
  let h = 0x811c9dc5 ^ b.length;
  for (let i = 0; i < b.length; i += 61) h = Math.imul(h ^ b[i], 0x01000193);
  return (h >>> 0).toString(36);
}
/** "Pokemon - Unbound (World) (v2.1.1.1).gba" reads as "Pokémon Unbound v2.1.1.1". */
export function tidy(file: string, title: string): string {
  const name = file.replace(/\.(gba|zip|agb|bin)$/i, '').replace(/[([]\s*(v?\d+(?:\.\w+)+)\s*[)\]]/gi, ' $1 ').replace(/[([][^)\]]*[)\]]/g, ' ').replace(/_/g, ' ').replace(/\bpok[eé]mon\b(\s*-)?/i, 'Pokémon').replace(/\s+/g, ' ').trim();
  return !name || title.toLowerCase().endsWith(name.toLowerCase()) ? title : name;
}
const NAMES: Record<Game, string> = { emerald: 'Pokemon Emerald', firered: 'Pokemon FireRed', leafgreen: 'Pokemon LeafGreen', ruby: 'Pokemon Ruby', sapphire: 'Pokemon Sapphire', unbound: 'Pokemon: Unbound', imperium: 'Pokemon Emerald Imperium' };
/** The name on the page, and the version that goes under it. */
export function heading(e: Pick<Entry, 'name' | 'game' | 'theme' | 'version'>): { title: string; version: string } {
  const number = /\bv?(\d+(?:\.\w+)+)\b/i.exec(e.name)?.[1] ?? e.version ?? '', known = e.theme === 'unbound' || e.theme === 'imperium' || !/hack$/i.test(e.game);
  const own = e.name.replace(/\bv?\d+(?:\.\w+)+\b/i, ' ').replace(/Pokémon/g, 'Pokemon').replace(/\s+/g, ' ').trim();
  return { title: known || !own ? NAMES[e.theme] : own, version: number && `Version ${number}` };
}
export function describe(d: Dex, id: string, name: string): Entry {
  const theme = gameOf(d), [who, form] = COVERS[theme].star;
  const mon = d.species.find((s) => s.name === who && s.bst && (!form || s.form === form)) ?? d.species.find((s) => s.name === who && s.bst) ?? d.species[1], art = d.art.pokemon(mon.id);
  return { id, name: tidy(name, d.title), game: d.title, theme, size: d.size, opened: Date.now(), pokemon: d.listed.length, places: d.tablesByMap.size, bosses: d.bosses.length, version: /hack$/i.test(d.title) ? '' : `1.${d.revision}`, picture: art ? toPng(art, 4) : '' };
}
