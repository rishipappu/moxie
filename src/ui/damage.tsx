import { useContext, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { calcStats, damage, NATURES, type Damage, type MoveCategory, type Side, type Stats } from '../core';
import { CalcContext, type Fighter } from './calc';
import { monLabel, useDex } from './dex';
import { linkProps } from './routes';
import { useTheme } from './theme';
import { Btn, Check, H2, H3, ItemPic, MonIcon, MonPic, Num, Pane, Pick, SHORT, T, TypeTag, Types, usePane, type Option } from './ui';

function useSide(f: Fighter): { side: Side; id: number } {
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

export function DamagePage() {
  const d = useDex(), t = useTheme(), c = useContext(CalcContext), a = useSide(c.sides[0]), b = useSide(c.sides[1]), foe = c.foe && d.trainerById.get(c.foe.trainer);
  return <Pane label="Damage calculator"><View style={{ maxWidth: 1180, alignSelf: 'center', width: '100%', gap: 18 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}><H2>Damage calculator</H2><Btn icon="swap" label="Swap sides" onPress={c.swap} /></View>
    {foe && <View style={{ backgroundColor: t.card, borderRadius: 16, padding: 12, gap: 6 }}><T>Facing <T {...linkProps('trainers', foe.id)} w={600} c="accent">{foe.className} {foe.name}</T>. Choose which Pokémon to battle.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{foe.party.map((p, i) => <Pressable key={i} role="button" aria-pressed={c.foe!.slot === i} aria-label={monLabel(d.species[p.species])} onPress={() => c.face(foe, i)} style={{ borderWidth: 2, borderColor: c.foe!.slot === i ? t.accent : t.line, backgroundColor: c.foe!.slot === i ? t.picked : t.bg, borderRadius: 12, padding: 4 }}><MonIcon id={p.species} size={40} /></Pressable>)}</View></View>}
    <Results a={a} b={b} />
    <Conditions />
    <Setup a={a} b={b} />
    <T s={14} c="soft" style={{ maxWidth: 720 }}>Uses the {d.modern ? 'current damage formula and type chart, as this game has the Fairy type' : 'original Ruby to LeafGreen damage formula and type chart'}. It counts common items such as Choice Band, Life Orb and type boosters, and common abilities such as Levitate, Huge Power and Thick Fat. Results can be off by a point or two, and hacks may change rules it cannot see.</T>
  </View></Pane>;
}
type Ready = ReturnType<typeof useSide>;
const pair = (w: number) => ({ flexDirection: w >= 720 ? 'row' as const : 'column' as const, gap: 16, alignItems: 'stretch' as const });

function Results({ a, b }: { a: Ready; b: Ready }) { const w = usePane(); return <View style={pair(w)}><Attack i={0} from={a} to={b} /><Attack i={1} from={b} to={a} /></View>; }
function Attack({ i, from, to }: { i: 0 | 1; from: Ready; to: Ready }) {
  const d = useDex(), t = useTheme(), c = useContext(CalcContext), f = c.sides[i], hp = to.side.stats[0], [own, setOwn] = useState<Record<number, number>>({});
  const moves = useMemo((): Option[] => [['0', 'No move'], ...d.moves.filter((m) => m.id && m.name && !/^[-?]+$/.test(m.name)).map((m): Option => [String(m.id), m.name]).sort((x, y) => x[1].localeCompare(y[1]))], [d]);
  return <View style={{ flex: 1, minWidth: 0, backgroundColor: t.card, borderRadius: 20, padding: 14, gap: 10 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><MonPic id={from.id} size={88} /><View style={{ flex: 1, minWidth: 0, gap: 4 }}><T s={20} w={600}>{monLabel(d.species[from.id])}</T><Types ids={d.species[from.id].types} /><T s={15} c="soft">attacks {monLabel(d.species[to.id])}, {hp} HP</T></View></View>
    {[0, 1, 2, 3].map((k) => {
      const id = f.moves[k] ?? 0, m = d.moves[id], varies = m && m.category !== 'Status' && m.power <= 1, power = varies ? own[id] ?? m.power : m?.power ?? 0;
      const r = id && m ? damage(from.side, to.side, { name: m.name, type: d.types[m.type], category: m.category as MoveCategory, power }, { ...c.rules, screen: c.rules.screens[i ? 0 : 1], modern: d.modern }) : null;
      const lo = r ? (r.rolls[0] / hp) * 100 : 0, hi = r ? (r.rolls[r.rolls.length - 1] / hp) * 100 : 0;
      return <View key={k} style={{ gap: 5, borderTopWidth: 1, borderColor: t.line, paddingTop: 10 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Pick id={`move-${i}-${k}`} label="Move" hideLabel value={String(id)} set={(v) => c.put(i, { moves: [0, 1, 2, 3].map((x) => (x === k ? +v : f.moves[x] ?? 0)) })} options={moves} />{!!m && !!id && <TypeTag id={m.type} />}</View>
        {varies && (own[id] !== undefined || !r?.hits) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T s={15}>Power</T><Num id={`power-${i}-${k}`} label="Power" value={own[id] ?? 0} max={250} set={(v) => setOwn({ ...own, [id]: v })} /></View>}
        {r && <><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><T s={22} w={600}>{!r.hits ? '0%' : lo === hi ? `${pct(lo)}%` : `${pct(lo)}% to ${pct(hi)}%`}</T>{!!r.hits && <T s={15} c="soft">{lo === hi ? r.rolls[0] : `${r.rolls[0]} to ${r.rolls[r.rolls.length - 1]}`} HP</T>}</View>
          {!!r.hits && <View style={{ height: 12, borderRadius: 6, backgroundColor: t.line, overflow: 'hidden' }}><View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, hi)}%`, backgroundColor: t.pop, opacity: 0.45 }} /><View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, lo)}%`, backgroundColor: t.pop }} /></View>}
          <T s={15} w={600}>{verdict(r)}{r.hits && r.effect !== 1 ? `, ${r.effect > 1 ? 'super effective' : 'not very effective'}` : ''}</T></>}
      </View>;
    })}
  </View>;
}
function Conditions() {
  const c = useContext(CalcContext), w = usePane();
  return <View><H3>Battle conditions</H3><View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, rowGap: 6, alignItems: 'center' }}>
    <View style={{ flexDirection: 'row', width: Math.min(220, w) }}><Pick id="weather" label="Weather" value={c.rules.weather} set={(v) => c.rule({ weather: v as 'Sun' })} options={[['', 'Clear'], ['Sun', 'Harsh sunlight'], ['Rain', 'Rain'], ['Sand', 'Sandstorm'], ['Snow', 'Hail or snow']]} /></View>
    <Check label="Critical hit" value={c.rules.crit} set={(crit) => c.rule({ crit })} /><Check label="Double battle" value={c.rules.doubles} set={(doubles) => c.rule({ doubles })} />
    <Check label="Screen on the left side" value={c.rules.screens[0]} set={(v) => c.rule({ screens: [v, c.rules.screens[1]] })} /><Check label="Screen on the right side" value={c.rules.screens[1]} set={(v) => c.rule({ screens: [c.rules.screens[0], v] })} /></View></View>;
}
function Setup({ a, b }: { a: Ready; b: Ready }) { const w = usePane(); return <View style={pair(w)}><Edit i={0} x={a} /><Edit i={1} x={b} /></View>; }
function Edit({ i, x }: { i: 0 | 1; x: Ready }) {
  const d = useDex(), t = useTheme(), c = useContext(CalcContext), f = c.sides[i], s = d.species[f.species], mega = d.mega(f.species, f.item), put = (k: 'ivs' | 'evs' | 'boosts', n: number, v: number) => c.put(i, { [k]: f[k].map((y, j) => (j === n ? v : y)) as Stats });
  const mons = useMemo(() => d.listed.map((y): Option => [String(y.id), monLabel(y)]), [d]), items = useMemo((): Option[] => [['0', 'No item'], ...d.items.filter((y) => y.id && y.holdable && y.name).map((y): Option => [String(y.id), y.name]).sort((p, q) => p[1].localeCompare(q[1]))], [d]);
  const abilities = useMemo((): Option[] => { const own = [...new Set([...s.abilities, s.hiddenAbility])].filter(Boolean); return [...own, ...d.abilities.map((_, n) => n).filter((n) => n && !own.includes(n))].map((n): Option => [String(n), d.abilities[n]?.name ?? '']).filter(([, n]) => n && !/^-+$/.test(n)); }, [d, s]);
  const step = (label: string, icon: string, to: number, k: number) => <Pressable role="button" aria-label={label} onPress={() => put('boosts', k, Math.max(-6, Math.min(6, to)))} style={{ width: 30, height: 40, alignItems: 'center', justifyContent: 'center' }}><T s={20} w={600} c="accent">{icon}</T></Pressable>;
  return <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
    <H3>{i ? 'Right side' : 'Left side'}</H3>
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}><Pick id={`mon-${i}`} label="Pokémon" value={String(f.species)} set={(v) => c.choose(i, +v)} options={mons} art={(v) => <MonIcon id={+v} size={34} />} /><View style={{ gap: 3 }}><T s={14} c="soft">Level</T><Num id={`level-${i}`} label="Level" value={f.level} max={100} min={1} set={(level) => c.put(i, { level })} /></View></View>
    <View style={{ flexDirection: 'row', gap: 10 }}><Pick id={`ability-${i}`} label="Ability" value={String(f.ability)} set={(v) => c.put(i, { ability: +v })} options={abilities} /><Pick id={`nature-${i}`} label="Nature" value={String(f.nature)} set={(v) => c.put(i, { nature: +v })} options={NATURES.map((n, k) => [String(k), n])} /></View>
    <View style={{ flexDirection: 'row' }}><Pick id={`item-${i}`} label="Held item" value={String(f.item)} set={(v) => c.put(i, { item: +v, mega: false })} options={items} art={(v) => +v ? <ItemPic id={+v} size={24} /> : null} /></View>
    {mega > 0 && <Check label={`Use ${monLabel(d.species[mega])}`} value={f.mega} set={(v) => c.put(i, { mega: v })} />}
    <View style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', gap: 6 }}>{['', 'IV', 'EV', 'Stage', 'Stat'].map((h, k) => <T key={k} s={14} c="soft" style={k === 0 ? { width: 34 } : k === 3 ? { flex: 1, textAlign: 'center' } : { width: k === 4 ? 42 : 56, textAlign: k === 4 ? 'right' : 'center' }}>{h}</T>)}</View>
      {SHORT.map((n, k) => <View key={n} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><T s={15} style={{ width: 34 }}>{n}</T><Num id={`iv-${i}-${k}`} label={`${n} IV`} value={f.ivs[k]} max={31} width={56} set={(v) => put('ivs', k, v)} /><Num id={`ev-${i}-${k}`} label={`${n} EV`} value={f.evs[k]} max={252} width={56} set={(v) => put('evs', k, v)} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>{k > 0 && k < 5 && <>{step(`Lower ${n}`, '−', f.boosts[k] - 1, k)}<T s={15} w={600} style={{ width: 26, textAlign: 'center', color: f.boosts[k] ? t.accent : t.ink }}>{f.boosts[k] > 0 ? `+${f.boosts[k]}` : f.boosts[k]}</T>{step(`Raise ${n}`, '+', f.boosts[k] + 1, k)}</>}</View><T w={600} style={{ width: 42, textAlign: 'right' }}>{x.side.stats[k]}</T></View>)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}><Check label="Burned" value={f.burned} set={(burned) => c.put(i, { burned })} /><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T>HP left</T><Num id={`hp-${i}`} label="HP left, percent" value={f.hp} max={100} set={(hp) => c.put(i, { hp })} /><T>%</T></View></View>
  </View>;
}
