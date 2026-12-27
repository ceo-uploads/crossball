import { initializeApp } from 'firebase/app';
import { getDatabase, ref, get, set, update, push, onValue, runTransaction } from 'firebase/database';

const e = import.meta.env;
const mk = (p) => getDatabase(initializeApp({
  apiKey: e[`VITE_${p}_API_KEY`], authDomain: e[`VITE_${p}_AUTH_DOMAIN`],
  databaseURL: e[`VITE_${p}_DB_URL`], projectId: e[`VITE_${p}_PROJECT_ID`], appId: e[`VITE_${p}_APP_ID`],
}, p));
export const dbA = mk('A'), dbB = mk('B'), dbC = mk('C');
export { ref, get, set, update, push, onValue, runTransaction };

export const KEYS = ['goals','shots','shotsOn','fouls','offsides','corners','passes','passesOk','crosses','interceptions','tackles','saves'];
export const blankRank = () => ({ played:0, won:0, lost:0, draw:0, conceded:0, tournaments:0, points:0, ...Object.fromEntries(KEYS.map(k => [k, 0])) });

export const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const val = async (db, p) => (await get(ref(db, p))).val();

export async function signup({ name, mobile, password }) {
  const uid = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const r = await runTransaction(ref(dbA, 'mobile_index/' + mobile), c => (c === null ? uid : undefined));
  if (!r.committed) throw new Error('This mobile number is already registered.');
  const salt = crypto.randomUUID();
  const profile = { name, gender: '', country: '', bio: '', avatar: '', cover: '', createdAt: Date.now() };
  await Promise.all([
    set(ref(dbA, 'credentials/' + uid), { mobile, salt, hash: await sha(salt + password) }),
    set(ref(dbA, 'profiles/' + uid), profile),
    set(ref(dbA, 'wallets/' + uid), { balance: 0 }),
    set(ref(dbC, 'ranking/' + uid), { ...blankRank(), name, avatar: '', cover: '', country: '' }),
  ]);
  return uid;
}
export async function login({ mobile, password }) {
  const uid = await val(dbA, 'mobile_index/' + mobile);
  const c = uid && await val(dbA, 'credentials/' + uid);
  if (!c || c.hash !== await sha(c.salt + password)) throw new Error('Wrong mobile number or password.');
  return uid;
}

// Compress to < 1 MB, upload to imgbb, and (when meta.uid is given) log the upload so admins can trace it. onProgress: 0..100.
export async function upload(file, onProgress = () => {}, meta = null) {
  const imageCompression = (await import('browser-image-compression')).default;
  const small = await imageCompression(file, { maxSizeMB: 0.95, maxWidthOrHeight: 2200, useWebWorker: true, onProgress: p => onProgress(p * 0.3) });
  const fd = new FormData(); fd.append('image', small);
  const url = await new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', 'https://api.imgbb.com/1/upload?key=' + e.VITE_IMGBB_KEY);
    x.upload.onprogress = ev => ev.lengthComputable && onProgress(30 + (ev.loaded / ev.total) * 70);
    x.onload = () => { try { const j = JSON.parse(x.responseText); j.success ? res(j.data.url) : rej(new Error(j.error?.message || 'Upload failed')); } catch { rej(new Error('Upload failed')); } };
    x.onerror = () => rej(new Error('Network error while uploading'));
    x.send(fd);
  });
  if (meta?.uid) { const id = push(ref(dbA, 'uploads/' + meta.uid)).key; await set(ref(dbA, `uploads/${meta.uid}/${id}`), { url, kind: meta.kind || 'other', tid: meta.tid || null, mid: meta.mid || null, by: meta.by || 'user', at: Date.now() }); }
  return url;
}
