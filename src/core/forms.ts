/** Names for alternate forms. ROMs only store the base name, so the form comes from the engine's own species list. */
import type { Item, Species } from './model';
import type { Rom } from './rom';
import table from './forms.json';

const WORDS: Record<string, string> = {
  MEGA: 'Mega', MEGA_X: 'Mega X', MEGA_Y: 'Mega Y', GMAX: 'Gigantamax', GIGA: 'Gigantamax', PRIMAL: 'Primal', ALOLA: 'Alolan', GALAR: 'Galarian', HISUI: 'Hisuian', PALDEA: 'Paldean', H: 'Hisuian', F: 'Female', FEMALE: 'Female', M: 'Male', MALE: 'Male',
  EXCLAMATION: '!', QUESTION: '?', XL: 'Super Size', L: 'Large', S: 'Small', FIGHT: 'Fighting', '10': '10%', '50': '50%', DADA: 'Dada', WHITE: 'White', TOTEM: 'Totem', LOW_KEY: 'Low Key', PHAROAH: 'Pharaoh', PHD: 'Ph.D.', SUN: 'Sunshine', CROWNED: 'Crowned', RAPID_STRIKE_STYLE: 'Rapid Strike Style', SINGLE_STRIKE_STYLE: 'Single Strike Style',
};
/** Forms the DPE list shortens or lacks; Unbound added the Hisuian ones after that list was made. */
const CFRU: Record<string, string> = {
  736: 'Blue Striped', 737: 'Zen', 839: 'Ash', 1043: 'Pom-Pom', 1044: 'Pa’u', 1045: 'Sensu', 1046: 'Midnight', 1047: 'School', 1073: 'Poké Ball', 1082: 'Dusk',
  1065: 'Red Core', 1066: 'Blue Core', 1067: 'Orange Core', 1068: 'Yellow Core', 1069: 'Indigo Core', 1070: 'Green Core', 1071: 'Violet Core',
  1195: 'Antique', 1196: 'Berry', 1197: 'Clover', 1198: 'Flower', 1199: 'Love', 1200: 'Ribbon', 1201: 'Star', 1208: 'Rapid Strike', 1217: 'Galarian', 1243: 'White Striped', 1255: 'Female', 1259: 'Therian', 1285: 'Gigantamax', 1292: 'Gigantamax Single Strike', 1293: 'Gigantamax Rapid Strike',
};
const HISUI = /^(Growlithe|Arcanine|Voltorb|Electrode|Typhlosion|Qwilfish|Sneasel|Samurott|Lilligant|Zorua|Zoroark|Braviary|Sliggoo|Goodra|Avalugg|Decidueye)$/;
const letters = (s: string) => s.normalize('NFD').replace(/♂/g, 'M').replace(/♀/g, 'F').replace(/[^a-z0-9]/gi, '').toUpperCase();
const title = (s: string) => s.toLowerCase().split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function describe(rest: string, base: string, cfru: boolean): string {
  if (cfru && base !== 'UNOWN') {
    // DPE shortens regional forms to one letter.
    const m = /^([AG])(?:_(.+))?$/.exec(rest);
    if (m) return (m[1] === 'A' ? 'Alolan' : 'Galarian') + (m[2] ? ` ${describe(m[2], base, false)}` : '');
  }
  if (rest === 'M' && /^(PUMPKABOO|GOURGEIST)$/.test(base)) return 'Average';
  if (base === 'UNOWN') return WORDS[rest] && rest.length > 1 ? WORDS[rest] : rest;
  if (WORDS[rest]) return WORDS[rest];
  for (const r of ['ALOLA', 'GALAR', 'HISUI', 'PALDEA']) if (rest.startsWith(`${r}_`)) return `${WORDS[r]} ${describe(rest.slice(r.length + 1), base, false)}`;
  if (rest.endsWith('_GMAX')) return `Gigantamax ${title(rest.slice(0, -5))}`;
  if (rest.endsWith('_GIGA')) return `Gigantamax ${title(rest.slice(0, -5))}`;
  return title(rest.replace(/^CAP_/, '').replace(/_(STYLE|FORM|MODE)$/, '')) + (/^CAP_/.test(rest) ? ' Cap' : '');
}

export function nameForms(species: Species[], engine: 'expansion' | 'cfru' | 'vanilla', code: string, types: string[]) {
  const ids = engine === 'vanilla' ? {} : (table[engine] as Record<string, string>);
  const first = new Map<string, Species>(), count = new Map<string, number>();
  const reached = new Map(species.flatMap((s) => s.evolutions.map((e) => [`${s.id}>${e.target}`, e.text] as const)));
  for (const s of species) {
    if (!s.bst || !s.name || /^[?\- ]+$/.test(s.name)) continue;
    const key = letters(s.name), base = first.get(key), known = ids[s.id] && letters(ids[s.id]), parts = known?.startsWith(key) ? ids[s.id].split('_') : null;
    if (parts) { let n = 0, len = 0; while (n < parts.length && len < key.length) len += parts[n++].length; if (len === key.length && n < parts.length) s.form = describe(parts.slice(n).join('_'), key, engine === 'cfru'); }
    if (!base) { first.set(key, s); continue; }
    if (engine === 'cfru') s.form = CFRU[s.id] ?? (s.id >= 1234 && s.id <= 1250 && HISUI.test(s.name) ? 'Hisuian' : s.form);
    if (s.form) continue;
    let twin: Species | undefined;
    const how = reached.get(`${base.id}>${s.id}`) ?? '', xy = / ([XY])$/.exec(how)?.[1];
    if (/^mega/i.test(how)) s.form = `Mega${xy ? ` ${xy}` : ''}`;
    else if (/^gigantamax/i.test(how)) s.form = 'Gigantamax';
    else if (s.bst - base.bst === 100) s.form = /^(KYOGRE|GROUDON)$/.test(key) ? 'Primal' : 'Mega';
    else if ((twin = species.find((x) => x.id !== s.id && x.name === s.name && x.form && x.stats.join() === s.stats.join() && x.types.join() === s.types.join()))) s.form = twin.form;
    else if (s.types.join() !== base.types.join()) s.form = `${s.types.map((t) => types[t]).join(' / ')} form`;
    else { const n = (count.get(key) ?? 1) + 1; count.set(key, n); s.form = `Alternate ${n}`; }
  }
  // The original games each ship one Deoxys form.
  if (engine === 'vanilla' && species[410]?.name === 'Deoxys') species[410].form = { BPEE: 'Speed', BPRE: 'Attack', BPGE: 'Defense' }[code] ?? 'Normal';
}
/** Newer engines list {method 11, mega form, stone}. Reads which stone makes which form, and names the form after it. */
export function readStones(rom: Rom, species: Species[], items: Item[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (let o = 0; o + 8 < rom.size; o += 4) {
    if (rom.bytes[o] !== 11 || rom.bytes[o + 1]) continue;
    const target = species[rom.u16(o + 2)], item = items[rom.u16(o + 4)];
    if (!target?.bst || !item || !/ite([A-Z]| [XYZ])?$/.test(item.name) || letters(item.name).slice(0, 2) !== letters(target.name).slice(0, 2)) continue;
    target.form = `Mega${/ite ?([A-Z])$/.exec(item.name)?.[1].replace(/^/, ' ') ?? ''}`;
    out.set(item.id, [...(out.get(item.id) ?? []), target.id]);
  }
  return out;
}
/** The mega or primal form a held item leads to, or 0. */
export function megaForm(species: Species[], id: number, item: string): number {
  const s = species[id], prefix = letters(item).slice(0, 3);
  const stone = /ite( [XYZ]|[A-Z])?$/.exec(item) && letters(s.name).startsWith(prefix) && !/^(eviolite|meteorite)$/i.test(item);
  const orb = (/^red orb$/i.test(item) && /^groudon$/i.test(s.name)) || (/^blue orb$/i.test(item) && /^kyogre$/i.test(s.name));
  if (!stone && !orb) return 0;
  const want = orb ? 'Primal' : `Mega${/ ([XY])$/.exec(item)?.[0] ?? ''}`;
  const all = species.filter((x) => x.id !== id && x.name === s.name && x.bst > 0);
  return (all.find((x) => x.form === want) ?? all.find((x) => x.form.startsWith(want)))?.id ?? 0;
}
