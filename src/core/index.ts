import { expansionTables, findExpansionHeader } from './expansion';
import type { RomData } from './model';
import { Rom } from './rom';
import { isKnownCode, vanillaTables } from './vanilla';
import { buildWorld } from './world';
export * from './model';
export { NATURES, natureEffect, calcStats, GROWTH, EGG_GROUPS } from './stats';
export { damage, effectiveness, COUNTED_ABILITIES, type Side, type Field, type Blow, type Damage } from './damage';
export type { Bitmap } from './gfx';

export class RomError extends Error {}

export function parseRom(bytes: Uint8Array): RomData {
  if (bytes.length < 0x200) throw new RomError('That file is too small to be a GBA ROM.');
  const rom = new Rom(bytes);
  if (rom.u8(0xb2) !== 0x96) {
    if (rom.ascii(0x134, 7) === 'POKEMON') throw new RomError('This is a Game Boy or Game Boy Color game. Only Game Boy Advance games work for now.');
    throw new RomError('That does not look like a GBA ROM. Choose a .gba file, or a .zip that contains one.');
  }
  const code = rom.ascii(0xac, 4), revision = rom.u8(0xbc), exp = findExpansionHeader(rom);
  if (exp < 0 && !isKnownCode(code)) {
    if (isKnownCode(code.slice(0, 3) + 'E')) throw new RomError('This is a non-English version. Only the English releases and hacks of them work for now.');
    throw new RomError(`This is not a Pokémon game I can read (game code ${code.replace(/[^\x20-\x7e]/g, '?')}). Ruby, Sapphire, Emerald, FireRed, LeafGreen and hacks of them work.`);
  }
  if (rom.size < 0x1000000) throw new RomError('This ROM is incomplete. The file should be at least 16 MB.');
  try {
    const tables = exp >= 0 ? expansionTables(rom, exp) : vanillaTables(rom, code, revision);
    if (!/^bulbasaur$/i.test(tables.species[1]?.name ?? '') && tables.species[1]?.bst !== 318) tables.warnings.push('Species data looks unusual. This hack may rearrange tables in a way this reader does not follow.');
    return { ...buildWorld(rom, tables), code, revision, size: rom.size };
  } catch (e) { throw e instanceof RomError ? e : new RomError((e as Error).message); }
}
