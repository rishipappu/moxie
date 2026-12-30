/** The Moxie mark: an original M that powers up while you point at it, or when you tap it on a phone. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, type View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

const web = Platform.OS === 'web';
const BURST = Array.from({ length: 24 }, (_, i) => { const r = i % 2 ? 392 : 508, a = (i * Math.PI) / 12 - Math.PI / 2; return `${i ? 'L' : 'M'}${(512 + r * Math.cos(a)).toFixed(1)} ${(512 + r * Math.sin(a)).toFixed(1)}`; }).join('') + 'Z';

/** `glow` paints the whole outline in one color, for the moment of change. */
function Base({ size, glow }: { size: number; glow?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden><Rect width={1024} height={1024} rx={240} fill={glow || '#c62a31'} />
    {!glow && <><Path d="M272 716V330L512 574L752 330V716" fill="none" stroke="#ffd43a" strokeWidth={116} strokeLinecap="round" strokeLinejoin="round" /><Path d="M454 716a58 58 0 1 0 116 0a58 58 0 1 0 -116 0Z" fill="#fff6df" /></>}</Svg>;
}
function Powered({ size, glow }: { size: number; glow?: string }) {
  return <Svg width={size} height={size} viewBox="0 0 1024 1024" aria-hidden><Path d={BURST} fill={glow || '#ff7a1a'} />
    {!glow && <><Path d="M512 152a360 360 0 1 0 0 720a360 360 0 1 0 0 -720Z" fill="#2a1d08" /><Path d="M264 716L318 250L512 500L706 250L760 716L644 716L618 508L512 646L406 508L380 716Z" fill="#ffd43a" /><Path d="M512 668L566 734L512 800L458 734Z" fill="#ff4a45" /></>}</Svg>;
}

export function Logo({ size }: { size: number }) {
  const light = useTheme().dark ? '#fff' : '#ff9d2e';
  const [on, setOn] = useState(false), p = useRef(new Animated.Value(0)).current, calm = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm.current = v; }, () => {}); }, []);
  useEffect(() => {
    const run = Animated.timing(p, { toValue: on ? 1 : 0, duration: calm.current ? 0 : on ? 1100 : 450, easing: Easing.linear, useNativeDriver: !web });
    run.start();
    return () => run.stop();
  }, [on, p]);
  const at = (inputRange: number[], outputRange: number[]) => p.interpolate({ inputRange, outputRange });
  // Fade to light, flicker between the two outlines, then let the new form out of the light.
  const flick = [0, 0.25, 0.4, 0.41, 0.5, 0.51, 0.6, 0.61, 0.75, 1];
  const layer = (opacity: Animated.AnimatedInterpolation<number>, child: ReactNode) => <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>{child}</Animated.View>;
  // A mouse powers it up while it is over the mark. A finger, a pen or the keyboard switches it.
  const box = useRef<View>(null), mouse = useRef(false);
  useEffect(() => {
    if (!web) return;
    const el = box.current as unknown as HTMLElement | null, over = (e: PointerEvent) => { mouse.current = e.pointerType === 'mouse'; if (mouse.current) setOn(true); }, out = () => { if (mouse.current) setOn(false); mouse.current = false; };
    el?.addEventListener('pointerenter', over); el?.addEventListener('pointerleave', out);
    return () => { el?.removeEventListener('pointerenter', over); el?.removeEventListener('pointerleave', out); };
  }, []);
  return <Pressable ref={box} role="button" aria-label="Moxie logo" aria-pressed={on} onPress={() => { if (!mouse.current) setOn((v) => !v); }} style={{ width: size, height: size }}>
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: Math.max(2, size / 22), borderColor: '#ffb03b', opacity: at([0, 0.6, 0.65, 1], [0, 0, 0.9, 0]), transform: [{ scale: at([0, 0.6, 1], [0.6, 0.6, 1.6]) }] }]} />
    <Animated.View pointerEvents="none" style={{ width: size, height: size, transform: [{ scale: at([0, 0.25, 0.4, 0.5, 0.6, 0.78, 1], [1, 0.92, 1.02, 0.9, 1.04, 1.16, 1.06]) }] }}>
      {layer(at([0, 0.4, 0.41, 1], [1, 1, 0, 0]), <Base size={size} />)}
      {layer(at([0, 0.6, 0.61, 1], [0, 0, 1, 1]), <Powered size={size} />)}
      {layer(at(flick, [0, 1, 1, 0, 0, 1, 1, 0, 0, 0]), <Base size={size} glow={light} />)}
      {layer(at(flick, [0, 0, 0, 1, 1, 0, 0, 1, 1, 0]), <Powered size={size} glow={light} />)}
    </Animated.View>
  </Pressable>;
}
