/** The Moxie mark: a pixel M with a red crest that evolves while you point at it, or when you tap it on a phone. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, type View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { EVOLVED, INK, MARK } from './mark';
import { useTheme } from './theme';

const web = Platform.OS === 'web';
/** One path for each color, so the pixels meet without seams. */
const paths = (rows: string[]) => {
  const out: Record<string, string> = {};
  rows.forEach((row, y) => { for (const m of row.matchAll(/([a-z])\1*/g)) out[m[1]] = `${out[m[1]] ?? ''}M${m.index} ${y}h${m[0].length}v1h-${m[0].length}Z`; });
  return Object.entries(out);
};
const BASE = paths(MARK), POWERED = paths(EVOLVED);

/** `glow` paints the whole outline in one color, for the moment of change. */
const Pixels = ({ size, of, glow }: { size: number; of: [string, string][]; glow?: string }) => <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...(web ? { shapeRendering: 'crispEdges' } : {})}>{of.map(([k, d]) => <Path key={k} d={d} fill={glow || INK[k]} />)}</Svg>;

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
    <Animated.View pointerEvents="none" style={{ width: size, height: size, transform: [{ scale: at([0, 0.25, 0.4, 0.5, 0.6, 0.78, 1], [1, 0.92, 1.02, 0.9, 1.04, 1.14, 1]) }] }}>
      {layer(at([0, 0.4, 0.41, 1], [1, 1, 0, 0]), <Pixels of={BASE} size={size} />)}
      {layer(at([0, 0.6, 0.61, 1], [0, 0, 1, 1]), <Pixels of={POWERED} size={size} />)}
      {layer(at(flick, [0, 1, 1, 0, 0, 1, 1, 0, 0, 0]), <Pixels of={BASE} size={size} glow={light} />)}
      {layer(at(flick, [0, 0, 0, 1, 1, 0, 0, 1, 1, 0]), <Pixels of={POWERED} size={size} glow={light} />)}
    </Animated.View>
  </Pressable>;
}
