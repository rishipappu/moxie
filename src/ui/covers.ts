import type { RomData } from '../core';
import { pickGuide } from '../guides';

export type Game = 'emerald' | 'firered' | 'leafgreen' | 'ruby' | 'sapphire' | 'unbound' | 'imperium';
/** What goes on each game's cover in the library: two title-screen colors and the Pokémon from its title. */
export const COVERS: Record<Game, { colors: [string, string]; star: [string, string?] }> = {
  emerald: { colors: ['#12784b', '#f0c419'], star: ['Rayquaza'] }, firered: { colors: ['#d8431c', '#3fb39e'], star: ['Charizard'] }, leafgreen: { colors: ['#4d8f20', '#e8622c'], star: ['Venusaur'] },
  ruby: { colors: ['#bf1b3b', '#2f3136'], star: ['Groudon'] }, sapphire: { colors: ['#1f5fc2', '#e0453a'], star: ['Kyogre'] },
  unbound: { colors: ['#6a31b5', '#f0ab3a'], star: ['Hoopa', 'Unbound'] }, imperium: { colors: ['#5c9bd6', '#ffcf33'], star: ['Empoleon', 'Mega O'] },
};
export function gameOf(d: RomData): Game {
  const guide = pickGuide(d)?.name;
  if (guide === 'Unbound') return 'unbound';
  if (guide === 'Emerald Imperium') return 'imperium';
  return ({ BPE: 'emerald', BPR: 'firered', BPG: 'leafgreen', AXV: 'ruby', AXP: 'sapphire' } as Record<string, Game>)[d.code.slice(0, 3)] ?? 'emerald';
}
