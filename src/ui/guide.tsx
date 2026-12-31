import { useEffect, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import type { Stop } from '../guides';
import { bossLink } from './battles';
import { fits, useDex } from './dex';
import { readNote, writeNote } from './files';
import { R, useTheme } from './theme';
import { A, Btn, Cap, H2, Icon, Pane, PartyIcons, Row, Mid, T, TrainerPic, TypeTag, useDifficulty, usePane, web } from './ui';

/** Links that leave the app. */
function Out({ url, label }: { url: string; label: string }) {
  const t = useTheme();
  return <Pressable {...(web ? { href: url, hrefAttrs: { target: '_blank', rel: 'noopener' }, role: 'link' } : { onPress: () => void Linking.openURL(url), role: 'link' }) as object} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, alignSelf: 'flex-start' }}><T w={600} c="accent" style={{ flexShrink: 1 }}>{label}</T><Icon name="open" size={17} color={t.accent} /></Pressable>;
}

function Step({ x, n, done, toggle }: { x: Stop; n: number; done: boolean; toggle: () => void }) {
  const d = useDex(), t = useTheme(), { level } = useDifficulty(), narrow = usePane() < 560;
  const caps = x.fights.map(({ fight }) => (fight.teams.find((y) => fits(d.trainerById.get(y.trainer)!, level)) ?? fight.teams[0]).cap), cap = Math.max(0, ...caps), [open, setOpen] = useState(false), full = !done || open;
  return <View style={{ flexDirection: 'row', gap: narrow ? 10 : 18 }}>
    <View style={{ alignItems: 'center', width: 36 }}>
      <Pressable role="checkbox" aria-checked={done} aria-label={`Step ${n}, ${x.title}, done`} onPress={toggle} hitSlop={6} style={{ width: 36, height: 36, borderRadius: R, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? t.pop : t.head }}>{done ? <Icon name="check" size={22} color={t.popInk} /> : <T w={600} s={16} c="headInk">{n}</T>}</Pressable>
      <View style={{ flex: 1, width: 2, backgroundColor: done ? t.pop : t.line }} />
    </View>
    <View style={{ flex: 1, minWidth: 0, paddingBottom: full ? 26 : 14, gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}><Pressable disabled={!done} role={done ? 'button' : undefined} aria-expanded={done ? open : undefined} onPress={() => setOpen(!open)} style={{ flex: 1, minWidth: 0 }}><T h={3} s={19} w={600} c={done ? 'soft' : 'ink'} style={{ paddingTop: 5 }}>{x.title}</T></Pressable>{cap > 0 && full && <View style={{ paddingTop: 8 }}><Cap level={cap} /></View>}</View>
      {full && <>
      <T s={16} style={{ maxWidth: 640, lineHeight: 24 }}>{x.pieces.map((p, i) => typeof p === 'string' ? p : <A key={i} to={{ place: 'places', item: 'items', mon: 'dex', gym: 'gyms' }[p.kind] as 'places'} id={p.id}>{p.label}</A>)}</T>
      {x.fights.length > 0 && <View style={{ backgroundColor: t.card, borderRadius: R, overflow: 'hidden', maxWidth: 640 }}>{x.fights.map(({ boss, fight }, i) => { const team = fight.teams.find((y) => fits(d.trainerById.get(y.trainer)!, level)) ?? fight.teams[0], tr = d.trainerById.get(team.trainer)!; return <Row key={i} to="bosses" id={bossLink(boss, boss.fights.indexOf(fight))}><TrainerPic pic={boss.pic} size={52} /><Mid><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><T w={600} c="accent">{boss.name}</T>{boss.type >= 0 && <TypeTag id={boss.type} />}</View><PartyIcons t={tr} size={narrow ? 28 : 34} />{fight.teams.length > 1 && <T s={14} c="soft">{fight.teams.length} possible teams</T>}</Mid></Row>; })}</View>}
      {!!x.more && <Out url={x.more} label="Read this part in full" />}</>}
    </View>
  </View>;
}

export function Walkthrough({ rom }: { rom: string }) {
  const d = useDex(), { pick } = useDifficulty(), t = useTheme(), key = `steps-${rom}`, [done, setDone] = useState<number[]>([]);
  useEffect(() => { let on = true; void readNote<number[]>(key, []).then((v) => on && setDone(v)); return () => { on = false; }; }, [key]);
  const save = (v: number[]) => { setDone(v); void writeNote(key, v); };
  const { guide, stops } = d;
  return <Pane label="Walkthrough"><View style={{ maxWidth: 860, alignSelf: 'center', width: '100%' }}>
    <H2>{guide.name} walkthrough</H2>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end', marginTop: 12, marginBottom: 26 }}>
      <View style={{ flexGrow: 1, flexBasis: 240, gap: 6 }}><T w={600}>{done.length} of {stops.length} steps done</T><View style={{ height: 8, borderRadius: 4, backgroundColor: t.line, overflow: 'hidden' }}><View style={{ height: 8, borderRadius: 4, backgroundColor: t.pop, width: `${stops.length ? (done.length / stops.length) * 100 : 0}%` }} /></View></View>
      {pick && <View style={{ width: 190 }}>{pick}</View>}{done.length > 0 && <Btn label="Start over" onPress={() => save([])} />}</View>
    {stops.map((x, i) => <Step key={i} x={x} n={i + 1} done={done.includes(i)} toggle={() => save(done.includes(i) ? done.filter((y) => y !== i) : [...done, i])} />)}
    {!stops.length && <T>No gyms or bosses were found in this ROM, so there is nothing to list.</T>}
    <View style={{ borderTopWidth: 1, borderColor: t.line, paddingTop: 12, gap: 2 }}><T s={14} c="soft" style={{ maxWidth: 640 }}>These are the events and battles you need to finish the game. {guide.note}</T>{guide.source && <Out url={guide.source.url} label={guide.source.label} />}</View>
  </View></Pane>;
}
