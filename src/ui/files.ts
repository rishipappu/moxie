/** ROM library and notes on phones: files in the app's own documents folder. The web version is files.web.ts. */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import type { Entry, Picked } from './library';

const root = () => { const d = new Directory(Paths.document, 'roms'); if (!d.exists) d.create({ intermediates: true }); return d; };
const at = (name: string) => new File(root(), name);
async function readJson<T>(name: string, empty: T): Promise<T> { try { const f = at(name); return f.exists ? JSON.parse(await f.text()) : empty; } catch { return empty; } }
function writeJson(name: string, v: unknown) { const f = at(name); if (!f.exists) f.create(); f.write(JSON.stringify(v)); }

export const listEntries = () => readJson<Entry[]>('library.json', []);
export async function putEntry(e: Entry, bytes?: Uint8Array) {
  if (bytes) { const f = at(`${e.id}.gba`); if (!f.exists) f.create(); f.write(bytes); }
  const all = (await listEntries()).filter((x) => x.id !== e.id);
  writeJson('library.json', [...all, e]);
}
export async function readRom(id: string): Promise<Uint8Array | null> { const f = at(`${id}.gba`); return f.exists ? f.bytes() : null; }
export async function removeEntry(id: string) {
  const f = at(`${id}.gba`); if (f.exists) f.delete();
  writeJson('library.json', (await listEntries()).filter((x) => x.id !== id));
}
export const readNote = <T>(key: string, empty: T) => readJson<T>(`${key}.json`, empty);
export async function writeNote(key: string, v: unknown) { try { writeJson(`${key}.json`, v); } catch { /* a full disk only loses the note */ } }
export async function pickFile(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  return { name: a.name, bytes: await new File(a.uri).bytes() };
}
/** The version of this module for browsers takes over an older library here. */
export async function readOldRom(): Promise<Picked | null> { return null; }
export async function dropOldRom() {}
