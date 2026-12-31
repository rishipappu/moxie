/** Building blocks: text, links, buttons, sprites, tags, pickers and the list-and-detail layout. */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FlatList, Image, Modal, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { NATURES, natureEffect, STAT_NAMES, type Bitmap, type Stats, type Trainer } from '../core';
import { fits, matcher, monLabel, topLevel, useDex } from './dex';
import icons from './icons.json';
import { back, go, linkProps, type Tab } from './routes';
import { ModeContext, R, useTheme, type Mode, type Theme } from './theme';

export const SHORT = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
export const web = Platform.OS === 'web';
/** The app's typeface, at two weights. To use another one, change these names and the files loaded in App.tsx. */
const FACE = { 400: 'HankenGrotesk_400Regular', 600: 'HankenGrotesk_600SemiBold' } as const;
/** Pokémon types keep Pokémon Database's Fira Sans. */
const TYPE_FACE = { fontFamily: 'FiraSans_600SemiBold' };
export type Weight = keyof typeof FACE;
export const face = (w: Weight) => ({ fontFamily: FACE[w] });
/** The browser prototype draws a phone, so it says how much the phone's own bars cover. */
export const useEdge = () => { const real = useSafeAreaInsets(), fake = (globalThis as { phoneEdges?: typeof real }).phoneEdges; return fake ?? real; };
export const useWide = () => useWindowDimensions().width >= 900;
/** Tabs across the top are for wide browser windows. The app always uses the drop-down. */
export const useStrip = () => useWide() && web;

type Ink = 'up' | 'down' | 'ink' | 'soft' | 'accent' | 'headInk' | 'headSoft' | 'popInk';
export function T({ s = 16, w = 400, c = 'ink', style, children, lines, h, ...rest }: { s?: number; w?: Weight; c?: Ink; style?: StyleProp<TextStyle>; children?: ReactNode; lines?: number; h?: 1 | 2 | 3 | 4; [k: string]: unknown }) {
  const t = useTheme();
  return <Text {...(h ? { role: 'heading', 'aria-level': h } : {})} {...(lines ? { numberOfLines: lines } : {})} {...rest} style={[face(w), { fontSize: s, lineHeight: Math.round(s * (s > 24 ? 1.12 : 1.4)), color: t[c] }, style]}>{children}</Text>;
}
/** Links are the accent color in bold. Never blue, never underlined. */
export function A({ to, id, children, s, style }: { to: Tab; id?: number | null; children: ReactNode; s?: number; style?: StyleProp<TextStyle> }) {
  const t = useTheme(), [over, setOver] = useState(false);
  return <Text {...linkProps(to, id)} {...(web ? { onMouseEnter: () => setOver(true), onMouseLeave: () => setOver(false) } : {})} style={[face(600), { color: t.accent, textDecorationLine: 'none' }, s ? { fontSize: s, lineHeight: Math.round(s * 1.4) } : null, over && { opacity: 0.75 }, style]}>{children}</Text>;
}
export const H2 = ({ children }: { children: ReactNode }) => <T h={2} s={useWide() ? 30 : 25} w={600}>{children}</T>;
export const H3 = ({ children }: { children: ReactNode }) => <T h={3} s={useWide() ? 22 : 20} w={600} style={{ marginTop: useWide() ? 30 : 24, marginBottom: 8 }}>{children}</T>;

export const Icon = ({ name, size = 20, color }: { name: string; size?: number; color: string }) => { const d = (icons as Record<string, string>)[name]; return d ? <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><Path d={d} fill={color} /></Svg> : null; };

export function Btn({ label, onPress, icon, kind = 'plain', disabled }: { label: string; onPress: () => void; icon?: string; kind?: 'plain' | 'main' | 'head'; disabled?: boolean }) {
  const t = useTheme(), ink = kind === 'main' ? t.popInk : kind === 'head' ? t.headInk : t.ink;
  return <Pressable role="button" aria-label={label} disabled={disabled} onPress={onPress} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 40, borderRadius: R, paddingHorizontal: 14, backgroundColor: kind === 'main' ? t.pop : kind === 'head' ? t.headDeep : t.card, borderWidth: kind === 'plain' ? 1 : 0, borderColor: t.line, opacity: disabled ? 0.5 : pressed ? 0.7 : hovered ? 0.88 : 1 })}>
    {icon && <Icon name={icon} color={ink} />}<Text style={[face(600), { fontSize: 16, color: ink }]}>{label}</Text></Pressable>;
}

/** Square button with a picture on it. `quiet` is for use on the header. */
export function IconBtn({ label, icon, onPress, size = 44, head, disabled }: { label: string; icon: string; onPress: () => void; size?: number; head?: boolean; disabled?: boolean }) {
  const t = useTheme();
  return <Pressable role="button" aria-label={label} disabled={disabled} onPress={onPress} hitSlop={Math.max(0, (44 - size) / 2)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: size, height: size, borderRadius: R, alignItems: 'center', justifyContent: 'center', backgroundColor: head ? t.headDeep : t.card, borderWidth: head ? 0 : 1, borderColor: t.line, opacity: disabled ? 0.5 : pressed ? 0.7 : hovered ? 0.88 : 1 })}><Icon name={icon} size={Math.round(size * 0.54)} color={head ? t.headInk : t.ink} /></Pressable>;
}
const MODES: [Mode, string, string][] = [['auto', 'Match my device', 'auto'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']];
/** Light, dark, or whatever the device uses. */
export function LookButton() {
  const t = useTheme(), { mode, set } = useContext(ModeContext), [open, setOpen] = useState(false), close = () => setOpen(false);
  return <><IconBtn head label="Light or dark mode" icon={t.dark ? 'moon' : 'sun'} onPress={() => setOpen(true)} />
    {open && <Modal visible transparent animationType="fade" onRequestClose={close}><Pressable aria-label="Close" onPress={close} style={{ flex: 1, backgroundColor: t.veil, alignItems: 'center', justifyContent: 'center', padding: 24 }}><View style={{ width: '100%', maxWidth: 320, backgroundColor: t.bg, borderRadius: R * 2, padding: 8 }}>
      <T s={18} w={600} style={{ padding: 10 }}>Appearance</T>{MODES.map(([m, n, icon]) => <Choice key={m} on={m === mode} label={n} icon={icon} onPress={() => { set(m); close(); }} />)}</View></Pressable></Modal>}</>;
}
export function Choice({ on, label, icon, onPress, link }: { on?: boolean; label: string; icon?: string; onPress?: () => void; link?: object }) {
  const t = useTheme();
  return <Pressable role="option" aria-selected={!!on} onPress={onPress} {...link} style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingHorizontal: 12, backgroundColor: on ? t.picked : hovered || pressed ? t.card : 'transparent' })}>{icon && <Icon name={icon} color={t.ink} />}<T w={on ? 600 : 400} style={{ flex: 1 }}>{label}</T>{on && <Icon name="check" color={t.accent} />}</Pressable>;
}

// ---------- Artwork ----------
export function Art({ uri, size, alt = '' }: { uri: string; size: number; alt?: string }) {
  if (!uri) return <View style={{ width: size, height: size }} />;
  return <Image source={{ uri }} {...(alt ? { accessibilityLabel: alt, role: 'img' } : { 'aria-hidden': true })} resizeMode="contain" fadeDuration={0} style={[{ width: size, height: size }, web && ({ imageRendering: 'pixelated' } as object)]} />;
}
const Sprite = ({ k, make, size, alt }: { k: string; make: () => Bitmap | null; size: number; alt?: string }) => <Art uri={useDex().picture(k, make, web ? 1 : 4)} size={size} alt={alt} />;
export const MonIcon = ({ id, size = 40 }: { id: number; size?: number }) => { const d = useDex(); return <Sprite k={`i${id}`} size={size} make={() => d.art.icon(id)} />; };
export const MonPic = ({ id, shiny = false, size = 128 }: { id: number; shiny?: boolean; size?: number }) => { const d = useDex(); return <Sprite k={`p${id}${shiny}`} size={size} alt={monLabel(d.species[id])} make={() => d.art.pokemon(id, shiny)} />; };
export const TrainerPic = ({ pic, size = 96 }: { pic: number; size?: number }) => { const d = useDex(); return <Sprite k={`t${pic}`} size={size} make={() => d.art.trainer(pic)} />; };
export const ItemPic = ({ id, size = 32 }: { id: number; size?: number }) => { const d = useDex(); return <Sprite k={`x${id}`} size={size} make={() => d.art.item(id)} />; };
/** The badge as the trainer card draws it, or its number when this reader cannot find the picture. */
export function BadgePic({ n, size = 40 }: { n: number; size?: number }) {
  const d = useDex(), t = useTheme(), uri = n ? d.picture(`b${n}`, () => d.art.badge(n), web ? 1 : 4) : '', inner = Math.round((size * 0.8) / 16) * 16;
  return <View style={{ width: size, height: size, backgroundColor: uri ? 'transparent' : t.head, alignItems: 'center', justifyContent: 'center' }}>{uri ? <Art uri={uri} size={inner} /> : <T w={600} s={18} c="headInk">{n || '–'}</T>}</View>;
}
export const PartyIcons = ({ t, size = 32 }: { t: Trainer; size?: number }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{t.party.map((p, i) => <MonIcon key={i} id={p.species} size={size} />)}</View>;

/** Type colors and the badge itself follow Pokémon Database. */
const COLORS: Record<string, string> = {
  Normal: '#aaaa99', Fire: '#ff4422', Water: '#3399ff', Electric: '#ffcc33', Grass: '#77cc55', Ice: '#66ccff', Fighting: '#bb5544', Poison: '#aa5599', Ground: '#ddbb55', Flying: '#8899ff', Psychic: '#ff5599', Bug: '#aabb22', Rock: '#bbaa66',
  Ghost: '#6666bb', Dragon: '#7766ee', Dark: '#775544', Steel: '#aaaabb', Fairy: '#ee99ee', Stellar: '#40b5a5',
};
export const typeColor = (n: string) => COLORS[n] ?? '#888';
/** `bare` is the three-letter badge used in tight rows. */
export function TypeTag({ id, big, bare, name }: { id?: number; big?: boolean; bare?: boolean; name?: string }) {
  const types = useDex().types, n = name ?? types[id!] ?? '?';
  return <View {...(bare ? { role: 'img', 'aria-label': n } : {})} style={{ backgroundColor: typeColor(n), borderRadius: 4, width: bare ? 34 : big ? 82 : 64, height: big ? 28 : bare ? 20 : 22, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={[TYPE_FACE, { color: '#fff', fontSize: big ? 14 : 11, lineHeight: 15, textTransform: 'uppercase', textShadowColor: 'rgba(0,0,0,.7)', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2 }]}>{bare ? n.slice(0, 3) : n}</Text></View>;
}
export const Types = ({ ids, big, bare }: { ids: number[]; big?: boolean; bare?: boolean }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>{ids.map((t) => <TypeTag key={t} id={t} big={big} bare={bare} />)}</View>;
export const Chip = ({ children }: { children: ReactNode }) => { const t = useTheme(); return <View style={{ backgroundColor: t.picked, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 1, alignSelf: 'flex-start' }}><T s={14} w={600}>{children}</T></View>; };

/** Pokémon Database changes a bar's color every 30 points, from red to turquoise. */
const RANKS = ['#f34444', '#ff7f0f', '#ffdd57', '#a0e515', '#23cd5e', '#00c2b8'];
export const statColor = (n: number) => RANKS[Math.min(5, Math.floor(n / 30))];
const range = (b: number, i: number): [number, number] => (i ? [Math.floor((2 * b + 5) * 0.9), Math.floor((2 * b + 99) * 1.1)] : b === 1 ? [1, 1] : [2 * b + 110, 2 * b + 204]);
const Bar = ({ v, h }: { v: number; h: number }) => <View style={{ flex: 1, minWidth: 0 }}><View style={{ height: h, borderRadius: 3, backgroundColor: statColor(v), width: `${Math.min(100, (v / 180) * 100)}%` }} /></View>;
/** Base stats as Pokémon Database draws them. `ranges` adds the lowest and highest value at level 100. */
export function StatBars({ stats, bst, ranges }: { stats: Stats; bst: number; ranges?: boolean }) {
  const row = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 28 } as const, num = { width: 34, textAlign: 'right' } as const;
  return <View>{stats.map((v, i) => { const [lo, hi] = range(v, i); return <View key={i} style={row}><T s={14} c="soft" style={{ width: 58, textAlign: 'right' }}>{STAT_NAMES[i]}</T><T w={600} style={num}>{v}</T><Bar v={v} h={10} />{ranges && <><T s={15} c="soft" style={num}>{lo}</T><T s={15} c="soft" style={num}>{hi}</T></>}</View>; })}
    <View style={row}><T s={14} c="soft" style={{ width: 58, textAlign: 'right' }}>BST</T><T w={600} style={num}>{bst}</T><View style={{ flex: 1 }} />{ranges && <><T s={14} c="soft" style={num}>Min</T><T s={14} c="soft" style={num}>Max</T></>}</View></View>;
}
/** The same chart, small enough for a team card. `now` holds the stats this Pokémon has in the battle. */
export function MiniBars({ stats, bst, now, level }: { stats: Stats; bst: number; now?: Stats; level?: number }) {
  const t = useTheme(), row = { flexDirection: 'row', alignItems: 'center', gap: 6 } as const, num = { width: 27, textAlign: 'right', lineHeight: 19 } as const, end = { width: 36, textAlign: 'right', lineHeight: 19 } as const;
  return <View>{stats.map((v, i) => <View key={i} style={row}><T s={13} c="soft" style={{ width: 26, lineHeight: 19 }}>{SHORT[i]}</T><T s={14} w={600} style={num}>{v}</T><Bar v={v} h={9} />{now && <T s={14} style={end}>{now[i]}</T>}</View>)}
    <View style={[row, { borderTopWidth: 1, borderColor: t.line, marginTop: 2, paddingTop: 2 }]}><T s={13} c="soft" style={{ width: 26, lineHeight: 19 }}>BST</T><T s={14} w={600} style={num}>{bst}</T><View style={{ flex: 1 }} />{now && <T s={13} c="soft" style={{ lineHeight: 19 }}>Lv. {level}</T>}</View></View>;
}
/** What a nature does, such as +Atk −SpA. The two get the colors for good and bad. */
export function NatureMark({ n, s = 14 }: { n: number; s?: number }) {
  const e = natureEffect(n);
  return e ? <T s={s} w={600}><T s={s} w={600} c="up">+{SHORT[e.up]}</T> <T s={s} w={600} c="down">−{SHORT[e.down]}</T></T> : <T s={s} c="soft">No effect</T>;
}
export const natureOptions = NATURES.map((n, k): Option => { const e = natureEffect(k); return [String(k), n, e ? `+${SHORT[e.up]} -${SHORT[e.down]} −${SHORT[e.down]}` : 'neutral']; });
/** A stat's short name, in the color of what the nature does to it. */
export function StatName({ i, nature, name = SHORT[i], s = 15, style }: { i: number; nature: number; name?: string; s?: number; style?: StyleProp<TextStyle> }) {
  const e = natureEffect(nature), c = e?.up === i ? 'up' : e?.down === i ? 'down' : undefined;
  return <T s={s} w={c ? 600 : 400} c={c ?? 'ink'} style={style}>{name}{c === 'up' ? ' +' : c === 'down' ? ' −' : ''}</T>;
}
/** Physical, special and status marks. */
export function Kind({ of }: { of: string }) {
  const [bg, ink, d] = of === 'Physical' ? ['#c92112', '#ffd84a', 'M12 1l2.6 6.2L20.5 4l-2 6 5 2-5 2 2 6-5.9-3.2L12 23l-2.6-6.2L3.5 20l2-6-5-2 5-2-2-6 5.9 3.2z'] : of === 'Special' ? ['#4f5870', '#ffffff', 'M12 1a11 11 0 100 22 11 11 0 000-22zm0 3a8 8 0 110 16 8 8 0 010-16zm0 4a4 4 0 100 8 4 4 0 000-8z'] : ['#8c888c', '#ffffff', 'M12 1a11 11 0 100 22 11 11 0 000-22zm0 3v16a8 8 0 010-16z'];
  return <View role="img" aria-label={of} style={{ width: 30, height: 20, borderRadius: 4, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}><Svg width={16} height={16} viewBox="0 0 24 24"><Path fillRule="evenodd" d={d} fill={ink} /></Svg></View>;
}
/** A quiet one-line note. `big` is the one on a boss's own page. */
export const Cap = ({ level, big }: { level: number; big?: boolean }) => <T s={big ? 15 : 13} c="soft" lines={1} style={{ lineHeight: 20 }}>Level cap <T s={big ? 15 : 13} w={600}>{level}</T></T>;

// ---------- Pop-up notes ----------
interface Note { title: string; text: string; x: number; y: number; w: number; h: number; touch: boolean }
/** When a finger last left a hint. Browsers send one more click at that moment, which must not close the note. */
let lifted = 0;
const HintContext = createContext<(n: Note | null) => void>(() => {});
/** Holds the one note that can be open. It is drawn over the page, beside the word it explains. */
export function HintHost({ children, reset }: { children: ReactNode; reset: unknown }) {
  const t = useTheme(), [note, setNote] = useState<Note | null>(null), [box, setBox] = useState({ x: 0, y: 0, w: 0, h: 0 }), [tall, setTall] = useState(0), root = useRef<View>(null);
  useEffect(() => setNote(null), [reset]);
  const open = (n: Note | null) => { setTall(0); setNote(n); if (n) root.current?.measureInWindow((x, y, w, h) => setBox({ x, y, w, h })); };
  const width = Math.min(300, box.w - 24), left = note ? Math.max(12, Math.min(box.w - width - 12, note.x - box.x + note.w / 2 - width / 2)) : 0, above = note ? note.y - box.y - tall - 8 : 0, top = note ? (above > 8 ? above : note.y - box.y + note.h + 8) : 0;
  return <HintContext.Provider value={open}><View ref={root} collapsable={false} style={{ flex: 1 }}>{children}
    {note && note.touch && <Pressable aria-label="Close" onPress={() => { if (Date.now() - lifted > 350) setNote(null); }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 40 }} />}
    {note && box.w > 0 && <View role="tooltip" pointerEvents="none" aria-live="polite" onLayout={(e) => setTall(e.nativeEvent.layout.height)} style={{ position: 'absolute', zIndex: 41, left, top, width, opacity: tall ? 1 : 0, backgroundColor: t.head, borderRadius: R, borderWidth: 1, borderColor: t.accent, padding: 12, gap: 2 }}><T w={600} c="headInk">{note.title}</T><T s={15} c="headInk">{note.text}</T></View>}
  </View></HintContext.Provider>;
}
/** A word with a note: point at it with a mouse, or press or hold it on a touch screen. */
export function Hint({ title, text, s = 15 }: { title: string; text: string; s?: number }) {
  const t = useTheme(), open = useContext(HintContext), ref = useRef<View>(null), mouse = useRef(false);
  const show = (touch: boolean) => ref.current?.measureInWindow((x, y, w, h) => open({ title, text, x, y, w, h, touch }));
  if (!text) return <T s={s}>{title}</T>;
  return <Pressable ref={ref} role="button" aria-label={`${title}: ${text}`} delayLongPress={300} onPress={() => show(!mouse.current)} onLongPress={() => show(!mouse.current)} onPressOut={() => { lifted = Date.now(); }} onHoverIn={() => { mouse.current = true; show(false); }} onHoverOut={() => { mouse.current = false; open(null); }} hitSlop={8}
    style={[{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }, web && ({ cursor: 'help', userSelect: 'none', WebkitTouchCallout: 'none' } as object)]}><T s={s} w={600}>{title}</T><Icon name="info" size={s} color={t.accent} /></Pressable>;
}

// ---------- Links to things in the ROM ----------
export function MonLink({ id, icon = true }: { id: number; icon?: boolean }) {
  const s = useDex().species[id];
  return <Pressable {...linkProps('dex', id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>{icon && <MonIcon id={id} size={34} />}<T w={600} c="accent" style={{ flexShrink: 1 }}>{monLabel(s)}</T></Pressable>;
}
/** An item's name with its picture at the same height as the words. */
export function ItemLink({ id, s = 16 }: { id: number; s?: number }) {
  const i = useDex().items[id];
  return i ? <Pressable {...linkProps('items', id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}><ItemPic id={id} size={Math.round(s * 1.4)} /><T s={s} w={600} c="accent" style={{ flexShrink: 1 }}>{i.name}</T></Pressable> : null;
}
export const MapLink = ({ id }: { id: number }) => { const m = useDex().maps[id]; return m ? <A to="places" id={id}>{m.name}</A> : null; };
export const MoveLink = ({ id, s }: { id: number; s?: number }) => <A to="moves" id={id} s={s}>{useDex().moves[id].name}</A>;

/** A heading that opens the controls under it. `note` says what they are set to while closed. */
export function Fold({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const t = useTheme(), [open, setOpen] = useState(false);
  return <View><Pressable role="button" aria-expanded={open} aria-label={title} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderTopWidth: 1, borderColor: t.line }}>
    <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, alignItems: 'baseline' }}><T s={15} w={600}>{title}</T>{!open && !!note && <T s={14} c="soft">{note}</T>}</View><View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="chevronDown" size={24} color={t.soft} /></View></Pressable>
    {open && <View style={{ paddingBottom: 12 }}>{children}</View>}</View>;
}

// ---------- Forms ----------
const field = (t: Theme): TextStyle => ({ minHeight: 42, borderWidth: 1, borderColor: t.rim, borderRadius: R, paddingHorizontal: 12, backgroundColor: t.bg, color: t.ink, fontSize: 16, ...face(400) });
export function Search({ id, value, set, hint }: { id: string; value: string; set: (s: string) => void; hint: string }) {
  const t = useTheme();
  return <TextInput nativeID={id} value={value} onChangeText={set} placeholder={hint} placeholderTextColor={t.soft} accessibilityLabel={hint} autoCorrect={false} autoCapitalize="none" autoComplete="off" clearButtonMode="while-editing" style={field(t)} />;
}
export function Num({ id, label, value, set, max, min = 0, width = 46 }: { id: string; label: string; value: number; set: (n: number) => void; max: number; min?: number; width?: number }) {
  const t = useTheme(), wide = useWide(), [text, setText] = useState<string | null>(null);
  return <TextInput nativeID={id} accessibilityLabel={label} inputMode="numeric" selectTextOnFocus value={text ?? String(value)} onBlur={() => setText(null)} onChangeText={(v) => { const clean = v.replace(/\D/g, '').slice(0, 3); setText(clean); set(Math.max(min, Math.min(max, +clean || 0))); }} style={[field(t), { width, minHeight: 32, height: 32, paddingVertical: 0, paddingHorizontal: 2, textAlign: 'center' }, wide && { fontSize: 14 }]} /* iPhones zoom into smaller text */ />;
}
export function Check({ label, value, set }: { label: string; value: boolean; set: (v: boolean) => void }) {
  const t = useTheme();
  return <Pressable role="checkbox" aria-checked={value} aria-label={label} onPress={() => set(!value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
    <View style={{ width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: value ? t.pop : t.rim, backgroundColor: value ? t.pop : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{value && <Icon name="check" size={16} color={t.popInk} />}</View><T style={{ flexShrink: 1 }}>{label}</T></Pressable>;
}
/** Value, name, and more words the search box should find it by. */
export type Option = [string, string, string?];
/** A drop-down that works the same everywhere. Long lists get a search box. */
export function Pick({ id, label, value, set, options, art, after, hideLabel }: { id: string; label: string; value: string; set: (v: string) => void; options: Option[]; art?: (v: string) => ReactNode; /** Drawn after the name. */ after?: (v: string) => ReactNode; hideLabel?: boolean }) {
  const t = useTheme(), [open, setOpen] = useState(false), [q, setQ] = useState(''), now = options.find(([v]) => v === value)?.[1] ?? '';
  const list = useMemo(() => { if (!open) return []; const hit = matcher(q); return options.filter(([, n, more]) => hit(more ? `${n} ${more}` : n)); }, [open, q, options]);
  const close = () => { setOpen(false); setQ(''); };
  return <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130, minWidth: 0, gap: 3 }}>
    {!hideLabel && <T s={14} c="soft">{label}</T>}
    <Pressable nativeID={id} role="button" aria-label={`${label}: ${now}`} aria-expanded={open} onPress={() => setOpen(true)} style={{ minHeight: 38, borderWidth: 1, borderColor: t.rim, borderRadius: R, paddingLeft: 10, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.bg }}>
      {art?.(value)}<View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}><T s={15} lines={1}>{now}</T>{after?.(value)}</View><Icon name="chevronDown" color={t.soft} /></Pressable>
    {open && <Modal visible transparent animationType="fade" onRequestClose={close}><Pressable aria-label="Close" onPress={close} style={{ flex: 1, backgroundColor: t.veil, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
      <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 420, maxHeight: '86%', backgroundColor: t.bg, borderRadius: R * 2, padding: 14, gap: 10, cursor: 'auto' } as ViewStyle}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><T s={20} w={600}>{label}</T><Pressable role="button" aria-label="Close" onPress={close} style={{ padding: 10 }}><Icon name="close" color={t.ink} size={24} /></Pressable></View>
        {options.length > 14 && <Search id={`${id}-find`} value={q} set={setQ} hint={`Search ${label.toLowerCase()}`} />}
        <FlatList data={list} keyExtractor={([v]) => v} style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" initialNumToRender={20} ListEmptyComponent={<T c="soft" style={{ padding: 12 }}>Nothing matches.</T>}
          renderItem={({ item: [v, n] }) => <Pressable role="option" aria-selected={v === value} onPress={() => { set(v); close(); }} style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({ minHeight: 42, borderRadius: R, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: v === value ? t.picked : hovered ? t.card : 'transparent' })}>{art?.(v)}<T w={v === value ? 600 : 400} style={{ flex: 1 }}>{n}</T>{after?.(v)}</Pressable>} />
      </Pressable></Pressable></Modal>}
  </View>;
}
/** A row of choices where one is on. */
export function Swap({ label, options, value, set, fill }: { label: string; /** Share the full width. */ fill?: boolean; options: { key: string; title: string; note?: string }[]; value: string; set: (k: string) => void }) {
  const t = useTheme();
  return <View role="tablist" aria-label={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{options.map((o) => { const on = o.key === value; return <Pressable key={o.key} role="tab" aria-selected={on} onPress={() => set(o.key)} style={({ hovered }: { hovered?: boolean; pressed: boolean }) => ({ minHeight: 40, ...(fill ? { flex: 1 } : {}), justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: R, borderWidth: 1, borderColor: on ? t.accent : t.line, backgroundColor: on ? t.picked : hovered ? t.card : t.bg })}><T s={15} w={600}>{o.title}</T>{o.note && <T s={13} c="soft" style={{ lineHeight: 16 }}>{o.note}</T>}</Pressable>; })}</View>;
}

// ---------- Layout ----------
export const PaneContext = createContext(0);
/** Width of the pane a component sits in, so tables fit a phone and a half-screen alike. */
export const usePane = () => { const p = useContext(PaneContext), w = useWindowDimensions().width; return p || w; };
export function Pane({ children, label }: { children: ReactNode; label?: string }) {
  const [w, setW] = useState(0);
  return <ScrollView role={label ? 'region' : undefined} aria-label={label} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 56 }} style={{ flex: 1 }}><View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))}><PaneContext.Provider value={w}>{children}</PaneContext.Provider></View></ScrollView>;
}
/** List on the left and one entry on the right. Narrow screens show one at a time. */
export function Split({ open, tab, list, children, k }: { open: boolean; tab: Tab; list: ReactNode; children: ReactNode; k?: string | number }) {
  const wide = useWide(), t = useTheme();
  return <View style={{ flex: 1, flexDirection: 'row', minHeight: 0 }}>
    <View style={[{ minHeight: 0 }, wide ? { width: 372, borderRightWidth: 1, borderColor: t.line } : { flex: 1 }, !wide && open && { display: 'none' }]}>{list}</View>
    {(wide || open) && <View style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
      {!wide && <Back tab={tab} />}
      <Pane key={k} label="Details">{children}</Pane></View>}
  </View>;
}
export function Back({ tab }: { tab: Tab }) {
  const t = useTheme();
  return <Pressable {...(web ? linkProps(tab) : { onPress: () => { if (!back()) go(tab); }, role: 'button' })} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: t.line }}><Icon name="back" color={t.accent} /><T w={600} c="accent">{web ? 'Back to list' : 'Back'}</T></Pressable>;
}
/** The search box, a list, and what to say when it is empty. `filters` stay folded, and `on` names the ones in use. */
export function ListPane<X>({ head, filters, on, count, data, row, id, empty }: { head: ReactNode; filters?: ReactNode; on?: (string | false | undefined)[]; count?: string; data: X[]; row: (x: X) => ReactNode; id: (x: X) => string | number; empty: string }) {
  const t = useTheme(), [open, setOpen] = useState(false), used = (on ?? []).filter(Boolean).join(', ');
  return <FlatList data={data} keyExtractor={(x) => String(id(x))} renderItem={({ item }) => <>{row(item)}</>} initialNumToRender={16} windowSize={9} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 48 }}
    ListHeaderComponent={<View style={{ gap: 4, padding: 16, paddingBottom: 4, borderBottomWidth: 1, borderColor: t.line }}>{head}
      {(!!count || !!filters) && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 }}><T s={14} c="soft" lines={1} style={{ flex: 1 }}>{count}{!!used && <T s={14} c="soft">, {used}</T>}</T>
        {!!filters && <Pressable role="button" aria-expanded={open} aria-label="Filters" onPress={() => setOpen(!open)} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}><T s={14} w={600} c="accent">Filters</T><View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><Icon name="chevronDown" size={20} color={t.accent} /></View></Pressable>}</View>}
      {open && <View style={{ gap: 8, paddingBottom: 10 }}>{filters}</View>}</View>} ListEmptyComponent={<T c="soft" style={{ padding: 16 }}>{empty}</T>} />;
}
export function Row({ to, id, on, children }: { to: Tab; id: number; on?: boolean; children: ReactNode }) {
  const t = useTheme();
  return <Pressable {...linkProps(to, id)} style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 6, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: t.line, backgroundColor: on ? t.picked : hovered || pressed ? t.card : 'transparent' })}>{children}</Pressable>;
}
export const Mid = ({ children }: { children: ReactNode }) => <View style={{ flex: 1, minWidth: 0, gap: 2 }}>{children}</View>;
export const Val = ({ n, label }: { n: ReactNode; label: string }) => <View style={{ alignItems: 'flex-end' }}><T w={600}>{n}</T><T s={13} c="soft" style={{ lineHeight: 15 }}>{label}</T></View>;
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  const t = useTheme();
  return <View>{rows.map(([k, v]) => <View key={k} style={{ flexDirection: 'row', gap: 16, paddingVertical: 7, borderBottomWidth: 1, borderColor: t.line }}><T c="soft" style={{ width: 128 }}>{k}</T><View style={{ flex: 1, minWidth: 0 }}>{typeof v === 'string' || typeof v === 'number' ? <T>{v}</T> : v}</View></View>)}</View>;
}
export const Line = ({ children }: { children: ReactNode }) => { const t = useTheme(); return <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, paddingVertical: 5, borderBottomWidth: 1, borderColor: t.line }}>{children}</View>; };

const dash = (n: number) => (n > 1 ? n : '–');
export function MoveTable({ rows, lead }: { rows: { move: number; lead?: ReactNode }[]; lead?: string }) {
  const { moves } = useDex(), t = useTheme(), roomy = usePane() >= 410, first = lead === 'Lv.' ? 34 : 50;
  const cell = (w: number, x: ReactNode) => <T s={15} style={{ width: w, textAlign: 'right' }}>{x}</T>, th = (w: number, x: string, right = true) => <T s={14} c="soft" style={{ width: w, textAlign: right ? 'right' : 'left' }}>{x}</T>;
  return <View>
    <View style={{ flexDirection: 'row', gap: 8, borderBottomWidth: 1, borderColor: t.line, paddingBottom: 5 }}>{lead && th(first, lead, false)}<T s={14} c="soft" style={{ flex: 1 }}>Move</T>{roomy && th(68, 'Type', false)}{th(32, 'Cat.', false)}{th(44, 'Power')}{th(36, 'Acc.')}{th(24, 'PP')}</View>
    {rows.map(({ move, lead: l }, i) => { const m = moves[move]; return <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 36, paddingVertical: 4, borderBottomWidth: 1, borderColor: t.line }}>
      {lead && <View style={{ width: first }}>{typeof l === 'object' ? l : <T s={15}>{l as string}</T>}</View>}
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}><MoveLink id={move} />{!roomy && <TypeTag id={m.type} />}</View>
      {roomy && <TypeTag id={m.type} />}<Kind of={m.category} />{cell(44, dash(m.power))}{cell(36, m.accuracy && m.accuracy <= 100 ? m.accuracy : '–')}{cell(24, m.pp)}</View>; })}
  </View>;
}

/** The chosen difficulty, shared by every page of a hack that has one. */
export const LevelContext = createContext<{ level: string; set: (s: string) => void }>({ level: '', set: () => {} });
export function useDifficulty() {
  const d = useDex(), { level, set } = useContext(LevelContext);
  return { level, ok: (t: Trainer) => fits(t, level), pick: d.difficulties.length > 0 ? <View style={{ flexDirection: 'row', flexGrow: 1, flexShrink: 1 }}><Pick id="difficulty" label="Game difficulty" value={level} set={set} options={[...d.difficulties.map((x): Option => [x, x]), ['', 'All']]} /></View> : null };
}
export function TrainerRow({ t, on }: { t: Trainer; on?: boolean }) {
  return <Row to="trainers" id={t.id} on={on}><Mid><T w={600}>{t.className} {t.name}</T><PartyIcons t={t} />{!!(t.difficulty || t.rematch) && <T s={14} c="soft">{t.difficulty || 'Rematch or alternate team'}</T>}</Mid><Val n={topLevel(t)} label="Highest" /></Row>;
}
