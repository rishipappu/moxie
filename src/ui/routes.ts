/** A small router: the address hash in browsers, a back stack on phones. */
import { useSyncExternalStore } from 'react';
import { BackHandler, Platform } from 'react-native';

export const TABS = [['dex', 'Pokédex'], ['guide', 'Walkthrough'], ['map', 'Map'], ['places', 'Encounters'], ['items', 'Items'], ['moves', 'Moves'], ['gyms', 'Gyms'], ['bosses', 'Bosses'], ['trainers', 'Trainers'], ['damage', 'Damage calculator']] as const;
export type Tab = (typeof TABS)[number][0];
export interface Route { tab: Tab; id: number | null }
const HOME: Route = { tab: 'dex', id: null }, web = Platform.OS === 'web';
const read = (): Route => {
  const m = /^#([a-z]+)(?:-(\d+))?$/.exec(web ? location.hash : ''), tab = TABS.find(([t]) => t === m?.[1])?.[0];
  return tab ? { tab, id: m![2] ? +m![2] : null } : HOME;
};
let now = read(), stack: Route[] = [];
const watchers = new Set<() => void>(), tell = () => watchers.forEach((f) => f());
if (web) addEventListener('hashchange', () => { now = read(); tell(); });
else BackHandler.addEventListener('hardwareBackPress', () => back());

export const hash = (tab: Tab, id?: number | null) => `#${tab}${id == null ? '' : `-${id}`}`;
export function go(tab: Tab, id: number | null = null) {
  if (web) { location.hash = hash(tab, id); return; }
  stack.push(now); if (stack.length > 60) stack.shift();
  now = { tab, id }; tell();
}
export function back(): boolean { const p = stack.pop(); if (!p) return false; now = p; tell(); return true; }
export function reset() { stack = []; if (web) { if (location.hash) location.hash = ''; } now = HOME; tell(); }
export const useRoute = () => useSyncExternalStore((f) => { watchers.add(f); return () => watchers.delete(f); }, () => now, () => HOME);
/** Real links in browsers, so they can be copied or opened in a new tab. */
export const linkProps = (tab: Tab, id?: number | null): object => (web ? { href: hash(tab, id), role: 'link' } : { onPress: () => go(tab, id ?? null), accessibilityRole: 'link' });
