/** Collects every team a boss can bring under one entry: first battle, rematches, difficulty settings and starter variants. */
import type { Boss, BossFight, BossGroup, GameMap, Gym, LevelCap, Species, Trainer } from './model';
import type { Rom } from './rom';

const peak = (t: Trainer) => Math.max(...t.party.map((p) => p.level));
const roster = (t: Trainer) => t.party.map((p) => p.species);
const content = (t: Trainer) => JSON.stringify(t.party.map((p) => [p.species, p.level, p.item, p.moves, p.ability, p.nature]));

/** The type a trainer is built around, or -1 when no type covers `share` of the party. */
export function specialty(teams: Trainer[], species: Species[], share: number): number {
  const count = new Map<number, number>();
  let total = 0;
  for (const t of teams) for (const p of t.party) { total++; [...new Set(species[p.species].types)].forEach((x, i) => count.set(x, (count.get(x) ?? 0) + (i ? 0.99 : 1))); }
  const [best] = [...count].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= total * share ? best[0] : -1;
}

/** What the original games say each specialist uses. Only believed when the team still fits it. */
const KNOWN: Record<string, string> = { brock: 'Rock', roxanne: 'Rock', lorelei: 'Ice', agatha: 'Ghost', lance: 'Dragon', koga: 'Poison', mirskle: 'Grass', juan: 'Water', wallace: 'Water', glacia: 'Ice', bruno: 'Fighting', misty: 'Water', giovanni: 'Ground', winona: 'Flying', norman: 'Normal', brawly: 'Fighting', wattson: 'Electric', flannery: 'Fire', sidney: 'Dark', phoebe: 'Ghost', drake: 'Dragon' };
export function specialistType(t: Trainer[], species: Species[], types: string[], share: number): number {
  const known = types.indexOf(KNOWN[t[0]?.name.toLowerCase()] ?? '-');
  return known >= 0 && t[0].party.filter((p) => species[p.species].types.includes(known)).length >= t[0].party.length * 0.3 ? known : specialty(t, species, share);
}

/** A leader's own type. A few leaders mix types, so the rest of the gym breaks ties. */
export function gymType(g: Gym, trainer: (id: number) => Trainer | null | undefined, species: Species[], types: string[]): number {
  const get = (ids: number[]) => ids.map(trainer).filter((x): x is Trainer => !!x), leaders = get(g.leaders);
  return specialistType([...leaders, ...leaders, ...leaders, ...get(g.trainers)], species, types, 0.3);
}

/** Newer hacks list the real level cap after each story flag. Finds that table by its shape: badge flags in order with rising levels. */
export function findLevelCaps(rom: Rom, badgeFlag: number, flagMap: (flag: number) => number): LevelCap[] {
  const at = (o: number) => [rom.u32(o), rom.u32(o + 4)], fine = (o: number) => { const [f, v] = at(o); return f > 0 && f < 0x4000 && v > 1 && v <= 100; };
  for (let o = 0; o + 64 < rom.size; o += 4) {
    if (rom.u8(o) !== (badgeFlag & 255) || rom.u32(o) !== badgeFlag || !fine(o)) continue;
    let a = o, b = o + 8;
    while (fine(a - 8) && at(a - 8)[1] <= at(a)[1]) a -= 8;
    while (fine(b) && at(b)[1] >= at(b - 8)[1]) b += 8;
    const rows = [...Array((b - a) / 8).keys()].map((i) => at(a + i * 8)), badges = rows.filter(([f]) => f >= badgeFlag && f < badgeFlag + 8).map(([f]) => f - badgeFlag);
    if (badges.length === 8 && badges.every((x, i) => x === i)) return rows.map(([f, level]) => ({ level, badge: f >= badgeFlag && f < badgeFlag + 8 ? f - badgeFlag + 1 : 0, map: flagMap(f) }));
  }
  return [];
}

export function groupBosses(list: { group: BossGroup; trainer: Trainer }[], order: BossGroup[], maps: GameMap[], species: Species[], types: string[], gyms: Gym[], caps: LevelCap[]): Boss[] {
  const byBoss = new Map<string, { group: BossGroup; teams: Trainer[] }>();
  for (const { group, trainer } of list) {
    // Some hacks number a rival's battles in their name.
    const name = trainer.name.replace(/^(Rival) \d+$/, '$1'), k = `${group}|${name}`;
    if (!byBoss.has(k)) byBoss.set(k, { group, teams: [] });
    byBoss.get(k)!.teams.push(trainer);
  }
  const area = (t: Trainer) => maps[t.maps[0]]?.area ?? '', out: Boss[] = [];
  for (const { group, teams } of byBoss.values()) {
    const main = teams.filter((t) => !t.rematch), top = Math.max(0, ...main.map(peak));
    // Leftovers from the original game: unused teams weaker than the boss's real ones, or cut-down copies of them.
    const same = (a: Trainer, b: Trainer) => [a, b].map((t) => t.party.map((p) => `${p.species}.${p.level}`).sort().join()).every((x, _, l) => x === l[0]);
    const real = teams.filter((t) => !t.rematch || !main.length || (!main.some((m) => same(m, t)) && ( peak(t) > top || main.some((m) => m.maps[0] === t.maps[0] && peak(m) === peak(t) && !(roster(t).every((s) => roster(m).includes(s)) && content(m) !== content(t) && roster(t).length < roster(m).length)))));
    // Starter variants of a team that depends on the difficulty depend on it too.
    for (const t of real) if (t.rematch && !t.difficulty) t.difficulty = main.find((m) => m.difficulty && m.maps[0] === t.maps[0] && peak(m) === peak(t))?.difficulty ?? '';
    const unique: Trainer[] = [], seen = new Map<string, Trainer>();
    for (const t of real) {
      const k = `${t.maps[0]}|${content(t)}`, twin = seen.get(k);
      if (!twin) { seen.set(k, t); unique.push(t); }
      else if (t.difficulty && twin.difficulty) twin.difficulty += `, ${t.difficulty}`;
    }
    unique.sort((a, b) => Number(a.rematch) - Number(b.rematch) || peak(a) - peak(b) || a.id - b.id);
    const groups: Trainer[][] = [], words = (t: Trainer) => (t.difficulty ? t.difficulty.split(', ') : []);
    for (const t of unique) {
      const home = groups.find((g) => g[0].maps[0] === t.maps[0] && (g.every((x) => x.difficulty && t.difficulty && !words(x).some((w) => words(t).includes(w))) || g.some((x) => peak(x) === peak(t) && (x.difficulty ?? '') === (t.difficulty ?? ''))));
      if (home) home.push(t); else groups.push([t]);
    }
    groups.sort((a, b) => Math.max(...a.map(peak)) - Math.max(...b.map(peak)));
    const places = new Map<string, number>();
    for (const g of groups) places.set(area(g[0]), (places.get(area(g[0])) ?? 0) + 1);
    const nth = new Map<string, number>(), RANK = ['Vanilla', 'Difficult', 'Expert', 'Insane'];
    const span = (t: Trainer) => { const w = RANK.filter((r) => words(t).includes(r)); return w.length > 2 && RANK.indexOf(w[w.length - 1]) - RANK.indexOf(w[0]) === w.length - 1 ? `${w[0]} to ${w[w.length - 1]}` : w.join(', '); };
    const fights: BossFight[] = groups.map((g) => {
      const a = area(g[0]), n = (nth.get(a) ?? 0) + 1; nth.set(a, n);
      const level = Math.max(...g.map(peak)), first = group === 'Gym Leaders' && n === 1 && gyms.some((x) => x.badge && g.some((t) => x.leaders.includes(t.id)));
      const label = first ? 'Gym battle' : n === 1 ? (places.get(a)! > 1 && /Elite|Champion/.test(group) ? 'First battle' : a) : /Gym|Elite|Champion/.test(group) || g.every((t) => t.rematch) ? `Rematch${places.get(a)! > 2 ? ` ${n - 1}` : ''}` : `${a}, level ${level}`;
      g.sort((x, y) => RANK.findIndex((r) => words(x).includes(r)) - RANK.findIndex((r) => words(y).includes(r)) || x.id - y.id);
      const names = g.map((t) => {
        if (words(t).length && g.every((x) => x === t || x.difficulty !== t.difficulty)) return span(t);
        const own = roster(t).filter((s) => !g.some((x) => x !== t && x.difficulty === t.difficulty && roster(x).includes(s))), high = [...t.party].reverse().sort((x, y) => y.level - x.level).map((p) => p.species);
        const pick = high.find((s) => own.includes(s)) ?? high[0];
        const s = species[pick], label = s.form ? `${s.form} ${s.name}` : s.name;
        return g.length === 1 ? 'Team' : new Set(g.map((x) => x.difficulty ?? '')).size > 1 ? `${label}, ${span(t)}` : `${label} team`;
      });
      const labels = names.map((x, i) => { const same = names.slice(0, i).filter((y) => y === x).length; return same ? `${x} ${same + 1}` : x; });
      const cap = caps.map((c) => c.level).filter((l) => l >= level).sort((x, y) => x - y)[0];
      return { label, map: g[0].maps[0], cap: cap ?? level, teams: g.map((t, i) => ({ trainer: t.id, label: labels[i], cap: cap ?? peak(t) })) };
    });
    if (!fights.length) continue;
    const lead = groups[0][0], gym = gyms.find((g) => g.badge && fights[0].teams.some((t) => g.leaders.includes(t.trainer)));
    out.push({ id: 0, group, name: lead.name.replace(/^(Rival) \d+$/, '$1'), className: lead.className, pic: lead.pic, badge: gym?.badge ?? 0, type: gym ? gym.type : /Elite|Gym/.test(group) ? specialistType(groups[0], species, types, 0.5) : -1, fights });
  }
  out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || (a.badge || 99) - (b.badge || 99) || a.fights[0].cap - b.fights[0].cap);
  out.forEach((b, i) => { b.id = i + 1; });
  return out;
}
