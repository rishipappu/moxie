/** The region map: every connected map drawn from the ROM's own tiles, stitched together, with drag and zoom. */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, View, type GestureResponderEvent } from 'react-native';
import type { Region } from '../core';
import { monLabel, useDex } from './dex';
import { go, linkProps } from './routes';
import { R, useTheme } from './theme';
import { Icon, ItemPic, MonIcon, Pick, T, usePane, useWide, web } from './ui';

/** One map on its own, for a place's page. */
export function MapPicture({ id }: { id: number }) {
  const d = useDex(), t = useTheme(), pane = usePane(), [uri, setUri] = useState(''), [size, setSize] = useState<[number, number]>([0, 0]);
  useEffect(() => { // after the page itself has painted
    const h = setTimeout(() => { let dims: [number, number] = [0, 0]; const probe = d.atlas.regions.flatMap((r) => r.places).find((p) => p.map === id), k = probe && probe.width * probe.height > 3000 ? 8 : 16; const u = d.picture(`m${id}.${k}`, () => d.atlas.picture(id, k), 1, true); if (u) { const b = d.atlas.size(id); if (b) dims = b; } setUri(u); setSize(dims); }, 30);
    return () => clearTimeout(h);
  }, [d, id]);
  if (!uri || !size[0]) return null;
  const scale = Math.min((pane || 600) / size[0], 340 / size[1], 24), w = size[0] * scale, h = size[1] * scale;
  return <View style={{ backgroundColor: t.sea, borderRadius: R, overflow: 'hidden', alignSelf: 'flex-start' }}><Image source={{ uri }} accessibilityLabel={`Map of ${d.maps[id].name}`} style={[{ width: w, height: h }, web && scale >= 16 && ({ imageRendering: 'pixelated' } as object)]} /></View>;
}

const ACROSS = 11, DOWN = 7, STEP = 16;
/** A small picture of one spot, with the tile marked. Without a tile it shows the whole map. `item` is drawn on the tile. */
export function Spot({ map, x, y, item, wait }: { map: number; x?: number; y?: number; item: number; wait: number }) {
  const d = useDex(), t = useTheme(), [uri, setUri] = useState(''), size = useMemo(() => d.atlas.size(map), [d, map]);
  const exact = !!size && x !== undefined && y !== undefined && x >= 0 && y >= 0 && x < size[0] && y < size[1];
  const w = size ? Math.min(ACROSS, size[0]) : 0, h = size ? Math.min(DOWN, size[1]) : 0, hold = (v: number, room: number, all: number) => Math.max(0, Math.min(all - room, v - (room >> 1)));
  const left = exact ? hold(x!, w, size[0]) : 0, top = exact ? hold(y!, h, size[1]) : 0;
  useEffect(() => { // one at a time, after the words have painted
    if (!size) return;
    const later = setTimeout(() => setUri(exact ? d.picture(`s${map}.${left}.${top}`, () => d.atlas.picture(map, 16, { x: left, y: top, width: w, height: h }), 1, true) : d.picture(`m${map}.4`, () => d.atlas.picture(map, 4), 1, true)), 20 + wait * 25);
    return () => clearTimeout(later);
  }, [d, map, left, top, exact]);
  if (!size) return null;
  const W = ACROSS * STEP, H = DOWN * STEP, dx = (W - w * STEP) / 2, dy = (H - h * STEP) / 2;
  return <View role="img" aria-label={exact ? `The spot on ${d.maps[map].name}` : `Map of ${d.maps[map].name}`} style={{ width: W, height: H, borderRadius: R, backgroundColor: t.sea, overflow: 'hidden' }}>
    {!!uri && <Image source={{ uri }} fadeDuration={0} resizeMode={exact ? 'stretch' : 'contain'} style={[exact ? { position: 'absolute', left: dx, top: dy, width: w * STEP, height: h * STEP } : { width: W, height: H }, web && exact && ({ imageRendering: 'pixelated' } as object)]} />}
    {!!uri && exact && <View style={{ position: 'absolute', left: dx + (x! - left) * STEP - 5, top: dy + (y! - top) * STEP - 5, width: STEP + 10, height: STEP + 10, borderWidth: 1, borderColor: '#fff' }}><View style={{ flex: 1, borderWidth: 3, borderColor: '#d11f2a', alignItems: 'center', justifyContent: 'center' }}>{item > 0 && <ItemPic id={item} size={18} />}</View></View>}
  </View>;
}

const UNIT = 8; // screen pixels a block takes at scale 1
type Place = Region['places'][number];
const Tile = memo(function Tile({ p, k, on, press, name }: { p: Place; k: number; on: number; press: (m: number) => void; name: string }) {
  const d = useDex(), t = useTheme(), uri = d.picture(`m${p.map}.${k}`, () => d.atlas.picture(p.map, k), 1, true);
  // A hair of overlap hides seams between neighbours when the browser rounds sizes.
  return <Pressable onPress={() => press(p.map)} role="button" aria-label={name} style={{ position: 'absolute', left: p.x * UNIT, top: p.y * UNIT, width: p.width * UNIT + 0.6, height: p.height * UNIT + 0.6 }}>
    {!!uri && <Image source={{ uri }} fadeDuration={0} resizeMode="stretch" style={{ width: '100%', height: '100%' }} />}
    {on > 0 && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderWidth: on, borderColor: t.pop }} />}
  </Pressable>;
});

export function MapPage({ id }: { id: number | null }) {
  const d = useDex(), t = useTheme(), wide = useWide(), regions = d.atlas.regions;
  const asked = id !== null ? d.regionOf.get(id) ?? -1 : -1, [at, setAt] = useState(Math.max(0, asked)), region = regions[at];
  useEffect(() => { if (asked >= 0) setAt(asked); }, [asked, id]);
  const [box, setBox] = useState({ w: 0, h: 0 }), [shown, setShown] = useState(0), [seen, setSeen] = useState({ x: 0, y: 0, s: 1 });
  const view = useRef({ x: 0, y: 0, s: 1 }), ax = useRef(new Animated.Value(0)).current, ay = useRef(new Animated.Value(0)).current, as = useRef(new Animated.Value(1)).current, inverse = useRef(Animated.divide(1, as)).current;
  const fit = region && box.w ? Math.min(box.w / (region.width * UNIT), box.h / (region.height * UNIT)) * (box.w < 600 ? 0.86 : 0.94) : 1, least = Math.min(fit, 1) * 0.9, most = 5;
  const live = useRef({ box, region, least }); live.current = { box, region, least };

  const move = useCallback((x: number, y: number, s: number) => {
    const { box: b, region: r, least: lo } = live.current; if (!r) return;
    s = Math.max(lo, Math.min(most, s));
    const w = r.width * UNIT * s, h = r.height * UNIT * s, hold = (v: number, size: number, room: number) => (size <= room ? (room - size) / 2 : Math.min(room * 0.35, Math.max(room * 0.65 - size, v)));
    view.current = { x: hold(x, w, b.w), y: hold(y, h, b.h), s };
    ax.setValue(view.current.x); ay.setValue(view.current.y); as.setValue(s);
  }, []);
  const settle = useCallback(() => setSeen({ ...view.current }), []);
  const zoom = useCallback((factor: number, cx?: number, cy?: number) => {
    const { box: b, least: lo } = live.current, v = view.current, s = Math.max(lo, Math.min(most, v.s * factor)), px = cx ?? b.w / 2, py = cy ?? b.h / 2;
    move(px - ((px - v.x) * s) / v.s, py - ((py - v.y) * s) / v.s, s);
  }, [move]);
  // Show the whole region first, or go straight to the place the link asked for.
  useEffect(() => {
    if (!region || !box.w) return;
    const p = region.places.find((x) => x.map === id);
    if (p && asked === at) { const s = Math.max(fit, Math.min(2.4, Math.min(box.w / (p.width * UNIT), box.h / (p.height * UNIT)) * 0.6)); move(box.w / 2 - (p.x + p.width / 2) * UNIT * s, box.h * (wide ? 0.5 : 0.36) - (p.y + p.height / 2) * UNIT * s, s); }
    else move(0, 0, fit);
    settle();
  }, [region, box.w, box.h, id]);
  // Draw a few maps a frame so the page never freezes.
  useEffect(() => setShown(0), [region]);
  useEffect(() => { if (region && shown < region.places.length) { const h = requestAnimationFrame(() => setShown((n) => n + 6)); return () => cancelAnimationFrame(h); } }, [shown, region]);

  const grab = useRef<{ x: number; y: number; s: number; d: number; cx: number; cy: number } | null>(null), pad = useRef<View>(null), corner = useRef({ x: 0, y: 0 });
  const pinch = (e: GestureResponderEvent) => { const [a, b] = e.nativeEvent.touches; return { d: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), cx: (a.pageX + b.pageX) / 2 - corner.current.x, cy: (a.pageY + b.pageY) / 2 - corner.current.y }; };
  const dragged = useRef(0), done = () => { dragged.current = Date.now(); settle(); };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (e, g) => e.nativeEvent.touches.length > 1 || Math.hypot(g.dx, g.dy) > 5,
    onMoveShouldSetPanResponderCapture: (e, g) => e.nativeEvent.touches.length > 1 || Math.hypot(g.dx, g.dy) > 5,
    onPanResponderGrant: () => { grab.current = null; pad.current?.measureInWindow((x, y) => { corner.current = { x, y }; }); },
    onPanResponderMove: (e, g) => {
      const two = e.nativeEvent.touches.length > 1;
      if (two) { const p = pinch(e); if (!grab.current?.d) grab.current = { ...view.current, ...p }; const s0 = grab.current, s = Math.max(live.current.least, Math.min(most, (s0.s * p.d) / s0.d)); move(p.cx - ((s0.cx - s0.x) * s) / s0.s, p.cy - ((s0.cy - s0.y) * s) / s0.s, s); return; }
      if (!grab.current || grab.current.d) grab.current = { ...view.current, d: 0, cx: g.dx, cy: g.dy };
      move(grab.current.x + g.dx - grab.current.cx, grab.current.y + g.dy - grab.current.cy, view.current.s);
    },
    onPanResponderRelease: done, onPanResponderTerminate: done,
  })).current;
  useEffect(() => {
    if (!web) return;
    const el = pad.current as unknown as HTMLElement | null; if (!el) return;
    let h = 0;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top); clearTimeout(h); h = setTimeout(settle, 120) as unknown as number; };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { clearTimeout(h); el.removeEventListener('wheel', wheel); };
  }, [zoom, settle, !!region]);

  const press = useCallback((m: number) => { if (Date.now() - dragged.current > 200) go('map', m); }, []); // letting go of a drag is not a tap
  const options = useMemo(() => region ? [['', 'Choose a place'] as [string, string], ...region.places.map((p): [string, string] => [String(p.map), d.maps[p.map].name]).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }))] : [], [region, d]);
  if (!region) return <T c="soft" style={{ padding: 20 }}>No maps could be drawn from this ROM.</T>;
  const inside = (p: Place) => { const s = seen.s * UNIT; return seen.x + (p.x + p.width) * s > -80 && seen.x + p.x * s < box.w + 80 && seen.y + (p.y + p.height) * s > -80 && seen.y + p.y * s < box.h + 80; };
  const px = seen.s * UNIT, detail = px > 11 ? 16 : px > 4.6 ? 8 : 4, picked = region.places.find((p) => p.map === id), tour = (n: number, label: string, icon: string) => <Pressable role="button" aria-label={label} onPress={() => { if (n) zoom(n); else move(0, 0, fit); settle(); }} style={{ width: 42, height: 42, borderRadius: R, backgroundColor: t.bg, borderWidth: 1, borderColor: t.line, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color={t.ink} /></Pressable>;
  const named = new Set<string>(), taken: { x: number; y: number; w: number }[] = [], labels = region.places.filter((p) => { const m = d.maps[p.map], town = m.type === 1 || m.type === 2; if (named.has(m.area) || (!town && px < 3.6 && region.places.length > 6) || p.width * p.height < 200) return false;
    // Leave out a name that would sit on top of another.
    const x = (p.x + p.width / 2) * px, y = (p.y + p.height / 2) * px, w = m.area.length * 7.4 + 16;
    if (taken.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < 22)) return false;
    taken.push({ x, y, w }); named.add(m.area); return true; });
  return <View style={{ flex: 1, minHeight: 0 }}>
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Pick id="map-region" label="Region" hideLabel value={String(at)} set={(v) => { setAt(+v); go('map'); }} options={regions.map((r, i) => [String(i), r.name])} />
      <Pick id="map-place" label="Place" hideLabel value={picked ? String(picked.map) : ''} set={(v) => go('map', v ? +v : null)} options={options} /></View>
    <View ref={pad} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setBox({ w, h }); }} {...pan.panHandlers} style={[{ flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: t.sea }, web && ({ touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object)]}>
      {box.w > 0 && <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: region.width * UNIT, height: region.height * UNIT, transformOrigin: '0 0', transform: [{ translateX: ax }, { translateY: ay }, { scale: as }] }}>
        {region.places.slice(0, shown).map((p) => <Tile key={p.map} p={p} k={inside(p) ? detail : 4} on={p.map === id ? 4 / seen.s : 0} press={press} name={d.maps[p.map].name} />)}
        {labels.map((p) => <Animated.View key={`l${p.map}`} pointerEvents="none" style={{ position: 'absolute', left: (p.x + p.width / 2) * UNIT, top: (p.y + p.height / 2) * UNIT, width: 0, height: 0, alignItems: 'center', justifyContent: 'center', transform: [{ scale: inverse }] }}>
          <View style={{ position: 'absolute', left: -120, width: 240, top: -12, alignItems: 'center' }}><View style={{ backgroundColor: 'rgba(10,12,20,.78)', borderRadius: 4, paddingHorizontal: 7, paddingVertical: 1 }}><T s={13} w={600} lines={1} style={{ color: '#fff' }}>{d.maps[p.map].area}</T></View></View></Animated.View>)}
      </Animated.View>}
      <View style={{ position: 'absolute', right: 14, top: 14, gap: 8 }}>{tour(1.6, 'Zoom in', 'plus')}{tour(1 / 1.6, 'Zoom out', 'minus')}{tour(0, 'Show the whole region', 'fit')}</View>
      {id !== null && d.maps[id] && asked === at && <PlaceCard id={id} />}
    </View>
  </View>;
}

function PlaceCard({ id }: { id: number }) {
  const d = useDex(), t = useTheme(), m = d.maps[id], mons = [...new Set((d.tablesByMap.get(id) ?? []).flatMap((e) => e.slots.map((s) => s.species)))], n = (d.trainersByMap.get(id) ?? []).length, items = (d.sourcesByMap.get(id) ?? []).length;
  const bits = [n && `${n} ${n === 1 ? 'trainer' : 'trainers'}`, items && `${items} ${items === 1 ? 'item' : 'items'}`].filter(Boolean).join(', ');
  return <View style={[{ position: 'absolute', left: 14, right: 14, bottom: 14, maxWidth: 400, backgroundColor: t.bg, borderRadius: R * 2, padding: 14, gap: 6 }, web && ({ cursor: 'auto' } as object)]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><T s={20} w={600} style={{ flex: 1 }}>{m.name}</T><Pressable role="button" aria-label="Close" onPress={() => go('map')} style={{ padding: 8 }}><Icon name="close" size={22} color={t.soft} /></Pressable></View>
    {mons.length > 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>{mons.slice(0, 9).map((s) => <Pressable key={s} {...linkProps('dex', s)} aria-label={monLabel(d.species[s])}><MonIcon id={s} size={36} /></Pressable>)}{mons.length > 9 && <T s={14} c="soft">+{mons.length - 9}</T>}</View> : <T s={15} c="soft">No wild Pokémon</T>}
    {!!bits && <T s={15}>{bits}</T>}
    <Pressable {...linkProps('places', id)} style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}><T w={600} c="accent">Encounters, items and trainers here</T></Pressable>
  </View>;
}
