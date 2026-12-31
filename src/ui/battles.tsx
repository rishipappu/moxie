import { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Boss, BossFight, BossGroup, Trainer } from '../core';
import { fits, matcher, monLabel, useDex } from './dex';
import { Party, TrainerCard, TrainerNotes } from './party';
import { BadgePic, Btn, Cap, H2, H3, ListPane, MapLink, Mid, Pick, Row, Search, Split, Swap, T, TrainerPic, TypeTag, useDifficulty } from './ui';

/** Boss links hold the battle as well: boss 3, second battle is 301. */
export const bossLink = (b: Boss, fight = 0) => b.id * 100 + fight;

/** Every team a boss can bring, with one switch for the battle and one for the team. */
function Teams({ b, first = 0, head }: { b: Boss; first?: number; head: (cap: number) => React.ReactNode }) {
  const d = useDex(), { level } = useDifficulty(), [at, setAt] = useState(Math.min(first, b.fights.length - 1)), [pick, setPick] = useState(-1);
  const f = b.fights[at], byLevel = Math.max(0, f.teams.findIndex((x) => fits(d.trainerById.get(x.trainer)!, level))), k = pick >= 0 && pick < f.teams.length ? pick : byLevel, team = f.teams[k], t = d.trainerById.get(team.trainer)!;
  const capNow = (x: BossFight) => (x.teams.find((y) => fits(d.trainerById.get(y.trainer)!, level)) ?? x.teams[0]).cap, mixed = f.teams.some((x) => x.cap !== f.teams[0].cap);
  const one = b.fights.length === 1 && f.teams.length === 1;
  return <View style={{ gap: 16 }}>
    {head(team.cap)}
    {!one && <View style={{ gap: 12 }}>
      {b.fights.length > 1 && <View style={{ gap: 5 }}><T s={14} c="soft">Battle</T><Swap label="Battle" value={String(at)} set={(v) => { setAt(+v); setPick(-1); }} options={b.fights.map((x, i) => ({ key: String(i), title: x.label, note: `Level cap ${i === at ? team.cap : capNow(x)}` }))} /></View>}
      {f.teams.length > 1 && <View style={{ gap: 5 }}><T s={14} c="soft">Team</T><Swap label="Team" value={String(k)} set={(v) => setPick(+v)} options={f.teams.map((x, i) => ({ key: String(i), title: x.label, note: mixed ? `Level cap ${x.cap}` : undefined }))} /></View>}
    </View>}
    <T><MapLink id={f.map} /></T>
    <TrainerNotes t={t} level={f.teams.length < 2} />
    <Party key={t.id} t={t} />
  </View>;
}
/** On a boss page the badge the fight wins is shown too. A gym page has it at the top already. */
function Face({ b, cap, h }: { b: Boss; cap: number; h: 2 | 3 }) { const badge = useDex().gyms.find((g) => b.badge && g.badge === b.badge)?.badgeName; return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}><TrainerPic pic={b.pic} size={80} /><View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110, minWidth: 0, gap: 6 }}>{h === 2 ? <H2>{b.name}</H2> : <T h={3} s={22} w={600}>{b.name}</T>}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><T>{b.className}</T>{b.type >= 0 && <TypeTag id={b.type} />}</View>{h === 2 && badge && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><BadgePic n={b.badge} size={32} /><T s={15}>{badge}</T></View>}</View><Cap level={cap} big /></View>; }

/** You fight these before the leader, so they come first and open from the page's main button. */
function GymTrainers({ list }: { list: Trainer[] }) {
  const [open, setOpen] = useState(false), n = `${list.length} gym trainer${list.length > 1 ? 's' : ''}`;
  if (!list.length) return <T s={15} c="soft" style={{ marginTop: 14 }}>No other trainers found in this gym.</T>;
  return <View style={{ marginTop: 16 }}><View style={{ maxWidth: 420 }}><Btn kind="main" icon={open ? 'close' : 'sword'} label={open ? 'Hide gym trainers' : `View ${n}`} onPress={() => setOpen(!open)} /></View>
    {open && <View style={{ marginTop: 8 }}>{list.map((x) => <TrainerCard key={x.id} t={x} />)}</View>}</View>;
}

export function Gyms({ id }: { id: number | null }) {
  const d = useDex(), { ok, pick, level } = useDifficulty(), g = d.gyms[id ?? 0];
  const leadersOf = (i: number) => { const x = d.gyms[i]; return d.bosses.filter((b) => b.group === 'Gym Leaders' && b.fights.some((f) => f.teams.some((y) => x.leaders.includes(y.trainer)))); };
  const cap = (b: Boss) => { const f = b.fights[0]; return (f.teams.find((x) => fits(d.trainerById.get(x.trainer)!, level)) ?? f.teams[0]).cap; };
  if (!d.gyms.length) return <T c="soft" style={{ padding: 20 }}>No gyms found in this ROM. Leaders may still appear under Bosses or Trainers.</T>;
  const bosses = g ? leadersOf(d.gyms.indexOf(g)) : [], trainers = g ? g.trainers.map((x) => d.trainerById.get(x)!).filter((x) => x && ok(x)) : [];
  return <Split open={id !== null} tab="gyms" k={id ?? 0} list={<ListPane data={d.gyms.map((_, i) => i)} id={(i) => i} count={`${d.gyms.length} gyms`} empty="" head={null} filters={pick} on={[level]}
    row={(i) => { const x = d.gyms[i], l = leadersOf(i); return <Row to="gyms" id={i} on={x === g}><BadgePic n={x.badge} /><Mid><T w={600}>{x.name}</T>{!!x.badgeName && <T s={14} c="soft" style={{ lineHeight: 18 }}>{x.badgeName}</T>}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><T s={15} c="soft">{l.map((b) => b.name).join(' and ')}</T>{x.type >= 0 && <TypeTag id={x.type} />}</View></Mid>{l.length > 0 && <Cap level={Math.max(...l.map(cap))} />}</Row>; }} />}>
    {g && <><H2>{g.name}</H2><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 8 }}>{g.badge > 0 && <BadgePic n={g.badge} size={52} />}<View style={{ flex: 1, gap: 4 }}>{!!g.badgeName && <T w={600}>{g.badgeName}</T>}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{g.type >= 0 && <TypeTag id={g.type} />}<MapLink id={g.map} /></View></View></View>
      <GymTrainers key={g.map} list={trainers} />
      <H3>{bosses.length > 1 ? 'Leaders' : 'Leader'}</H3><View style={{ gap: 32 }}>{bosses.map((b) => <Teams key={b.id} b={b} head={(c) => <Face b={b} cap={c} h={3} />} />)}</View></>}
  </Split>;
}

export function Bosses({ id }: { id: number | null }) {
  const d = useDex(), { level, pick } = useDifficulty(), [q, setQ] = useState(''), [group, setGroup] = useState('');
  const text = useMemo(() => new Map(d.bosses.map((b) => [b.id, `${b.className} ${b.name} ${b.group} ${d.types[b.type] ?? ''} ${b.fights.flatMap((f) => [d.maps[f.map]?.name, ...f.teams.flatMap((x) => d.trainerById.get(x.trainer)!.party.map((p) => monLabel(d.species[p.species])))]).join(' ')}`])), [d]);
  const rows = useMemo(() => { const hit = matcher(q), out: (Boss | BossGroup)[] = []; let last = ''; for (const b of d.bosses) { if ((group && b.group !== group) || !hit(text.get(b.id)!)) continue; if (b.group !== last) out.push((last = b.group)); out.push(b); } return out; }, [d, q, text, group]);
  const b = d.bosses.find((x) => x.id === Math.floor((id ?? -1) / 100)) ?? (rows.find((x) => typeof x !== 'string') as Boss | undefined);
  const cap = (x: Boss) => { const f = x.fights[0]; return (f.teams.find((y) => fits(d.trainerById.get(y.trainer)!, level)) ?? f.teams[0]).cap; };
  return <Split open={id !== null} tab="bosses" k={id ?? b?.id} list={<ListPane data={rows} id={(x) => (typeof x === 'string' ? x : x.id)} empty="No boss battles match." head={<><Search id="boss-search" value={q} set={setQ} hint="Search a boss, place or Pokémon" /></>} count={`${rows.filter((x) => typeof x !== 'string').length} bosses`} on={[group, level]} filters={<View style={{ flexDirection: 'row', gap: 10 }}><Pick id="boss-group" label="Show" value={group} set={setGroup} options={[['', 'All bosses'], ...[...new Set(d.bosses.map((x) => x.group))].map((x): [string, string] => [x, x])]} />{pick}</View>}
    row={(x) => typeof x === 'string' ? <T h={3} s={20} w={600} style={{ paddingTop: 20, paddingBottom: 6, paddingHorizontal: 16 }}>{x}</T> : <Row to="bosses" id={bossLink(x)} on={x === b}><TrainerPic pic={x.pic} size={48} /><Mid><T w={600}>{x.name}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{x.type >= 0 && <TypeTag id={x.type} />}{x.fights.length > 1 && <T s={14} c="soft">{x.fights.length} battles</T>}</View></Mid><Cap level={cap(x)} /></Row>} />}>
    {b && <Teams key={id ?? b.id} b={b} first={(id ?? 0) % 100} head={(c) => <Face b={b} cap={c} h={2} />} />}
  </Split>;
}
