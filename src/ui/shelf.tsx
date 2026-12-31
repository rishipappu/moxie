/** The library, laid out like the Games screen in Delta: a plus button, a search box and a grid of covers. */
import { useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { COVERS } from './covers';
import { matcher } from './dex';
import { heading, type Entry } from './library';
import { R, useTheme } from './theme';
import { Icon, IconBtn, LookButton, Search, T, useEdge, web } from './ui';
import { Wordmark } from './wordmark';

const pixels = web ? ({ imageRendering: 'pixelated' } as object) : null;

function Cover({ e, size, open, more, busy }: { e: Entry; size: number; open: () => void; more: () => void; busy: boolean }) {
  const [a, b] = COVERS[e.theme].colors, { title, version } = heading(e);
  return <View style={{ width: size }}>
    <Pressable role="button" aria-label={`Open ${title}`} disabled={busy} onPress={open} onLongPress={more} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ gap: 6, opacity: busy ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : hovered ? 1.02 : 1 }] })}>
      <View style={{ width: size, height: size, borderRadius: R + 2, overflow: 'hidden', backgroundColor: a }}>
        <View style={{ position: 'absolute', left: -size * 0.2, right: -size * 0.2, bottom: -size * 0.3, height: size * 0.68, backgroundColor: b, transform: [{ rotate: '-8deg' }] }} />
        {!!e.picture && <Image source={{ uri: e.picture }} aria-hidden resizeMode="contain" style={[{ position: 'absolute', left: size * 0.06, top: size * 0.06, width: size * 0.88, height: size * 0.88 }, pixels]} />}
      </View>
      <View style={{ paddingRight: 34, minHeight: 36 }}><T s={14} w={600} lines={3} style={{ lineHeight: 18 }}>{title}</T>{!!version && <T s={13} c="soft" lines={1} style={{ lineHeight: 18, marginRight: -34 }}>{version}</T>}</View>
    </Pressable>
    <View style={{ position: 'absolute', right: 0, top: size + 6 }}><IconBtn label={`Options for ${title}`} icon="more" size={30} onPress={more} /></View>
  </View>;
}

export function Shelf({ entries, busy, error, add, open, remove, drop }: { entries: Entry[] | null; busy: string; error: string; add: () => void; open: (e: Entry) => void; remove: (e: Entry) => void; drop: (f: File) => void }) {
  const t = useTheme(), { width } = useWindowDimensions(), edge = useEdge(), [over, setOver] = useState(false), [q, setQ] = useState(''), [menu, setMenu] = useState<Entry | null>(null);
  const pad = width < 600 ? 16 : 32, room = Math.min(width, 1200) - pad * 2, gap = width < 600 ? 14 : 22, n = Math.max(2, Math.floor((room + gap) / (width < 600 ? 116 : 162))), size = Math.floor((room - gap * (n - 1)) / n);
  const depth = useRef(0), zone = web ? { onDragEnter: () => { depth.current++; setOver(true); }, onDragLeave: () => { if (--depth.current <= 0) { depth.current = 0; setOver(false); } }, onDragOver: (e: DragEvent) => e.preventDefault(), onDrop: (e: DragEvent) => { e.preventDefault(); depth.current = 0; setOver(false); const f = e.dataTransfer?.files[0]; if (f) drop(f); } } : {};
  const empty = entries?.length === 0, list = useMemo(() => { const hit = matcher(q); return (entries ?? []).filter((e) => hit(`${e.name} ${heading(e).title} ${e.game}`)); }, [entries, q]);
  const action = (label: string, icon: string, run: () => void) => <Pressable role="button" onPress={() => { setMenu(null); run(); }} style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 18, borderTopWidth: 1, borderColor: t.line, backgroundColor: hovered ? t.picked : 'transparent' })}><T s={17}>{label}</T><Icon name={icon} color={t.ink} /></Pressable>;
  return <View {...(zone as object)} style={{ flex: 1, backgroundColor: over ? t.picked : t.bg }}>
    <View style={{ backgroundColor: t.head, paddingTop: edge.top + 6, paddingBottom: 12, paddingHorizontal: pad, gap: 8 }}><View style={{ maxWidth: 1136, width: '100%', alignSelf: 'center', gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}><View role="heading" aria-level={1} style={{ flex: 1 }}><Wordmark head /></View><LookButton /><IconBtn head label="Import a game" icon="plus" disabled={!!busy} onPress={add} /></View>
      <Search id="shelf-search" value={q} set={setQ} hint="Search" /></View></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: pad, paddingBottom: pad + edge.bottom, maxWidth: 1200, width: '100%', alignSelf: 'center', gap: 22, flexGrow: 1 }}>
      {(!!busy || !!error) && <View role={error ? 'alert' : 'status'} style={{ backgroundColor: t.card, borderRadius: R, padding: 14, borderWidth: 1, borderColor: error ? t.accent : t.line }}><T w={600}>{error || `${busy}…`}</T></View>}
      {empty && !busy && <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 30 }}><Wordmark height={64} /><T s={28} c="soft" style={{ marginTop: 14 }}>No Games</T><T s={17} c="soft" style={{ textAlign: 'center', maxWidth: 380 }}>You can import games by pressing the + button in the top right.{web ? ' You can also drop a file here.' : ''}</T></View>}
      {!empty && !!q && !list.length && <T c="soft" style={{ textAlign: 'center' }}>No games match.</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{list.map((e) => <Cover key={e.id} e={e} size={size} busy={!!busy} open={() => open(e)} more={() => setMenu(e)} />)}</View>
      <T s={13} c="soft" style={{ textAlign: 'center', marginTop: 'auto', alignSelf: 'center', maxWidth: 520 }}>Supports English Pokémon GBA games and many hacks of them, as .gba or .zip. Games stay on this device and are never uploaded.</T>
      <T s={12} c="soft" style={{ textAlign: 'center', alignSelf: 'center', maxWidth: 520, marginTop: -14 }}>Moxie is a free fan project, not affiliated with or endorsed by Nintendo. Pokémon names and images are © Nintendo, Creatures Inc. and GAME FREAK inc.</T>
    </ScrollView>
    {menu && <Modal visible transparent animationType="fade" onRequestClose={() => setMenu(null)}><Pressable aria-label="Close" onPress={() => setMenu(null)} style={{ flex: 1, backgroundColor: t.veil, alignItems: 'center', justifyContent: 'center', padding: 24 }}><View style={{ width: '100%', maxWidth: 320, backgroundColor: t.card, borderRadius: R * 2, overflow: 'hidden' }}>
      <View style={{ padding: 14, alignItems: 'center' }}><T w={600} style={{ textAlign: 'center' }}>{heading(menu).title}</T>{!!heading(menu).version && <T s={14} c="soft">{heading(menu).version}</T>}<T s={14} c="soft">{menu.pokemon} Pokémon, {menu.bosses} bosses</T></View>
      {action('Open', 'open', () => open(menu))}{action('Remove from this device', 'trash', () => remove(menu))}{action('Cancel', 'close', () => {})}</View></Pressable></Modal>}
  </View>;
}
