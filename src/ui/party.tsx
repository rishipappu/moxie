/** A trainer's team, with the mega form beside any Pokémon that holds its stone. */
import { useContext } from 'react';
import { Pressable, View } from 'react-native';
import { calcStats, NATURES, type Trainer, type TrainerMon } from '../core';
import { CalcContext } from './calc';
import { monLabel, useDex } from './dex';
import { go, linkProps } from './routes';
import { R, useTheme } from './theme';
import { A, Chip, Fold, Hint, Icon, ItemLink, MapLink, MiniBars, MonPic, MoveLink, NatureMark, T, TrainerPic, SHORT, TypeTag, Types, usePane } from './ui';

function MonCard({ p, t, width }: { p: TrainerMon; t: Trainer; width: number }) {
  const d = useDex(), th = useTheme(), calc = useContext(CalcContext), s = d.species[p.species], megaId = d.mega(p.species, p.item), mega = megaId ? d.species[megaId] : null;
  const known = p.ivs[0] >= 0, evs = p.evs.map((v, k) => (v ? `${v} ${SHORT[k]}` : '')).filter(Boolean).join(', '), same = p.ivs.every((v) => v === p.ivs[0]);
  const megaStats = mega && known ? calcStats(mega.stats, p.ivs, p.evs, p.level, Math.max(0, p.nature)) : null;
  const line = (k: string, v: React.ReactNode) => <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><T s={15} c="soft" style={{ width: 58 }}>{k}</T><View style={{ flex: 1, minWidth: 0 }}>{typeof v === 'string' ? <T s={15}>{v}</T> : v}</View></View>;
  const looks = (x: typeof s) => <View style={{ flex: 1, minWidth: 0, gap: 6 }}><View style={{ alignItems: 'center', gap: 6 }}><MonPic id={x.id} size={96} /><A to="dex" id={x.id} s={18} style={{ textAlign: 'center' }}>{monLabel(x)}</A><View style={{ flexDirection: 'row', gap: 4 }}>{x.types.map((y) => <TypeTag key={y} id={y} bare={x.types.length > 1} />)}</View></View></View>;
  return <View style={{ width, backgroundColor: th.card, borderRadius: R, padding: 12, gap: 10 }}>
    {mega ? <View style={{ gap: 6 }}><View style={{ flexDirection: 'row', gap: 10 }}>{looks(s)}{looks(mega)}</View><T s={15} style={{ textAlign: 'center' }}>Level {p.level} {p.gender}</T></View>
      : <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><MonPic id={s.id} size={84} /><View style={{ flex: 1, minWidth: 0, gap: 4 }}><A to="dex" id={s.id} s={19}>{monLabel(s)}</A><T s={15}>Level {p.level} {p.gender}</T><Types ids={s.types} /></View></View>}
    <View style={{ gap: 5 }}>
      {line('Item', p.item ? <ItemLink id={p.item} s={15} /> : 'None')}
      {line('Ability', <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 }}>{p.ability ? <Hint title={d.abilities[p.ability]?.name ?? '?'} text={d.abilities[p.ability]?.description ?? ''} /> : <T s={15}>Varies</T>}{mega && <><T s={15}>then</T><Hint title={d.abilities[mega.abilities[0]]?.name ?? '?'} text={d.abilities[mega.abilities[0]]?.description ?? ''} /></>}</View>)}
      {line('Nature', p.nature < 0 ? 'Varies' : <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, alignItems: 'baseline' }}><T s={15}>{NATURES[p.nature]}</T><NatureMark n={p.nature} /></View>)}
    </View>
    <View>{p.moves.map((m, k) => { const v = d.moves[m]; return <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 }}><TypeTag id={v.type} bare /><View style={{ flex: 1, minWidth: 0 }}><MoveLink id={m} s={15} /></View><T s={14} c="soft">{v.accuracy && v.accuracy < 100 ? `${v.accuracy}%` : ''}</T><T s={15} w={600} style={{ width: 34, textAlign: 'right' }}>{v.power > 1 ? v.power : '–'}</T></View>; })}</View>
    <View style={{ flexDirection: 'row', gap: 16 }}><View style={{ flex: 1, minWidth: 0 }}><MiniBars stats={s.stats} bst={s.bst} now={p.stats} level={p.level} /></View>{mega && <View style={{ flex: 1, minWidth: 0 }}><MiniBars stats={mega.stats} bst={mega.bst} now={megaStats ?? undefined} level={p.level} /></View>}</View>
    <Fold title="IVs and EVs" note={[!known ? 'IVs vary' : same ? `${p.ivs[0]} IVs` : 'mixed IVs', evs ? 'trained' : 'no EVs'].join(', ')}><View style={{ gap: 4 }}>
      {line('IVs', !known ? 'Varies' : same ? `${p.ivs[0]} each` : p.ivs.map((v, k) => `${v} ${SHORT[k]}`).join(', '))}
      {line('EVs', evs || 'None')}</View></Fold>
    <Pressable role="button" onPress={() => { calc.face(t, t.party.indexOf(p)); go('damage'); }} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 32 }}><Icon name="sword" size={18} color={th.accent} /><T s={15} w={600} c="accent">Calculate damage</T></Pressable>
  </View>;
}

export function Party({ t }: { t: Trainer }) {
  const w = usePane(), n = Math.max(1, Math.floor((w + 14) / 344)), width = Math.floor((w - 14 * (n - 1)) / n);
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'stretch' }}>{t.party.map((p, i) => <MonCard key={i} p={p} t={t} width={width} />)}</View>;
}
export function TrainerNotes({ t, level = true }: { t: Trainer; /** Name the difficulty, where the page does not already. */ level?: boolean }) {
  const d = useDex(), named = level && !!t.difficulty;
  return <View style={{ gap: 4 }}>
    {(t.double || named) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{named && <Chip>{t.difficulty}</Chip>}{t.double && <Chip>Double battle</Chip>}</View>}
    {t.items.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}><T s={15} c="soft">Uses</T>{t.items.filter((x) => d.items[x]).map((x, i) => <ItemLink key={i} id={x} s={15} />)}</View>}
  </View>;
}
export function TrainerCard({ t, title = true }: { t: Trainer; title?: boolean }) {
  return <View style={{ marginBottom: 28, gap: 12 }}>
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><TrainerPic pic={t.pic} size={88} /><View style={{ flex: 1, minWidth: 0, gap: 4 }}>
      {title && <Pressable {...linkProps('trainers', t.id)}><T s={20} w={600} c="accent">{t.className} {t.name}</T></Pressable>}
      {t.maps.length > 0 && <T>{t.maps.slice(0, 3).map((m, i) => <T key={m}>{i > 0 && ', '}<MapLink id={m} /></T>)}</T>}
      <TrainerNotes t={t} /></View></View>
    <Party t={t} />
  </View>;
}
