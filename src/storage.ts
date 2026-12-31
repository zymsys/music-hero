import type { Focus } from './focus.ts';
export interface SavedSong { id: string; name: string; title: string; artist: string; bytes: ArrayBuffer; added: number }
export interface Preferences { speed: number; lookAhead: number; metronome: boolean; countIn: boolean; reference: boolean; focus: Focus; repeatFocus: boolean }
export const defaults: Preferences = {speed: 100, lookAhead: 3, metronome: true, countIn: true, reference: false, focus:{in:null,out:null}, repeatFocus:false};
const key = (id: string, track: number) => 'music-hero:v1:track:' + id + ':' + track;
export function preferences(id: string, track: number): Preferences {
  try { return {...defaults, ...JSON.parse(localStorage.getItem(key(id,track)) || '{}')}; } catch { return {...defaults}; }
}
export function savePreferences(id: string, track: number, prefs: Preferences) {
  localStorage.setItem(key(id,track), JSON.stringify(prefs));
}
let dbPromise: Promise<IDBDatabase> | undefined;
function db() {
  return dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('music-hero', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('songs', {keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore)=>IDBRequest<T>): Promise<T> {
  const database = await db();
  return new Promise((resolve,reject) => {
    const tx = database.transaction('songs',mode);
    const request = run(tx.objectStore('songs'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error || request.error);
    tx.onabort = () => reject(tx.error || new Error('Storage operation aborted'));
  });
}
export const library = {
  list: () => transact<SavedSong[]>('readonly',s=>s.getAll()),
  save: (song: SavedSong) => transact('readwrite',s=>s.put(song)),
  remove: (id: string) => transact('readwrite',s=>s.delete(id))
};
export async function fileId(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
}
