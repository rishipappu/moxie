/** Damage formula and type chart. Works on names, so it fits any engine's type and ability numbering. */
import type { MoveCategory, Stats } from './model';

// Attacker: [super effective], [not very effective], [no effect]
const CHART: Record<string, [string, string, string]> = {
  Normal: ['', 'Rock Steel', 'Ghost'], Fighting: ['Normal Rock Steel Ice Dark', 'Flying Poison Bug Psychic Fairy', 'Ghost'], Flying: ['Fighting Bug Grass', 'Rock Steel Electric', ''],
  Poison: ['Grass Fairy', 'Poison Ground Rock Ghost', 'Steel'], Ground: ['Poison Rock Steel Fire Electric', 'Bug Grass', 'Flying'], Rock: ['Flying Bug Fire Ice', 'Fighting Ground Steel', ''],
  Bug: ['Grass Psychic Dark', 'Fighting Flying Poison Ghost Steel Fire Fairy', ''], Ghost: ['Ghost Psychic', 'Dark', 'Normal'], Steel: ['Rock Ice Fairy', 'Steel Fire Water Electric', ''],
  Fire: ['Bug Steel Grass Ice', 'Rock Fire Water Dragon', ''], Water: ['Ground Rock Fire', 'Water Grass Dragon', ''], Grass: ['Ground Rock Water', 'Flying Poison Bug Steel Fire Grass Dragon', ''],
  Electric: ['Flying Water', 'Grass Electric Dragon', 'Ground'], Psychic: ['Fighting Poison', 'Steel Psychic', 'Dark'], Ice: ['Flying Ground Grass Dragon', 'Steel Fire Water Ice', ''],
  Dragon: ['Dragon', 'Steel', 'Fairy'], Dark: ['Ghost Psychic', 'Fighting Dark Fairy', ''], Fairy: ['Fighting Dragon Dark', 'Poison Steel Fire', ''],
};
/** `modern` is the chart from the sixth generation on. The original GBA games let Steel resist Ghost and Dark. */
export function effectiveness(attack: string, defend: string[], modern: boolean): number {
  const row = CHART[attack];
  if (!row) return 1;
  return [...new Set(defend)].reduce((n, d) => n * (row[2].split(' ').includes(d) ? 0 : row[0].split(' ').includes(d) ? 2 : row[1].split(' ').includes(d) || (!modern && d === 'Steel' && (attack === 'Ghost' || attack === 'Dark')) ? 0.5 : 1), 1);
}

export interface Side { level: number; types: string[]; stats: Stats; ability: string; item: string; /** Stages from -6 to 6, in Stats order. */ boosts: Stats; burned: boolean; /** Current HP as a share of full. */ hp: number; canEvolve: boolean }
export interface Blow { name: string; type: string; category: MoveCategory; power: number }
export interface Field { weather: '' | 'Sun' | 'Rain' | 'Sand' | 'Snow'; crit: boolean; screen: boolean; doubles: boolean; modern: boolean }
export interface Damage { rolls: number[]; effect: number; notes: string[]; /** Turns to knock out: [best case, worst case]. */ hits: [number, number] | null; /** Chance that one hit is enough. */ ko: number }

const BOOSTERS: Record<string, string> = {
  'Silk Scarf': 'Normal', 'Black Belt': 'Fighting', 'Sharp Beak': 'Flying', 'Poison Barb': 'Poison', 'Soft Sand': 'Ground', 'Hard Stone': 'Rock', 'Silver Powder': 'Bug', SilverPowder: 'Bug', 'Spell Tag': 'Ghost', 'Metal Coat': 'Steel', Charcoal: 'Fire', 'Mystic Water': 'Water', 'Sea Incense': 'Water', 'Miracle Seed': 'Grass', Magnet: 'Electric', 'Twisted Spoon': 'Psychic', TwistedSpoon: 'Psychic', 'Never-Melt Ice': 'Ice', NeverMeltIce: 'Ice', 'Dragon Fang': 'Dragon', 'Black Glasses': 'Dark', BlackGlasses: 'Dark', 'Fairy Feather': 'Fairy',
};
const IMMUNE: Record<string, string> = { Levitate: 'Ground', 'Earth Eater': 'Ground', 'Flash Fire': 'Fire', 'Well-Baked Body': 'Fire', 'Water Absorb': 'Water', 'Storm Drain': 'Water', 'Dry Skin': 'Water', 'Volt Absorb': 'Electric', 'Lightning Rod': 'Electric', 'Motor Drive': 'Electric', 'Sap Sipper': 'Grass' };
const PINCH: Record<string, string> = { Blaze: 'Fire', Torrent: 'Water', Overgrow: 'Grass', Swarm: 'Bug' };
const SKINS: Record<string, string> = { Pixilate: 'Fairy', Aerilate: 'Flying', Refrigerate: 'Ice', Galvanize: 'Electric' };
/** What the calculator takes into account, for the note on the page. */
export const COUNTED_ABILITIES = [...Object.keys(IMMUNE), ...Object.keys(PINCH), ...Object.keys(SKINS), 'Huge Power', 'Pure Power', 'Hustle', 'Guts', 'Adaptability', 'Technician', 'Tinted Lens', 'Thick Fat', 'Heatproof', 'Filter', 'Solid Rock', 'Prism Armor', 'Multiscale', 'Shadow Shield', 'Marvel Scale', 'Fur Coat', 'Ice Scales', 'Gorilla Tactics', 'Mold Breaker', 'Wonder Guard'];

const stage = (v: number, n: number) => Math.max(1, Math.floor(n >= 0 ? (v * (2 + n)) / 2 : (v * 2) / (2 - n)));

export function damage(a: Side, d: Side, m: Blow, f: Field): Damage {
  const notes: string[] = [], none = (why: string): Damage => ({ rolls: [0], effect: 0, notes: [why], hits: null, ko: 0 });
  if (m.category === 'Status') return none('This move does no direct damage.');
  const hp = Math.max(1, Math.floor(d.stats[0] * d.hp)), breaker = f.modern && /^(Mold Breaker|Teravolt|Turboblaze)$/.test(a.ability), guard = breaker ? '' : d.ability;
  let { type, power } = m, attackUp = 1, powerUp = 1, last = 1;
  if (type === 'Normal' && SKINS[a.ability]) { type = SKINS[a.ability]; powerUp *= 1.2; notes.push(`${a.ability} makes it ${type}.`); }
  const weatherBall = /^weather ball$/i.test(m.name) && f.weather;
  if (weatherBall) { type = { Sun: 'Fire', Rain: 'Water', Sand: 'Rock', Snow: 'Ice' }[weatherBall]; power *= 2; }
  let effect = effectiveness(type, d.types, f.modern);
  if (/^freeze-dry$/i.test(m.name) && d.types.includes('Water')) effect *= 4;
  if (effect === 0) return none(`${d.types.join(' / ')} takes no damage from ${type}.`);
  if (IMMUNE[guard] === type && !(guard === 'Lightning Rod' && !f.modern)) return none(`${guard} blocks it.`);
  if (guard === 'Wonder Guard' && effect <= 1) return none('Wonder Guard blocks it.');
  const fixed = { 'seismic toss': a.level, 'night shade': a.level, 'dragon rage': 40, 'sonic boom': 20, sonicboom: 20, 'super fang': Math.max(1, Math.floor(hp / 2)), "nature's madness": Math.max(1, Math.floor(hp / 2)) }[m.name.toLowerCase()];
  if (fixed) return finish([fixed], 1, ['It always does this much.']);
  if (power <= 1) return none('Its power changes with the situation. Enter a power to see the damage.');

  const physical = m.category === 'Physical', body = /^(body press)$/i.test(m.name), foul = /^foul play$/i.test(m.name), atk = physical ? 1 : 3, def = physical || /^(psyshock|psystrike|secret sword)$/i.test(m.name) ? 2 : 4;
  const from = foul ? d : a, stat = body ? 2 : atk;
  const up = f.crit ? Math.max(0, from.boosts[stat]) : from.boosts[stat], down = f.crit ? Math.min(0, d.boosts[def]) : d.boosts[def];
  let A = stage(from.stats[stat], up), D = stage(d.stats[def], down);
  if (/^facade$/i.test(m.name) && a.burned) power *= 2;
  if (physical && /^(Huge|Pure) Power$/.test(a.ability)) attackUp *= 2;
  if (physical && /^(Hustle|Gorilla Tactics)$/.test(a.ability)) attackUp *= 1.5;
  if (physical && a.ability === 'Guts' && a.burned) attackUp *= 1.5;
  if (PINCH[a.ability] === type && a.hp <= 1 / 3) { powerUp *= 1.5; notes.push(`${a.ability} is active.`); }
  if (a.ability === 'Technician' && power <= 60) powerUp *= 1.5;
  if (physical ? a.item === 'Choice Band' : f.modern && /^(Choice Specs|Soul Dew)$/.test(a.item) && a.item === 'Choice Specs') attackUp *= 1.5;
  if (BOOSTERS[a.item] === type) powerUp *= f.modern ? 1.2 : a.item === 'Sea Incense' ? 1.05 : 1.1;
  if (f.modern && a.item === (physical ? 'Muscle Band' : 'Wise Glasses')) powerUp *= 1.1;
  if (guard === 'Thick Fat' && (type === 'Fire' || type === 'Ice')) attackUp /= 2;
  if (guard === 'Heatproof' && type === 'Fire') attackUp /= 2;
  if (def === 2 && guard === 'Marvel Scale' && d.burned) D = Math.floor(D * 1.5);
  if (def === 2 && guard === 'Fur Coat') D *= 2;
  if (d.item === 'Eviolite' && d.canEvolve) D = Math.floor(D * 1.5);
  if (def === 4 && d.item === 'Assault Vest') D = Math.floor(D * 1.5);
  if (f.modern && def === 4 && f.weather === 'Sand' && d.types.includes('Rock')) D = Math.floor(D * 1.5);
  if (f.modern && def === 2 && f.weather === 'Snow' && d.types.includes('Ice')) D = Math.floor(D * 1.5);
  if (!f.modern && /^(explosion|self-?destruct)$/i.test(m.name)) D = Math.max(1, Math.floor(D / 2));
  A = Math.max(1, Math.floor(A * attackUp)); power = Math.max(1, Math.floor(power * powerUp));

  const burn = a.burned && physical && a.ability !== 'Guts' && !/^facade$/i.test(m.name) ? 0.5 : 1;
  const screen = f.screen && !f.crit ? (f.doubles ? 2 / 3 : 0.5) : 1;
  const sky = f.weather === 'Sun' ? (type === 'Fire' ? 1.5 : type === 'Water' ? 0.5 : 1) : f.weather === 'Rain' ? (type === 'Water' ? 1.5 : type === 'Fire' ? 0.5 : 1) : 1;
  const stab = a.types.includes(type) ? (a.ability === 'Adaptability' ? 2 : 1.5) : 1;
  let base = Math.floor(Math.floor((Math.floor((2 * a.level) / 5 + 2) * power * A) / D) / 50);
  if (f.modern) {
    if (effect > 1 && /^(Filter|Solid Rock|Prism Armor)$/.test(guard || d.ability)) last *= 0.75;
    if (/^(Multiscale|Shadow Shield)$/.test(guard) && d.hp >= 1) last *= 0.5;
    if (guard === 'Ice Scales' && !physical) last *= 0.5;
    if (effect < 1 && a.ability === 'Tinted Lens') last *= 2;
    if (a.item === 'Life Orb') last *= 1.3;
    if (a.item === 'Expert Belt' && effect > 1) last *= 1.2;
    base = Math.floor(Math.floor((base + 2) * sky) * (f.crit ? 1.5 : 1));
  } else base = (Math.floor(Math.floor(Math.floor(base * burn) * screen) * sky) + 2) * (f.crit ? 2 : 1);
  const rolls = [...Array(16).keys()].map((i) => {
    const x = f.modern ? Math.floor(Math.floor(Math.floor(Math.floor((base * (85 + i)) / 100) * stab) * effect) * burn * screen * last) : Math.floor((Math.floor(Math.floor(base * stab) * effect) * (85 + i)) / 100);
    return Math.max(1, x);
  });
  return finish(rolls, effect, notes);

  function finish(r: number[], e: number, n: string[]): Damage {
    return { rolls: r, effect: e, notes: n, hits: [Math.ceil(hp / r[r.length - 1]), Math.ceil(hp / r[0])], ko: r.filter((x) => x >= hp).length / r.length };
  }
}
