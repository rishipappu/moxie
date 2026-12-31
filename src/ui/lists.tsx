import { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { ItemSource, ItemSourceKind, Trainer } from '../core';
import { matcher, monLabel, useDex, type Dex } from './dex';
import { typeOptions } from './pokedex';
import { linkProps } from './routes';
import { useTheme } from './theme';
import { TrainerCard } from './party';
import { A, Check, Facts, H2, H3, ItemLink, ItemPic, Line, ListPane, MapLink, Mid, MonIcon, MonLink, MoveLink, Pick, Row, Search, Split, T, TrainerRow, TypeTag, useDifficulty, Val, Swap, Fold, type Option } from './ui';
import { MapPicture, Spot } from './map';
import { Pressable } from 'react-native';

export const KINDS: Record<ItemSourceKind, string> = { ground: 'On the ground', hidden: 'Hidden', gift: 'Given or picked up in an event', shop: 'For sale', wild: 'Held by wild Pokémon', berry: 'Berry tree', trade: 'In-game trade', pickup: 'Pickup ability' };
const WHICH: Option[] = [['held', 'Held items'], ['tm', 'TMs and HMs'], ['key', 'Key items'], ['all', 'All items']];
const spotName = (d: Dex, s: ItemSource) => (s.map >= 0 ? d.maps[s.map].name : s.species ? `Wild ${monLabel(d.species[s.species])}` : s.note ?? '');

export function Items({ id }: { id: number | null }) {
  const d = useDex(), [q, setQ] = useState(''), [which, setWhich] = useState('held'), [kind, setKind] = useState('');
  const text = useMemo(() => new Map(d.items.map((i) => [i.id, `${i.name} ${i.teaches ? d.moves[i.teaches].name : ''} ${(d.sourcesByItem.get(i.id) ?? []).map((s) => spotName(d, s)).join(' ')}`])), [d]);
  const list = useMemo(() => {
    const hit = matcher(q);
    return d.items.filter((i) => i.id && i.name && !/^\?+$/.test(i.name) && (which === 'all' || (which === 'held' ? i.holdable && !i.isKey && !i.teaches : which === 'tm' ? i.teaches > 0 : i.isKey)) && (!kind || (kind === 'any' ? d.sourcesByItem.has(i.id) : d.sourcesByItem.get(i.id)?.some((s) => s.kind === kind))) && hit(text.get(i.id)!))
      .sort((a, b) => (which === 'tm' ? a.id - b.id : a.name.localeCompare(b.name)));
  }, [d, q, which, kind, text]);
  const it = d.items[id ?? -1] ?? list[0], src = it ? d.sourcesByItem.get(it.id) ?? [] : [];
  return <Split open={id !== null} tab="items" k={it?.id} list={<ListPane data={list} id={(i) => i.id} count={`${list.length} items`} empty="No items match. Try All items, or a shorter search."
    head={<><Search id="item-search" value={q} set={setQ} hint="Search an item or a place" /></>} on={[which !== 'held' && WHICH.find(([k]) => k === which)![1], kind && (kind === 'any' ? 'known location' : KINDS[kind as ItemSourceKind].toLowerCase())]}
    filters={<View style={{ flexDirection: 'row', gap: 10 }}>
      <Pick id="item-which" label="Show" value={which} set={setWhich} options={WHICH} />
      <Pick id="item-kind" label="Found" value={kind} set={setKind} options={[['', 'Anywhere'], ['any', 'Known location'], ...Object.entries(KINDS)]} /></View>}
    row={(i) => { const names = [...new Set((d.sourcesByItem.get(i.id) ?? []).map((x) => spotName(d, x)))]; return <Row to="items" id={i.id} on={i.id === it?.id}><ItemPic id={i.id} /><Mid><T w={600}>{i.name}{i.teaches > 0 && ` ${d.moves[i.teaches].name}`}</T><T s={14} c="soft">{names.length ? names.slice(0, 2).join(', ') + (names.length > 2 ? ` and ${names.length - 2} more` : '') : 'No location found'}</T></Mid></Row>; }} />}>
    {it && <>
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', marginBottom: 16 }}><ItemPic id={it.id} size={80} /><View style={{ flex: 1, minWidth: 0, gap: 4 }}><H2>{it.name}</H2><T>{it.description}</T></View></View>
      <Facts rows={[...(it.teaches > 0 ? [['Teaches', <MoveLink key="m" id={it.teaches} />] as [string, React.ReactNode]] : []), ['Price', it.price ? `₽${it.price}` : 'Not sold']]} />
      <H3>Where to find it</H3>
      {!src.length && <T>No location found. It may come from an event, a mini-game or a script this reader does not follow.</T>}
      {(Object.keys(KINDS) as ItemSourceKind[]).map((k) => { const s = src.filter((x) => x.kind === k); return s.length > 0 && <Sources key={k} kind={k} list={s} />; })}
    </>}</Split>;
}

/** Everywhere an item turns up in one way, each with a picture of the spot. */
function Sources({ kind, list }: { kind: ItemSourceKind; list: ItemSource[] }) {
  const d = useDex(), t = useTheme(), [all, setAll] = useState(false), shown = all ? list : list.slice(0, 6);
  return <View style={{ marginBottom: 20 }}><T h={4} w={600} style={{ marginBottom: 6 }}>{KINDS[kind]}</T>
    <View style={{ borderTopWidth: 1, borderColor: t.line }}>{shown.map((x, i) => {
      // A wild Pokémon has no spot of its own, so show the first place it is met.
      const homes = x.species && x.map < 0 ? [...(d.foundAt.get(x.species) ?? [])].sort((a, b) => d.order.get(a)! - d.order.get(b)!) : [], map = x.map >= 0 ? x.map : homes[0] ?? -1;
      const facts = [(x.quantity ?? 1) > 1 && `×${x.quantity}`, x.chance && `${x.chance}% chance`, x.note].filter(Boolean).join(', ');
      return <View key={i} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: t.line }}>
        {map >= 0 && <Spot map={map} x={x.map >= 0 ? x.x : undefined} y={x.y} item={kind === 'ground' || kind === 'hidden' || kind === 'berry' ? x.item : 0} wait={i} />}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>{x.map >= 0 ? <MapLink id={x.map} /> : x.species ? <MonLink id={x.species} /> : null}{!!facts && <T s={15}>{facts}</T>}
          {homes.length > 0 && <T s={15} c="soft">Found on <MapLink id={homes[0]} />{homes.length > 1 && ` and ${homes.length - 1} more`}</T>}
          {!!x.species && x.map < 0 && !homes.length && <T s={15} c="soft">Not found in the wild</T>}</View></View>; })}</View>
    {list.length > shown.length && <Pressable role="button" onPress={() => setAll(true)} style={{ paddingVertical: 12 }}><T w={600} c="accent">Show all {list.length}</T></Pressable>}</View>;
}

export function Moves({ id }: { id: number | null }) {
  const d = useDex(), [q, setQ] = useState(''), [type, setType] = useState(''), [cat, setCat] = useState(''), [sort, setSort] = useState('name');
  const all = useMemo(() => d.moves.filter((m) => m.id && m.name && !/^[-?]+$/.test(m.name)), [d]);
  const list = useMemo(() => { const hit = matcher(q); return all.filter((m) => hit(`${m.name} ${m.description}`) && (!type || m.type === +type) && (!cat || m.category === cat)).sort((a, b) => (sort === 'power' ? b.power - a.power : sort === 'accuracy' ? (b.accuracy || 101) - (a.accuracy || 101) : sort === 'pp' ? b.pp - a.pp : 0) || a.name.localeCompare(b.name)); }, [all, q, type, cat, sort]);
  const m = d.moves[id ?? -1] ?? list[0];
  const learners = useMemo(() => { if (!m) return []; const tm = d.tmhm.findIndex((t) => t.move === m.id); return d.listed.map((s) => ({ s, how: [...s.learnset.filter((l) => l.move === m.id).map((l) => (l.level ? `Level ${l.level}` : 'On evolving')), ...(tm >= 0 && s.tms.includes(tm) ? [d.tmhm[tm].label] : []), ...(s.tutors.includes(m.id) ? ['Tutor'] : []), ...(s.eggMoves.includes(m.id) ? ['Egg'] : [])] })).filter((x) => x.how.length); }, [d, m]);
  const machine = m && d.tmhm.find((t) => t.move === m.id), [more, setMore] = useState(0), shown = more === m?.id ? learners : learners.slice(0, 12);
  return <Split open={id !== null} tab="moves" k={m?.id} list={<ListPane data={list} id={(x) => x.id} count={`${list.length} moves`} empty="No moves match. Try a shorter search."
    head={<><Search id="move-search" value={q} set={setQ} hint="Search a move or its effect" /></>} on={[type && d.types[+type], cat, sort !== 'name' && `by ${sort}`]}
    filters={<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Pick id="move-type" label="Type" value={type} set={setType} options={typeOptions(d.types)} />
      <Pick id="move-cat" label="Kind" value={cat} set={setCat} options={[['', 'All kinds'], ['Physical', 'Physical'], ['Special', 'Special'], ['Status', 'Status']]} />
      <Pick id="move-sort" label="Sort by" value={sort} set={setSort} options={[['name', 'Name'], ['power', 'Power'], ['accuracy', 'Accuracy'], ['pp', 'PP']]} /></View>}
    row={(x) => <Row to="moves" id={x.id} on={x.id === m?.id}><Mid><T w={600}>{x.name}</T><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><TypeTag id={x.type} /><T s={14} c="soft">{x.category}</T></View></Mid><Val n={x.power > 1 ? x.power : '–'} label="Power" /><Val n={x.accuracy && x.accuracy <= 100 ? x.accuracy : '–'} label="Acc." /></Row>} />}>
    {m && <>
      <H2>{m.name}</H2><View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginVertical: 8 }}><TypeTag id={m.type} big /><T c="soft">{m.category}</T></View><T>{m.description}</T>
      <View style={{ marginTop: 12 }}><Facts rows={[['Power', m.power > 1 ? m.power : m.category === 'Status' ? 'None' : 'Varies'], ['Accuracy', m.accuracy && m.accuracy <= 100 ? `${m.accuracy}%` : 'Never misses'], ['PP', m.pp], ['Priority', m.priority], ...(m.chance ? [['Effect chance', `${m.chance}%`] as [string, string]] : []), ...(machine ? [['Machine', machine.item ? <A key="a" to="items" id={machine.item}>{machine.label}</A> : machine.label] as [string, React.ReactNode]] : [])]} /></View>
      <H3>Pokémon that learn it</H3>{!learners.length && <T>None in this ROM.</T>}
      {shown.map(({ s, how }) => <Line key={s.id}><MonLink id={s.id} /><T c="soft">{how.join(', ')}</T></Line>)}
      {learners.length > shown.length && <Pressable role="button" onPress={() => setMore(m.id)} style={{ paddingVertical: 14 }}><T w={600} c="accent">Show all {learners.length}</T></Pressable>}
    </>}</Split>;
}

/** In search results: how a Pokémon is met on one map. */
function Found({ species, map }: { species: number; map: number }) {
  const d = useDex(), ways = new Map<string, { min: number; max: number; chance: number }>();
  for (const e of d.tablesByMap.get(map) ?? []) for (const s of e.slots) if (s.species === species) { const k = `${e.method}|${e.time}|${e.variant}`, w = ways.get(k); if (w) { w.min = Math.min(w.min, s.min); w.max = Math.max(w.max, s.max); w.chance += s.chance; } else ways.set(k, { min: s.min, max: s.max, chance: s.chance }); }
  const best = [...ways].sort((a, b) => b[1].chance - a[1].chance)[0], gift = d.staticsByMap.get(map)?.find((x) => x.species === species), levels = (a: number, b: number) => (a === b ? `Lv. ${a}` : `Lv. ${a}–${b}`);
  const line = best ? [best[0].split('|')[0], levels(best[1].min, best[1].max), best[1].chance ? `${best[1].chance}%` : ''] : gift ? [{ battle: 'One-time battle', gift: 'Gift', egg: 'Egg', trade: 'Trade' }[gift.kind], gift.level && gift.kind !== 'egg' ? levels(gift.level, gift.level) : ''] : [];
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><MonIcon id={species} size={32} /><View style={{ flex: 1, minWidth: 0 }}><T s={15} style={{ lineHeight: 19 }}>{monLabel(d.species[species])}</T><T s={14} c="soft" style={{ lineHeight: 18 }}>{line.filter(Boolean).join(', ')}{ways.size > 1 && `, ${ways.size - 1} more ${ways.size === 2 ? 'way' : 'ways'}`}</T></View></View>;
}

export function Places({ id }: { id: number | null }) {
  const d = useDex(), t = useTheme(), { ok, pick } = useDifficulty(), [q, setQ] = useState(''), [every, setEvery] = useState(false), [by, setBy] = useState('all');
  const all = useMemo(() => d.maps.filter((m) => d.tablesByMap.has(m.index) || d.sourcesByMap.has(m.index) || d.trainersByMap.has(m.index) || d.staticsByMap.has(m.index)), [d]);
  const monsAt = useMemo(() => new Map(all.map((m) => [m.index, [...new Set([...(d.tablesByMap.get(m.index) ?? []).flatMap((e) => e.slots.map((x) => x.species)), ...(d.staticsByMap.get(m.index) ?? []).map((x) => x.species)])]])), [d, all]);
  const names = useMemo(() => new Map(all.map((m) => [m.index, monsAt.get(m.index)!.map((x) => monLabel(d.species[x])).join(' ')])), [d, all, monsAt]);
  const hit = useMemo(() => matcher(q), [q]), asked = !!q.trim();
  const list = useMemo(() => all.filter((m) => {
    const place = `${m.name} ${m.area}`, mons = names.get(m.index)!;
    if (!hit(by === 'place' ? place : by === 'mon' ? mons : `${place} ${mons}`) || (by === 'mon' && asked && !monsAt.get(m.index)!.some((x) => hit(monLabel(d.species[x]))))) return false;
    // A gift or a one-time battle counts when it is the Pokémon being looked for.
    return every || d.tablesByMap.has(m.index) || (asked && by !== 'place' && monsAt.get(m.index)!.some((x) => hit(monLabel(d.species[x]))));
  }).sort((a, b) => d.order.get(a.index)! - d.order.get(b.index)!), [all, hit, asked, by, every, names, monsAt, d]);
  const m = d.maps[id ?? -1] ?? list[0];
  const tables = m ? d.tablesByMap.get(m.index) ?? [] : [], statics = m ? d.staticsByMap.get(m.index) ?? [] : [], items = m ? d.sourcesByMap.get(m.index) ?? [] : [], trainers = (m ? d.trainersByMap.get(m.index) ?? [] : []).filter(ok);
  return <Split open={id !== null} tab="places" k={m?.index} list={<ListPane data={list} id={(x) => x.index} count={`${list.length} ${list.length === 1 ? 'place' : 'places'}`} empty={by === 'mon' ? 'No place has a Pokémon with that name.' : by === 'place' ? 'No location has that name.' : 'No Pokémon or location matches.'}
    head={<><Search id="place-search" value={q} set={setQ} hint={by === 'mon' ? 'Search a Pokémon' : by === 'place' ? 'Search a location' : 'Search a Pokémon or location'} />
      {asked && <Swap label="Search by" value={by} set={setBy} options={[{ key: 'all', title: 'Both' }, { key: 'mon', title: 'Pokémon' }, { key: 'place', title: 'Location' }]} />}</>} on={[every && 'all kinds']}
    filters={<Check label="Include places with only items or trainers" value={every} set={setEvery} />}
    row={(x) => { const mons = monsAt.get(x.index)!, found = asked && by !== 'place' ? mons.filter((s) => hit(monLabel(d.species[s]))) : []; return <Row to="places" id={x.index} on={x.index === m?.index}><Mid><T w={600}>{x.name}</T>
      {found.length ? found.slice(0, 3).map((s) => <Found key={s} species={s} map={x.index} />) : <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>{mons.slice(0, 7).map((s) => <MonIcon key={s} id={s} size={32} />)}{mons.length > 7 && <T s={14} c="soft">+{mons.length - 7}</T>}{!mons.length && <T s={14} c="soft">No wild Pokémon</T>}</View>}
      {found.length > 3 && <T s={14} c="soft">and {found.length - 3} more</T>}</Mid></Row>; }} />}>
    {m && <>
      <H2>{m.name}</H2>
            {tables.map((e, i) => { const rows = new Map<number, { species: number; min: number; max: number; chance: number }>(); for (const s of e.slots) { const r = rows.get(s.species); if (r) { r.min = Math.min(r.min, s.min); r.max = Math.max(r.max, s.max); r.chance += s.chance; } else rows.set(s.species, { ...s }); }
        return <View key={i}><H3>{e.method}{e.time ? `, ${e.time.toLowerCase()}` : ''}{e.variant > 0 ? `, set ${e.variant}` : ''}</H3>{[...rows.values()].sort((a, b) => b.chance - a.chance).map((s) => <View key={s.species} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, borderColor: t.line, minHeight: 44 }}><View style={{ flex: 1, minWidth: 0 }}><MonLink id={s.species} /></View><T s={15} c="soft" style={{ width: 84, textAlign: 'right' }}>Lv. {s.min === s.max ? s.min : `${s.min}–${s.max}`}</T><T w={600} style={{ width: 76, textAlign: 'right' }}>{s.chance ? `${s.chance}%` : 'Unknown'}</T></View>)}</View>; })}
      {!tables.length && <T style={{ marginTop: 16 }}>No wild Pokémon here.</T>}
      {statics.length > 0 && <><H3>Special Pokémon</H3>{statics.map((x, i) => <Line key={i}><MonLink id={x.species} /><T>{{ battle: 'battle', gift: 'gift', egg: 'egg', trade: 'trade' }[x.kind]}{x.level > 0 && x.kind !== 'egg' && `, level ${x.level}`}</T>{!!x.wants && <><T>for</T><MonLink id={x.wants} /></>}</Line>)}</>}
      <View style={{ marginTop: 24 }}><MapPicture id={m.index} /></View>
      {d.regionOf.has(m.index) && <Pressable {...linkProps('map', m.index)} style={{ paddingVertical: 10, alignSelf: 'flex-start' }}><T w={600} c="accent">Show on the region map</T></Pressable>}
      <View style={{ marginTop: 10 }}>
        {items.length > 0 && <Fold title="Items" note={String(items.length)}>{items.map((x, i) => <Line key={i}><ItemLink id={x.item} /><T s={14} c="soft">{KINDS[x.kind].toLowerCase()}</T></Line>)}</Fold>}
        {trainers.length > 0 && <Fold title="Trainers" note={String(trainers.length)}>{pick && <View style={{ maxWidth: 260, marginBottom: 8 }}>{pick}</View>}{trainers.map((x) => <TrainerRow key={x.id} t={x} />)}</Fold>}
      </View>
    </>}</Split>;
}

export function Trainers({ id }: { id: number | null }) {
  const d = useDex(), { ok, level, pick } = useDifficulty(), [q, setQ] = useState('');
  const text = useMemo(() => new Map(d.trainers.map((t) => [t.id, `${t.className} ${t.name} ${t.maps.map((m) => d.maps[m].name).join(' ')} ${t.party.map((p) => monLabel(d.species[p.species])).join(' ')}`])), [d]);
  // A heading for each place, then the trainers met there.
  const rows = useMemo(() => { const hit = matcher(q); return d.meetings.flatMap((m, i): (Trainer | { key: string; place: string })[] => { const l = m.trainers.filter((t) => ok(t) && hit(text.get(t.id)!)); return l.length ? [{ key: `p${i}`, place: m.place }, ...l] : []; }); }, [d, q, text, level]);
  const list = rows.filter((x): x is Trainer => 'id' in x), t = d.trainerById.get(id ?? -1) ?? list[0];
  return <Split open={id !== null} tab="trainers" k={t?.id} list={<ListPane data={rows} id={(x) => ('id' in x ? x.id : x.key)} count={`${list.length} trainers in story order`} empty="No trainers match." head={<><Search id="trainer-search" value={q} set={setQ} hint="Search a trainer, place or Pokémon" /></>} filters={pick} on={[level]} row={(x) => 'id' in x ? <TrainerRow t={x} on={x === t} /> : <T h={3} s={17} w={600} style={{ paddingTop: 18, paddingBottom: 6, paddingHorizontal: 16 }}>{x.place}</T>} />}>
    {t && <><H2>{t.className} {t.name}</H2><View style={{ marginTop: 12 }}><TrainerCard t={t} title={false} /></View></>}</Split>;
}
