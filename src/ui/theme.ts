/** One look in a light and a dark version, taken from Scrafty: orange scales, yellow baggy skin, red crest and gray belly. */
import { createContext, useContext, useEffect, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

const DARK = {
  dark: true, bg: '#161718', card: '#222425', line: '#303335', /** Edge of anything you can type in or press. */ rim: '#6b7072', ink: '#f6f3ee', soft: '#b9bbba',
  /** Links and small accents: its scales. */ accent: '#ffb03b',
  /** Header: the gray of its belly, warmed up. `headDeep` is a button on it. */ head: '#2d2a25', headInk: '#ffffff', headSoft: '#d6cfc2', headDeep: '#51400f',
  /** Main buttons and ticks. */ pop: '#f8b51c', popInk: '#201400', picked: '#4a3511', sea: '#1f2526',
  /** Good and bad effects: a raised or lowered stat. */ up: '#6fd58f', down: '#ff8f87', veil: 'rgba(8,7,5,.64)',
};
export type Theme = typeof DARK;
const LIGHT: Theme = {
  dark: false, bg: '#ffffff', card: '#faf6ec', line: '#ece7db', rim: '#938c7e', ink: '#1f1c17', soft: '#5f5c55',
  accent: '#b8242b', head: '#fbd12b', headInk: '#241a05', headSoft: '#54410c', headDeep: '#f2b30e',
  pop: '#c62a31', popInk: '#ffffff', picked: '#ffeeb8', sea: '#dfe6e6', up: '#1b7a3d', down: '#c02a4e', veil: 'rgba(31,24,10,.5)',
};

/** Corners: just enough to take the edge off. */
export const R = 6;
export type Mode = 'auto' | 'light' | 'dark';
export const ModeContext = createContext<{ mode: Mode; set: (m: Mode) => void }>({ mode: 'auto', set: () => {} });
const web = Platform.OS === 'web', stamp = () => (web ? document.documentElement.dataset.theme : undefined);
/** A page this is shown in can set its own light or dark. Without one, the device decides. */
function useAuto() {
  const device = useColorScheme(), [host, setHost] = useState(stamp);
  useEffect(() => {
    if (!web) return;
    const o = new MutationObserver(() => setHost(stamp())); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => o.disconnect();
  }, []);
  return host === 'dark' || host === 'light' ? host : device;
}
const ThemeContext = createContext<Theme>(DARK);
export const ThemeProvider = ThemeContext.Provider;
export const useTheme = () => useContext(ThemeContext);
/** Called once at the top of the app. */
export function useMode(mode: Mode): Theme {
  const auto = useAuto(), t = (mode === 'auto' ? auto : mode) === 'dark' ? DARK : LIGHT;
  useEffect(() => { if (web) { document.body.style.backgroundColor = t.bg; document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light'; } }, [t]);
  return t;
}
