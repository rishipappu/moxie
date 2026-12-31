import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { RomError } from '../core';
import { Bosses, Gyms } from './battles';
import { CalcContext, useCalc } from './calc';
import { DamagePage } from './damage';
import { buildDex, DexContext, type Dex } from './dex';
import { dropOldRom, listEntries, pickFile, putEntry, readNote, readOldRom, readRom, removeEntry, writeNote } from './files';
import { Walkthrough } from './guide';
import { describe, heading, romId, unpack, type Entry, type Picked } from './library';
import { Items, Moves, Places, Trainers } from './lists';
import { MapPage } from './map';
import { Pokedex } from './pokedex';
import { go, linkProps, reset, TABS, useRoute, type Tab } from './routes';
import { Shelf } from './shelf';
import { ModeContext, R, ThemeProvider, useMode, useTheme, type Mode } from './theme';
import { Choice, HintHost, Icon, IconBtn, LevelContext, LookButton, T, useEdge, useStrip, web } from './ui';
import { Wordmark } from './wordmark';

interface Open { dex: Dex; entry: Entry }

export default function App() {
  const [ready] = useFonts({
    HankenGrotesk_400Regular: require('@expo-google-fonts/hanken-grotesk/400Regular/HankenGrotesk_400Regular.ttf'), HankenGrotesk_600SemiBold: require('@expo-google-fonts/hanken-grotesk/600SemiBold/HankenGrotesk_600SemiBold.ttf'), FiraSans_600SemiBold: require('@expo-google-fonts/fira-sans/600SemiBold/FiraSans_600SemiBold.ttf'),
  });
  const [entries, setEntries] = useState<Entry[] | null>(null), [open, setOpen] = useState<Open | null>(null), [busy, setBusy] = useState('Opening your library'), [error, setError] = useState(''), working = useRef(false);
  const [mode, setMode] = useState<Mode>('auto'), theme = useMode(mode), look = useMemo(() => ({ mode, set: (m: Mode) => { setMode(m); void writeNote('look', m); } }), [mode]);
  const calc = useCalc(open?.dex ?? null);
  const refresh = async () => setEntries((await listEntries()).sort((a, b) => b.opened - a.opened));

  const load = useCallback(async (get: () => Promise<Picked | null>, name: string, id?: string) => {
    if (working.current) return;
    working.current = true; setError('');
    try {
      if (name) { setBusy(`Reading ${name}`); await new Promise((r) => setTimeout(r, 50)); } // let the message paint first
      const file = await get();
      if (!file) { if (id) throw new RomError('That ROM is no longer on this device. Add it again.'); return; }
      setBusy(`Reading ${file.name}`); await new Promise((r) => setTimeout(r, 50));
      const bytes = unpack(file.bytes), dex = buildDex(bytes), entry = describe(dex, id ?? romId(bytes), file.name);
      try { await putEntry(entry, id ? undefined : bytes); await writeNote('current', entry.id); } catch { setError('There was no room to keep this game, so you will need to add it again next time.'); }
      setOpen({ dex, entry }); await refresh();
    } catch (e) { setError(e instanceof RomError ? e.message : 'This ROM could not be read. It may be damaged or heavily modified.'); }
    finally { working.current = false; setBusy(''); }
  }, []);
  const openEntry = useCallback((e: Entry) => load(async () => { const bytes = await readRom(e.id); return bytes && { name: e.name, bytes }; }, e.name, e.id), [load]);

  useEffect(() => { void readNote<Mode>('look', 'auto').then(setMode); }, []);
  useEffect(() => { void (async () => {
    const old = await readOldRom();
    if (old?.bytes) { await load(async () => old, old.name); await dropOldRom(); return; }
    const all = await listEntries(), last = await readNote('current', '');
    await refresh();
    // A reload goes back to the game that was open.
    const e = all.find((x) => x.id === last);
    if (e) await openEntry(e); else setBusy('');
  })(); }, []);

  const leave = () => { void writeNote('current', ''); setOpen(null); setError(''); reset(); };
  if (!ready) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><ModeContext.Provider value={look}><ThemeProvider value={theme}>
    <StatusBar style={theme.dark ? 'light' : 'dark'} />
    {open && calc ? <DexContext.Provider value={open.dex} key={open.entry.id}><CalcContext.Provider value={calc}><Game open={open} error={error} leave={leave} /></CalcContext.Provider></DexContext.Provider>
      : <Shelf entries={entries} busy={busy} error={error} add={() => void load(pickFile, '')} open={(e) => void openEntry(e)} remove={(e) => void removeEntry(e.id).then(refresh)} drop={(f) => void load(async () => ({ name: f.name, bytes: f.size > 70 * 1024 * 1024 ? new Uint8Array(0) : new Uint8Array(await f.arrayBuffer()) }), f.name)} />}
  </ThemeProvider></ModeContext.Provider></SafeAreaProvider>;
}

function Game({ open: { dex, entry }, error, leave }: { open: Open; error: string; leave: () => void }) {
  const t = useTheme(), route = useRoute(), strip = useStrip(), edge = useEdge(), [level, setLevel] = useState(dex.difficulties.includes('Difficult') ? 'Difficult' : dex.difficulties[0] ?? ''), name = heading(entry);
  const Screen = { dex: Pokedex, items: Items, places: Places, gyms: Gyms, bosses: Bosses, moves: Moves, trainers: Trainers, map: MapPage, damage: DamagePage, guide: () => <Walkthrough rom={entry.id} /> }[route.tab] as ComponentType<{ id: number | null }>;
  return <LevelContext.Provider value={{ level, set: setLevel }}><HintHost reset={`${route.tab}${route.id}`}><View style={{ flex: 1, backgroundColor: t.bg }}>
    <View role="banner" style={{ backgroundColor: t.head, paddingTop: 10 + edge.top, paddingLeft: edge.left, paddingRight: edge.right, paddingBottom: strip ? 0 : 10, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 }}>
        <Wordmark head /><View style={{ flex: 1, minWidth: 0 }}>{strip && <View style={{ borderLeftWidth: 1, borderColor: t.headSoft, marginLeft: 6, paddingLeft: 16 }}><GameName {...name} /></View>}</View>
        <LookButton /><IconBtn head label="Games" icon="games" onPress={leave} /></View>
      {strip ? <TabStrip tab={route.tab} /> : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 }}><View style={{ flex: 1, minWidth: 0 }}><GameName {...name} /></View><View style={{ flex: 1, minWidth: 0 }}><TabMenu tab={route.tab} /></View></View>}
    </View>
    {!!error && <T role="alert" w={600} c="accent" style={{ paddingHorizontal: 16, paddingTop: 10 }}>{error}</T>}
    <View role="main" style={{ flex: 1, minHeight: 0, paddingBottom: route.tab === 'map' ? 0 : edge.bottom }}><Screen key={route.tab} id={route.id} /></View>
  </View></HintHost></LevelContext.Provider>;
}

const GameName = ({ title, version }: { title: string; version: string }) => <View><T h={1} s={16} w={600} c="headInk" lines={2} style={{ lineHeight: 20 }}>{title}</T>{!!version && <T h={2} s={13} c="headSoft" lines={1} style={{ lineHeight: 17 }}>{version}</T>}</View>;
/** Phones and tablets: one button that says where you are and opens the list of pages under it. */
function TabMenu({ tab }: { tab: Tab }) {
  const t = useTheme(), edge = useEdge(), [open, setOpen] = useState(false), [at, setAt] = useState({ x: 16, y: 0, w: 0 }), ref = useRef<View>(null), close = () => setOpen(false);
  const show = () => ref.current?.measureInWindow((x, y, w, h) => { const page = web ? document.body.getBoundingClientRect() : { x: 0, y: 0 }; const wide = Math.max(w, 220); setAt({ x: x - page.x + w - wide, y: y - page.y + h + 6, w: wide }); setOpen(true); });
  return <View role="navigation">
    <Pressable ref={ref} role="button" aria-label={`Page: ${TABS.find(([k]) => k === tab)![1]}`} aria-expanded={open} onPress={show} style={({ pressed }) => ({ minHeight: 40, borderRadius: R, backgroundColor: t.headDeep, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', opacity: pressed ? 0.8 : 1 })}><T s={15} w={600} c="headInk" lines={1} style={{ flex: 1 }}>{TABS.find(([k]) => k === tab)![1]}</T><Icon name="chevronDown" size={24} color={t.headInk} /></Pressable>
    {open && <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={close}><Pressable aria-label="Close" onPress={close} style={{ flex: 1, backgroundColor: t.veil }}>
      <ScrollView style={{ position: 'absolute', left: at.x, top: at.y, width: at.w, bottom: edge.bottom + 12 }} contentContainerStyle={{ backgroundColor: t.bg, borderRadius: R, padding: 6 }}>{TABS.map(([k, n]) => <Choice key={k} on={k === tab} label={n} onPress={() => { close(); go(k); }} />)}</ScrollView></Pressable></Modal>}
  </View>;
}
function TabStrip({ tab }: { tab: Tab }) {
  const t = useTheme();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} role="navigation" contentContainerStyle={{ paddingHorizontal: 12, gap: 2 }}>
    {TABS.map(([k, name]) => { const on = k === tab; return <Pressable key={k} {...linkProps(k)} aria-current={on ? 'page' : undefined} style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({ minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, borderTopLeftRadius: R, borderTopRightRadius: R, backgroundColor: on ? t.bg : hovered ? t.headDeep : 'transparent' })}><T s={15} w={on ? 600 : 400} c={on ? 'ink' : 'headInk'}>{name}</T></Pressable>; })}</ScrollView>;
}
