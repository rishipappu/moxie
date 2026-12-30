import type { Boss, BossFight, RomData } from '../core';
import { hoenn, imperium } from './hoenn';
import { kanto } from './kanto';
import type { Guide, Step } from './types';
import { unbound } from './unbound';
export type { Guide, Step } from './types';

export type Piece = string | { kind: 'place' | 'item' | 'mon' | 'gym'; id: number; label: string };
export interface Stop { title: string; pieces: Piece[]; fights: { boss: Boss; fight: BossFight }[]; more?: string; cap: number; map: number }

const flat = (s: string) => s.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
const OUTSIDE = new Set([1, 2, 3, 6]);

/** Finds a place by name, preferring the outdoor map when several share it. */
export function findPlace(d: RomData, name: string): number {
  const want = flat(name), exact = d.maps.filter((m) => flat(m.area) === want || flat(m.name) === want);
  const pool = exact.length ? exact : d.maps.filter((m) => flat(m.name).startsWith(want));
  return (pool.find((m) => OUTSIDE.has(m.type)) ?? pool.find((m) => d.encounters.some((e) => e.map === m.index)) ?? pool[0])?.index ?? -1;
}
function findItem(d: RomData, name: string): number {
  const hm = /^HM0?(\d)$/.exec(name);
  if (hm) return d.tmhm.find((t) => /^HM/.test(t.label) && +t.label.slice(2) === +hm[1])?.item ?? d.items.find((i) => i.name === name)?.id ?? 0;
  return d.items.find((i) => flat(i.name) === flat(name))?.id ?? 0;
}
export function findFight(d: RomData, ref: string): { boss: Boss; fight: BossFight } | null {
  const [who, where = ''] = ref.split('@'), group = { Rival: 'Rivals', Champion: 'Champion' }[who], at = flat(where);
  const lists = d.bosses.filter((b) => (group ? b.group === group : flat(b.name) === flat(who)));
  for (const boss of lists) {
    const fight = boss.fights.find((f) => (!at ? true : at === 'gym' ? f.label === 'Gym battle' : /^level/.test(at) ? flat(f.label).includes(at) : flat(d.maps[f.map]?.name ?? '').includes(at) || flat(d.maps[f.map]?.area ?? '').includes(at)));
    if (fight) return { boss, fight };
  }
  return null;
}

export function pickGuide(d: RomData): Guide | null {
  const has = (area: string) => d.maps.some((m) => m.area === area);
  if (has('Dresco Town') && has('Crater Town')) return unbound;
  if (d.bosses.some((b) => b.name === 'Dawn') && d.levelCaps.length && has('Rustboro City')) return imperium;
  if (/^BP[RG]/.test(d.code) && has('Pallet Town') && d.bosses.some((b) => b.name === 'Brock')) return kanto;
  if (has('Rustboro City') && d.bosses.some((b) => b.name === 'Roxanne')) return hoenn({ AXVE: 'R', AXPE: 'S' }[d.code] ?? 'E');
  return null;
}

export function walkthrough(d: RomData): { guide: Guide; stops: Stop[] } {
  const known = pickGuide(d);
  const guide: Guide = known ?? { name: d.title, note: 'There is no written walkthrough for this hack, so this lists its gyms and bosses from lowest to highest level.', steps: [] };
  const read = (s: Step): Stop => {
    let map = -1;
    const pieces = s.text.split(/(\[\[[^\]]+\]\])/).filter(Boolean).map((p): Piece => {
      const m = /^\[\[(place|item|mon|gym):([^|\]]+)(?:\|([^\]]+))?\]\]$/.exec(p);
      if (!m) return p;
      const [, kind, name, label = name] = m, id = kind === 'place' ? findPlace(d, name) : kind === 'item' ? findItem(d, name) || -1 : d.species.find((x) => x.bst && flat(x.name) === flat(name))?.id ?? -1;
      if (kind === 'place' && map < 0) map = id;
      return id < 0 ? label : { kind: kind as 'place', id, label };
    });
    const fights = (s.fights ?? []).map((f) => findFight(d, f)).filter((x): x is NonNullable<typeof x> => !!x);
    return { title: s.title, pieces, fights, more: s.more, cap: Math.max(0, ...fights.map((f) => f.fight.cap)), map: fights[0]?.fight.map ?? map };
  };
  if (known) return { guide, stops: known.steps.map(read) };
  const all = d.bosses.flatMap((boss) => boss.fights.filter((f) => !/^Rematch/.test(f.label)).map((fight) => ({ boss, fight }))).sort((a, b) => a.fight.cap - b.fight.cap);
  return { guide, stops: all.map(({ boss, fight }) => ({ title: `${/Leader/.test(boss.className) && boss.badge ? `Win the ${d.gyms.find((g) => g.badge === boss.badge)?.badgeName ?? `Badge ${boss.badge}`}` : 'Beat ' + boss.name}`, pieces: [`${boss.className} ${boss.name} is at `, { kind: 'place', id: fight.map, label: d.maps[fight.map]?.name ?? '' }, '.'], fights: [{ boss, fight }], cap: fight.cap, map: fight.map })) };
}
