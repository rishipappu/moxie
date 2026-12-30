/** ROM library and notes in the browser, kept in IndexedDB. Nothing leaves the device. */
import type { Entry, Picked } from './library';

let opening: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  return (opening ??= new Promise((ok, no) => {
    const r = indexedDB.open('romdex', 2);
    r.onupgradeneeded = () => { for (const s of ['rom', 'files', 'meta', 'notes']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { opening = null; no(r.error); }; r.onblocked = () => { opening = null; no(new Error('blocked')); };
  }));
}
async function run<T>(store: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  const d = await db();
  return new Promise<T>((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}
export const listEntries = async (): Promise<Entry[]> => { try { return (await run<Entry[]>('meta', 'readonly', (s) => s.getAll())) ?? []; } catch { return []; } };
export async function putEntry(e: Entry, bytes?: Uint8Array) {
  if (bytes) await run('files', 'readwrite', (s) => s.put(bytes, e.id));
  await run('meta', 'readwrite', (s) => s.put(e, e.id));
}
export const readRom = async (id: string): Promise<Uint8Array | null> => { try { return (await run<Uint8Array>('files', 'readonly', (s) => s.get(id))) ?? null; } catch { return null; } };
export async function removeEntry(id: string) { for (const s of ['files', 'meta']) await run(s, 'readwrite', (o) => o.delete(id)); }
export async function readNote<T>(key: string, empty: T): Promise<T> { try { return (await run<T>('notes', 'readonly', (s) => s.get(key))) ?? empty; } catch { return empty; } }
export async function writeNote(key: string, v: unknown) { try { await run('notes', 'readwrite', (s) => s.put(v, key)); } catch { /* private windows may refuse storage */ } }
export function pickFile(): Promise<Picked | null> {
  return new Promise((ok, no) => {
    const i = document.createElement('input');
    i.type = 'file'; i.id = 'rom-file'; i.style.display = 'none';
    const done = () => i.remove();
    i.onchange = () => { const f = i.files?.[0]; done(); if (!f) return ok(null); readBlob(f).then(ok, no); };
    i.oncancel = () => { done(); ok(null); };
    document.body.append(i); i.click();
  });
}
export const readBlob = async (f: File): Promise<Picked> => ({ name: f.name, bytes: f.size > 70 * 1024 * 1024 ? new Uint8Array(0) : new Uint8Array(await f.arrayBuffer()) });
/** The first version of this page remembered a single ROM. */
export async function readOldRom(): Promise<Picked | null> { try { return (await run<Picked>('rom', 'readonly', (s) => s.get('last'))) ?? null; } catch { return null; } }
export async function dropOldRom() { try { await run('rom', 'readwrite', (s) => s.delete('last')); } catch { /* nothing to drop */ } }
