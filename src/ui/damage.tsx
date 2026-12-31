import { useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { calcStats, damage, NATURES, type Damage, type MoveCategory, type Side, type Stats } from '../core';
import { CalcContext, type Fighter as State } from './calc';
import { monLabel, useDex } from './dex';
import { linkProps } from './routes';
import { R, useTheme } from './theme';
import { Btn, Check, Fold, H2, ItemPic, MonIcon, MonPic, NatureMark, natureOptions, Num, Pane, Pick, SHORT, StatName, Swap, T, TypeTag, Types, usePane, type Option } from './ui';

function useSide(f: State): { side: Side; id: number } {
  const d = useDex(), mega = f.mega ? d.mega(f.species, f.item) : 0, id = mega || f.species, s = d.species[id];
  const ability = d.abilities[mega ? s.abilities[0] : f.ability]?.name ?? '';
  return { id, side: { level: f.level, types: s.types.map((t) => d.types[t]), stats: calcStats(s.stats, f.ivs, f.evs, f.level, f.nature), ability, item: f.item ? d.items[f.item].name : '', boosts: f.boosts, burned: f.burned, hp: Math.max(1, f.hp) / 100, canEvolve: s.evolutions.some((e) => !/mega|gigantamax/i.test(e.text)) } };
}
const pct = (n: number) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, ''));
/** "2 hits" is what matters in play, so say it in words. */
function verdict(r: Damage): string {
  if (!r.hits) return r.notes[0];
  const [best, worst] = r.hits, hits = (n: number) => `${n} ${n === 1 ? 'hit' : 'hits'}`;
  if (best === 1) return worst === 1 ? 'Knocks out in 1 hit' : `${Math.max(1, Math.round(r.ko * 100))}% chance to knock out in 1 hit`;
  return best === worst ? `Knocks out in ${hits(best)}` : `Knocks out in ${best} to ${hits(worst)}`;
}

type Ready = ReturnType<typeof useSide>;
type Which = 0 | 1;
const WHO = ['Your Pokémon', 'Opponent'] as const;
const stage = (n: number) => (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
/** Speed with stages and Choice Scarf. Abilities and weather are left out. */
const speed = ({ side: s }: Ready) => Math.floor(Math.floor(s.stats[5] * stage(s.boosts[5])) * (s.item === 'Choice Scarf' ? 1.5 : 1));

/** What each of a side's four moves does to the other side. */
function useBlows(i: Which, from: Ready, to: Ready, own: Record<number, number>) {
  const d = useDex(), c = useContext(CalcContext), hp = to.side.stats[0];
  return [0, 1, 2, 3].map((k) => {
    const id = c.sides[i].moves[k] ?? 0, m = id ? d.moves[id] : undefined, varies = !!m && m.category !== 'Status' && m.power <= 1, power = varies ? own[id] ?? m!.power : m?.power ?? 0;
    const r = m ? damage(from.side, to.side, { name: m.name, type: d.types[m.type], category: m.category as MoveCategory, power }, { ...c.rules, screen: c.rules.screens[i ? 0 : 1], modern: d.modern }) : null;
    return { k, id, m, varies, r, lo: r?.hits ? (r.rolls[0] / hp) * 100 : 0, hi: r?.hits ? (r.rolls[r.rolls.length - 1] / hp) * 100 : 0 };
  });
}
type Blow = ReturnType<typeof useBlows>[number];
const strongest = (all: Blow[]) => all.reduce<Blow | null>((a, b) => (b.r?.hits && b.lo + b.hi > (a ? a.lo + a.hi : 0) ? b : a), null);
const share = (b: Blow) => (b.lo === b.hi ? `${pct(b.lo)}%` : `${pct(b.lo)}% to ${pct(b.hi)}%`);

export function DamagePage() {
  const d = useDex(), t = useTheme(), c = useContext(CalcContext), a = useSide(c.sides[0]), b = useSide(c.sides[1]), foe = c.foe && d.trainerById.get(c.foe.trainer), [view, setView] = useState('0');
  return <Pane label="Damage calculator"><Body><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><H2>Damage calculator</H2><Btn icon="swap" label="Swap" onPress={c.swap} /></View>
    {foe && <View style={{ backgroundColor: t.card, borderRadius: R, padding: 10, gap: 6 }}><T s={14} c="soft">Facing <T s={14} {...linkProps('trainers', foe.id)} w={600} c="accent">{foe.className} {foe.name}</T></T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{foe.party.map((p, i) => <Pressable key={i} role="button" aria-pressed={c.foe!.slot === i} aria-label={monLabel(d.species[p.species])} onPress={() => c.face(foe, i)} style={{ borderRadius: R, borderWidth: 1, borderColor: c.foe!.slot === i ? t.accent : 'transparent', backgroundColor: c.foe!.slot === i ? t.picked : t.bg, padding: 4 }}><MonIcon id={p.species} size={40} /></Pressable>)}</View></View>}
    <Both>{[<Fighter key="0" i={0} x={a} />, <Fighter key="1" i={1} x={b} />]}</Both>
    <Faster a={a} b={b} />
    <Results a={a} b={b} view={view} set={setView} />
    <Conditions />
    <Fold title="How this is worked out"><T s={14} c="soft" style={{ maxWidth: 720 }}>Uses the {d.modern ? 'current damage formula and type chart, as this game has the Fairy type' : 'original Ruby to LeafGreen damage formula and type chart'}. It counts common items such as Choice Band, Life Orb and type boosters, and common abilities such as Levitate, Huge Power and Thick Fat. Results can be off by a point or two, and hacks may change rules it cannot see.</T></Fold>
  </Body></Pane>;
}
const Body = ({ children }: { children: ReactNode }) => <View style={{ maxWidth: 1180, alignSelf: 'center', width: '100%', gap: 14 }}>{children}</View>;
const useTwo = () => usePane() >= 720;
/** Side by side where there is room, otherwise one above the other. */
const Both = ({ children }: { children: ReactNode[] }) => { const two = useTwo(); return <View style={{ flexDirection: two ? 'row' : 'column', gap: two ? 24 : 10, alignItems: two ? 'flex-start' : 'stretch' }}>{children.map((x, i) => <View key={i} style={two ? { flex: 1, minWidth: 0 } : null}>{x}</View>)}</View>; };

function Faster({ a, b }: { a: Ready; b: Ready }) {
  const d = useDex(), x = speed(a), y = speed(b), name = (r: Ready, own: string) => (a.id === b.id ? own : monLabel(d.species[r.id]));
  return <T style={{ flexShrink: 1 }}>{x === y ? <><T w={600}>Same Speed</T> ({x}), so either can move first.</> : <><T w={600}>{x > y ? name(a, WHO[0]) : name(b, WHO[1])} is faster</T>, {Math.max(x, y)} Speed to {Math.min(x, y)}.</>}</T>;
}

/** The answer: every move, how much HP it takes and how many hits it needs. */
function Results({ a, b, view, set }: { a: Ready; b: Ready; view: string; set: (v: string) => void }) {
  const two = useTwo(), d = useDex(), parts = [<Attack key="0" i={0} from={a} to={b} />, <Attack key="1" i={1} from={b} to={a} />], same = a.id === b.id;
  if (two) return <Both>{parts}</Both>;
  return <View style={{ gap: 14 }}><Swap label="Whose moves" value={view} set={set} fill options={[{ key: '0', title: `${same ? 'Your' : monLabel(d.species[a.id])} attacks` }, { key: '1', title: `${same ? 'Opponent' : monLabel(d.species[b.id])} attacks` }]} />{parts[+view]}</View>;
}
function Attack({ i, from, to }: { i: Which; from: Ready; to: Ready }) {
  const d = useDex(), t = useTheme(), c = useContext(CalcContext), f = c.sides[i], hp = to.side.stats[0], [own, setOwn] = useState<Record<number, number>>({}), blows = useBlows(i, from, to, own), top = strongest(blows), foe = monLabel(d.species[to.id]), two = useTwo();
  // Only moves this Pokémon can know, plus any its trainer gave it.
  const team = i && c.foe ? d.trainerById.get(c.foe.trainer)?.party[c.foe.slot] : undefined, given = team?.species === f.species ? team.moves : f.moves;
  const moves = useMemo((): Option[] => { const can = d.learnable(f.species); return [['0', 'No move'], ...d.moves.filter((m) => m.id && m.name && !/^[-?]+$/.test(m.name) && (can.has(m.id) || given.includes(m.id))).map((m): Option => [String(m.id), m.name]).sort((x, y) => x[1].localeCompare(y[1]))]; }, [d, f.species, given]);
  return <View>
    <View style={{ gap: 2, paddingBottom: 10 }}>{two && <T h={3} s={19} w={600}>{monLabel(d.species[from.id])} attacks {foe}</T>}
      <T c="soft">{top ? `Strongest: ${top.m!.name}. ${verdict(top.r!)}.` : 'None of these moves does damage.'}</T></View>
    {blows.map((x) => <View key={x.k} style={{ gap: 6, borderTopWidth: 1, borderColor: t.line, paddingVertical: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Pick id={`move-${i}-${x.k}`} label={`Move ${x.k + 1}`} hideLabel value={String(x.id)} set={(v) => c.put(i, { moves: [0, 1, 2, 3].map((y) => (y === x.k ? +v : f.moves[y] ?? 0)) })} options={moves} art={(v) => +v ? <TypeTag id={d.moves[+v].type} bare /> : null} /></View>
      {x.varies && (own[x.id] !== undefined || !x.r?.hits) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T s={15}>Power</T><Num id={`power-${i}-${x.k}`} label="Power" value={own[x.id] ?? 0} max={250} set={(v) => setOwn({ ...own, [x.id]: v })} /></View>}
      {x.r && (x.r.hits ? <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 }}><T s={18} w={600}>{share(x)}</T><T s={15} w={x.r.hits[0] === 1 ? 600 : 400}>{verdict(x.r)}</T></View>
        <Health lo={x.lo} hi={x.hi} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T s={13} w={600} c={x.r.effect > 1 ? 'up' : 'down'}>{x.r.effect === 1 ? '' : x.r.effect > 1 ? `+ Super effective, ×${x.r.effect}` : `− Not very effective, ×${x.r.effect}`}</T><T s={13} c="soft">{x.r.rolls[0] === x.r.rolls[x.r.rolls.length - 1] ? x.r.rolls[0] : `${x.r.rolls[0]} to ${x.r.rolls[x.r.rolls.length - 1]}`} of {hp} HP</T></View></> : <T c="soft">{verdict(x.r)}</T>)}
    </View>)}
  </View>;
}
/** The target's HP bar: solid is always lost, faded is lost on a good roll, and the rest is left. */
function Health({ lo, hi }: { lo: number; hi: number }) {
  const t = useTheme(), part = (w: number, o: number) => <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, w)}%`, backgroundColor: t.pop, opacity: o }} />;
  return <View style={{ height: 8, borderRadius: 4, backgroundColor: t.line, overflow: 'hidden' }}>{part(hi, 0.45)}{part(lo, 1)}</View>;
}

function Conditions() {
  const c = useContext(CalcContext), w = usePane(), r = c.rules, sky: Option[] = [['', 'Clear'], ['Sun', 'Harsh sunlight'], ['Rain', 'Rain'], ['Sand', 'Sandstorm'], ['Snow', 'Hail or snow']];
  const note = [r.weather ? sky.find(([k]) => k === r.weather)![1] : 'Clear weather', r.doubles ? 'double battle' : 'single battle', r.crit && 'critical hits', (r.screens[0] || r.screens[1]) && 'screens up'].filter(Boolean).join(', ');
  return <Fold title="Weather and battle conditions" note={note}><View style={{ gap: 6 }}>
    <View style={{ flexDirection: 'row', width: Math.min(260, w) }}><Pick id="weather" label="Weather" value={r.weather} set={(v) => c.rule({ weather: v as 'Sun' })} options={sky} /></View>
    <Check label="Double battle" value={r.doubles} set={(doubles) => c.rule({ doubles })} /><Check label="Every hit is a critical hit" value={r.crit} set={(crit) => c.rule({ crit })} />
    <Check label="Reflect or Light Screen protects your Pokémon" value={r.screens[0]} set={(v) => c.rule({ screens: [v, r.screens[1]] })} /><Check label="Reflect or Light Screen protects the opponent" value={r.screens[1]} set={(v) => c.rule({ screens: [r.screens[0], v] })} /></View></Fold>;
}

/** One side: who it is up front, and the finer details folded away. */
function Fighter({ i, x }: { i: Which; x: Ready }) {
  const d = useDex(), t = useTheme(), c = useContext(CalcContext), f = c.sides[i], s = d.species[f.species], mega = d.mega(f.species, f.item), put = (k: 'ivs' | 'evs' | 'boosts', n: number, v: number) => c.put(i, { [k]: f[k].map((y, j) => (j === n ? v : y)) as Stats });
  const mons = useMemo(() => d.listed.map((y): Option => [String(y.id), monLabel(y)]), [d]), items = useMemo((): Option[] => [['0', 'No item'], ...d.items.filter((y) => y.id && y.holdable && y.name).map((y): Option => [String(y.id), y.name]).sort((p, q) => p[1].localeCompare(q[1]))], [d]);
  const abilities = useMemo((): Option[] => { const own = [...new Set([...s.abilities, s.hiddenAbility])].filter(Boolean); return [...own, ...d.abilities.map((_, n) => n).filter((n) => n && !own.includes(n))].map((n): Option => [String(n), d.abilities[n]?.name ?? '']).filter(([, n]) => n && !/^-+$/.test(n)); }, [d, s]);
  const step = (label: string, icon: string, to: number, k: number) => <Pressable role="button" aria-label={label} onPress={() => put('boosts', k, Math.max(-6, Math.min(6, to)))} style={{ width: 30, height: 32, alignItems: 'center', justifyContent: 'center' }}><T s={18} w={600} c="soft">{icon}</T></Pressable>;
  const evs = f.evs.map((v, k) => (v ? `${v} ${SHORT[k]}` : '')).filter(Boolean), stages = f.boosts.map((v, k) => (v ? `${v > 0 ? '+' : ''}${v} ${SHORT[k]}` : '')).filter(Boolean);
  const note = [d.abilities[f.ability]?.name, NATURES[f.nature], evs.length ? `${evs.join(', ')} EVs` : 'no EVs', ...stages, f.burned && 'burned', f.hp < 100 && `${f.hp}% HP`].filter(Boolean).join(', ');
  const lv = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><T s={14} c="soft">Lv.</T><Num id={`level-${i}`} label="Level" value={f.level} max={100} min={1} width={42} set={(level) => c.put(i, { level })} /></View>;
  return <View style={{ backgroundColor: t.card, borderRadius: R, padding: 12, gap: 8 }}>
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><MonPic id={x.id} size={80} /><View style={{ flex: 1, minWidth: 0, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><T s={13} c="soft" style={{ flex: 1 }}>{WHO[i]}</T><Types ids={d.species[x.id].types} bare /></View>
      <View style={{ flexDirection: 'row' }}><Pick id={`mon-${i}`} label={WHO[i]} hideLabel value={String(f.species)} set={(v) => c.choose(i, +v)} options={mons} /></View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{lv}<Pick id={`item-${i}`} label="Held item" hideLabel value={String(f.item)} set={(v) => c.put(i, { item: +v, mega: false })} options={items} art={(v) => +v ? <ItemPic id={+v} size={22} /> : null} /></View></View></View>
    {mega > 0 && <Check label={`Use ${monLabel(d.species[mega])}`} value={f.mega} set={(v) => c.put(i, { mega: v })} />}
    <Fold title="Stats and ability" note={note}><View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}><Pick id={`ability-${i}`} label="Ability" value={String(f.ability)} set={(v) => c.put(i, { ability: +v })} options={abilities} /><Pick id={`nature-${i}`} label="Nature" value={String(f.nature)} set={(v) => c.put(i, { nature: +v })} options={natureOptions} after={(v) => <NatureMark n={+v} />} /></View>
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>{['', 'IV', 'EV', 'Boost', 'Stat'].map((h, k) => <T key={k} s={13} c="soft" style={k === 0 ? { width: 44 } : k === 3 ? { flex: 1, textAlign: 'center' } : { width: k === 4 ? 40 : 46, textAlign: k === 4 ? 'right' : 'center' }}>{h}</T>)}</View>
        {SHORT.map((n, k) => <View key={n} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><StatName i={k} nature={f.nature} style={{ width: 44 }} /><Num id={`iv-${i}-${k}`} label={`${n} IV`} value={f.ivs[k]} max={31} set={(v) => put('ivs', k, v)} /><Num id={`ev-${i}-${k}`} label={`${n} EV`} value={f.evs[k]} max={252} set={(v) => put('evs', k, v)} />
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>{k > 0 && <>{step(`Lower ${n}`, '−', f.boosts[k] - 1, k)}<T s={15} w={f.boosts[k] ? 600 : 400} c={f.boosts[k] > 0 ? 'up' : f.boosts[k] < 0 ? 'down' : 'soft'} style={{ width: 24, textAlign: 'center' }}>{f.boosts[k] > 0 ? `+${f.boosts[k]}` : f.boosts[k]}</T>{step(`Raise ${n}`, '+', f.boosts[k] + 1, k)}</>}</View><T s={15} w={600} style={{ width: 40, textAlign: 'right' }}>{x.side.stats[k]}</T></View>)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}><Check label="Burned" value={f.burned} set={(burned) => c.put(i, { burned })} /><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T>HP left</T><Num id={`hp-${i}`} label="HP left, percent" value={f.hp} max={100} set={(hp) => c.put(i, { hp })} /><T>%</T></View></View></View></Fold>
  </View>;
}
