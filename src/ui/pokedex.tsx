/** The Pokédex. Its entry page follows the order and look of Pokémon Database. */
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { calcStats, STAT_NAMES, type Species, type Stats } from '../core';
import { matcher, monLabel, useDex } from './dex';
import { linkProps } from './routes';
import { R, useTheme } from './theme';
import { A, Check, Fold, H3, Icon, ItemLink, ListPane, Mid, MonIcon, MonPic, MoveTable, natureOptions, NatureMark, Num, Pick, Row, Search, Split, StatBars, StatName, T, typeColor, TypeTag, Types, usePane, Val, type Option } from './ui';

const SORTS: Option[] = [['dex', 'Dex number'], ['name', 'Name'], ['bst', 'Base stat total'], ...STAT_NAMES.map((s, i): Option => [String(i), s])];
const no = (n: number) => `#${String(n).padStart(3, '0')}`;
/** Pokémon Database's order. */
const LISTED = { Normal: 1, Fire: 1, Water: 1, Electric: 1, Grass: 1, Ice: 1, Fighting: 1, Poison: 1, Ground: 1, Flying: 1, Psychic: 1, Bug: 1, Rock: 1, Ghost: 1, Dragon: 1, Dark: 1, Steel: 1, Fairy: 1 };
/** Type names as words need lighter or darker versions of the tag colors, depending on the page behind them. */
const LIGHT: Record<string, string> = { Dark: '#c09a84', Ghost: '#a5a5ee', Fighting: '#ec8a78', Poison: '#dd8fd0', Dragon: '#a99cff', Fire: '#ff7a5e' };
const typeInk = (n: string, dark: boolean) => dark ? LIGHT[n] ?? typeColor(n) : `#${[1, 3, 5].map((i) => Math.round(parseInt(typeColor(n).slice(i, i + 2), 16) * 0.55).toString(16).padStart(2, '0')).join('')}`;
export const typeOptions = (types: string[]): Option[] => [['', 'All types'], ...types.map((t, i): Option => [String(i), t]).filter(([, t]) => t in LISTED || t === 'Stellar')];

export function Pokedex({ id }: { id: number | null }) {
  const d = useDex(), [q, setQ] = useState(''), [type, setType] = useState(''), [sort, setSort] = useState('dex'), [wild, setWild] = useState(false);
  const text = useMemo(() => new Map(d.listed.map((s) => [s.id, `${monLabel(s)} ${no(s.dex)} ${s.dex} ${s.types.map((t) => d.types[t]).join(' ')} ${[...s.abilities, s.hiddenAbility].map((a) => (a ? d.abilities[a]?.name : '')).join(' ')}`])), [d]);
  const list = useMemo(() => {
    const hit = matcher(q), stat = Number(sort);
    return d.listed.filter((s) => hit(text.get(s.id)!) && (!type || s.types.includes(+type)) && (!wild || d.foundAt.has(s.id)))
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'bst' ? b.bst - a.bst : sort === 'dex' ? (a.dex || 9999) - (b.dex || 9999) : b.stats[stat] - a.stats[stat]) || a.id - b.id);
  }, [d, q, type, sort, wild, text]);
  const s = d.species[id ?? -1]?.bst ? d.species[id!] : list[0] ?? d.listed[0];
  return <Split open={id !== null} tab="dex" k={s.id} list={<ListPane data={list} id={(x) => x.id} count={`${list.length} Pokémon`} empty="No Pokémon match. Try a shorter search or another type."
    head={<><Search id="dex-search" value={q} set={setQ} hint="Search name, number, type or ability" /></>} on={[type && d.types[+type], sort !== 'dex' && `by ${SORTS.find(([k]) => k === sort)![1].toLowerCase()}`, wild && 'on a map']}
    filters={<><View style={{ flexDirection: 'row', gap: 10 }}><Pick id="dex-type" label="Type" value={type} set={setType} options={typeOptions(d.types)} /><Pick id="dex-sort" label="Sort by" value={sort} set={setSort} options={SORTS} /></View>
      <Check label="Only Pokémon found on a map" value={wild} set={setWild} /></>}
    row={(x) => <Row to="dex" id={x.id} on={x.id === s.id}><MonIcon id={x.id} /><Mid><T w={600}>{monLabel(x)}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 }}><T s={14} c="soft">{no(x.dex)}</T>{x.types.map((t) => <TypeTag key={t} id={t} bare />)}</View></Mid><Val n={sort in x.stats ? x.stats[+sort] : x.bst} label={sort in x.stats ? STAT_NAMES[+sort] : 'BST'} /></Row>} />}>
    <Detail key={s.id} s={s} /></Split>;
}

const EVO = /mega|gigantamax|primal/i;
/** One Pokémon and everything it evolves into. Arrows turn downwards where there is no room. */
function Family({ id, seen, down }: { id: number; seen: number[]; down: boolean }) {
  const d = useDex(), t = useTheme(), s = d.species[id], next = s.evolutions.filter((e) => !EVO.test(e.text) && !seen.includes(e.target) && d.species[e.target]?.bst), wide = !down && next.length < 2;
  const targets = [...new Set(next.map((e) => e.target))];
  return <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: 10 }}>
    <Pressable {...linkProps('dex', id)} style={{ alignItems: 'center', width: 132 }}><MonPic id={id} size={96} /><T s={14} c="soft">{no(s.dex)}</T><T w={600} c="accent" style={{ textAlign: 'center' }}>{monLabel(s)}</T>
      <T s={14} style={{ textAlign: 'center' }}>{s.types.map((x, i) => <T key={x} s={14} w={600} style={{ color: typeInk(d.types[x], t.dark) }}>{i ? ' · ' : ''}{d.types[x]}</T>)}</T></Pressable>
    {targets.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, flexShrink: 1 }}>{targets.map((x) => <View key={x} style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: 10 }}>
      <View style={{ alignItems: 'center', maxWidth: 150 }}><Icon name={wide ? 'arrow' : 'down'} size={28} color={t.soft} /><T s={14} style={{ textAlign: 'center' }}>({next.filter((e) => e.target === x).map((e) => e.text).join(' or ')})</T></View>
      <Family id={x} seen={[...seen, x]} down={down} /></View>)}</View>}
  </View>;
}
function Detail({ s }: { s: Species }) {
  const d = useDex(), t = useTheme(), w = usePane(), two = w >= 640, half = two ? Math.floor((w - 32) / 2) : w, label = monLabel(s);
  const eggs = useMemo(() => { let x = s; for (let n = 0; n < 4 && !x.eggMoves.length && x.evolvesFrom; n++) x = d.species[x.evolvesFrom]; return x.eggMoves; }, [s, d]);
  const forms = useMemo(() => d.listed.filter((x) => x.name === s.name && x.dex === s.dex), [d, s]);
  const [before, after] = useMemo(() => { const seen = new Set<number>(), order = d.listed.filter((x) => x.dex && !seen.has(x.dex) && seen.add(x.dex)).sort((a, b) => a.dex - b.dex), i = order.findIndex((x) => x.dex === s.dex); return i < 0 ? [] : [order[i - 1], order[i + 1]]; }, [d, s]);
  const root = useMemo(() => { let x = s, guard = 0; if (/^(Mega|Primal|Gigantamax)/.test(x.form)) x = forms[0]; while (x.evolvesFrom && d.species[x.evolvesFrom]?.bst && guard++ < 4) x = d.species[x.evolvesFrom]; return x.id; }, [d, s, forms]);
  const held = !s.heldCommon && !s.heldRare ? [] : s.heldCommon === s.heldRare ? [[s.heldCommon, 'always']] : [[s.heldCommon, '50%'], [s.heldRare, '5%']].filter(([i]) => i);
  const feet = (m: number) => { const inches = Math.round(m * 39.37); return `${Math.floor(inches / 12)}′${String(inches % 12).padStart(2, '0')}″`; };
  const small = (x: string) => <T s={14} c="soft">{x}</T>;
  const side = (x?: Species, right?: boolean) => x ? <Pressable {...linkProps('dex', x.id)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40, flexShrink: 1 }}>{!right && <Icon name="left" color={t.accent} />}<T w={600} c="accent" lines={1} style={{ flexShrink: 1 }}>{no(x.dex)} {x.name}</T>{right && <Icon name="right" color={t.accent} />}</Pressable> : <View />;
  return <>
    <T h={2} s={two ? 32 : 26} w={600} style={{ textAlign: 'center' }}>{label}</T>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginVertical: 6 }}>{side(before)}{side(after, true)}</View>
    {forms.length > 1 && <View role="tablist" aria-label="Forms" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16, borderBottomWidth: 1, borderColor: t.line }}>{forms.map((f) => { const on = f.id === s.id; return <Pressable key={f.id} {...linkProps('dex', f.id)} role="tab" aria-selected={on} style={{ minHeight: 38, justifyContent: 'center', paddingHorizontal: 14, borderTopLeftRadius: R, borderTopRightRadius: R, borderWidth: 1, borderBottomWidth: 0, borderColor: t.line, backgroundColor: on ? t.picked : t.card }}><T s={15} w={on ? 600 : 400} c={on ? 'ink' : 'soft'}>{monLabel(f)}</T></Pressable>; })}</View>}

    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 32 }}>
      <View style={{ width: half, alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: two ? 16 : 4 }}><MonPic id={s.id} size={two ? Math.min(256, half - 20) : 160} /><Types ids={s.types} big /></View>
      <View style={{ width: half, paddingTop: two ? 16 : 18, gap: 18, justifyContent: 'center' }}>
        <StatBars stats={s.stats} bst={s.bst} />
        <View style={{ gap: 8 }}>{[...s.abilities, ...(s.hiddenAbility && !s.abilities.includes(s.hiddenAbility) ? [s.hiddenAbility] : [])].map((a) => <View key={a}><T w={600}>{d.abilities[a]?.name}{a === s.hiddenAbility && !s.abilities.includes(a) && <T s={14} c="soft"> hidden ability</T>}</T>{small(d.abilities[a]?.description ?? '')}</View>)}</View>
      </View>
    </View>

    <View><H3>Evolution</H3>{d.species[root].evolutions.some((e) => !EVO.test(e.text)) ? <Family id={root} seen={[root]} down={w < 640} /> : <T c="soft">{label} does not evolve.</T>}</View>

    <View><H3>Moves by level</H3>{s.learnset.length ? <MoveTable lead="Lv." rows={s.learnset.map((l) => ({ move: l.move, lead: l.level === 0 ? 'Evo' : String(l.level) }))} /> : <T c="soft">None.</T>}</View>
    <View style={{ marginTop: 28, borderBottomWidth: 1, borderColor: t.line }}>
      {s.tms.length > 0 && <Fold title="Moves by TM and HM" note={String(s.tms.length)}><MoveTable lead="TM" rows={s.tms.map((x) => ({ move: d.tmhm[x].move, lead: d.tmhm[x].item ? <A to="items" id={d.tmhm[x].item} s={15}>{d.tmhm[x].label}</A> : d.tmhm[x].label }))} /></Fold>}
      {s.tutors.length > 0 && <Fold title="Moves from tutors" note={String(s.tutors.length)}><MoveTable rows={s.tutors.map((move) => ({ move }))} /></Fold>}
      {eggs.length > 0 && <Fold title="Egg moves" note={String(eggs.length)}><MoveTable rows={eggs.map((move) => ({ move }))} /></Fold>}
      <Fold title="IV and EV calculator"><StatCalc s={s} /></Fold>
      <Fold title="Lowest and highest stats at level 100"><StatBars stats={s.stats} bst={s.bst} ranges /></Fold>
      <Fold title="Pokédex entry" note={[s.category && `${s.category} Pokémon`, held.length > 0 && 'can hold items'].filter(Boolean).join(', ')}><View style={{ gap: 10 }}>{!!s.description && <T>{s.description}</T>}
        <Vitals rows={[['National №', no(s.dex).slice(1)], ...(s.category ? [['Species', `${s.category} Pokémon`], ['Height', `${s.height} m (${feet(s.height)})`], ['Weight', `${s.weight} kg (${(s.weight * 2.20462).toFixed(1)} lbs)`]] as [string, string][] : []),
          ...(held.length ? [['Wild held items', <View key="h" style={{ gap: 4 }}>{held.map(([i, n]) => <View key={n} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><ItemLink id={i as number} />{small(`(${n})`)}</View>)}</View>] as [string, React.ReactNode]] : [])]} /></View></Fold>
    </View>
  </>;
}
/** Pokémon Database's fact table: quiet labels on the right edge of their column. */
function Vitals({ rows }: { rows: [string, React.ReactNode][] }) {
  const t = useTheme();
  return <View style={{ borderBottomWidth: 1, borderColor: t.line }}>{rows.map(([k, v]) => <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 6, borderTopWidth: 1, borderColor: t.line }}><T s={14} c="soft" style={{ width: 104, textAlign: 'right' }}>{k}</T><View style={{ flex: 1, minWidth: 0 }}>{typeof v === 'string' || typeof v === 'number' ? <T>{v}</T> : v}</View></View>)}</View>;
}

function StatCalc({ s }: { s: Species }) {
  const [level, setLevel] = useState(50), [nature, setNature] = useState(0), [ivs, setIvs] = useState<Stats>([31, 31, 31, 31, 31, 31]), [evs, setEvs] = useState<Stats>([0, 0, 0, 0, 0, 0]);
  const out = calcStats(s.stats, ivs, evs, Math.max(1, level), nature), total = evs.reduce((a, b) => a + b, 0), put = (a: Stats, i: number, v: number) => a.map((x, k) => (k === i ? v : x)) as Stats;
  const col = (w: number, right?: boolean) => ({ width: w, textAlign: right ? 'right' as const : 'center' as const });
  return <><View style={{ maxWidth: 380, gap: 5 }}>
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginBottom: 6 }}><T s={14} c="soft">Level</T><Num id="calc-level" label="Level" value={level} set={setLevel} max={100} /><Pick id="calc-nature" label="Nature" hideLabel value={String(nature)} set={(v) => setNature(+v)} options={natureOptions} after={(v) => <NatureMark n={+v} />} /></View>
    <View style={{ flexDirection: 'row', gap: 10 }}>{['', 'IV', 'EV', 'Stat'].map((x, i) => <T key={x} s={13} c="soft" style={i ? col(i === 3 ? 44 : 46, i === 3) : { flex: 1 }}>{x}</T>)}</View>
    {STAT_NAMES.map((n, i) => <View key={n} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><StatName i={i} nature={nature} name={n} style={{ flex: 1 }} /><Num id={`calc-iv-${i}`} label={`${n} IV`} value={ivs[i]} max={31} set={(v) => setIvs(put(ivs, i, v))} /><Num id={`calc-ev-${i}`} label={`${n} EV`} value={evs[i]} max={255} set={(v) => setEvs(put(evs, i, v))} /><T w={600} style={col(44, true)}>{out[i]}</T></View>)}
    <T s={14} w={total > 510 ? 600 : 400} c={total > 510 ? 'down' : 'soft'}>{total} of 510 EVs used{total > 510 && '. The game does not allow more than 510'}.</T></View></>;
}
