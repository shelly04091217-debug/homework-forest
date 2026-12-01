// 作業小森林：雲端同步（Firebase Firestore）
// 資料結構：
//   classes/{班級id}               班級資料（名稱、學期、座號…）            → 所有人可讀
//   classes/{班級id}/works/{作業id} 作業與每位學生的繳交狀態（不含備註）   → 所有人可讀
//   classes/{班級id}/notes/{作業id} 每位學生的備註                         → 只有老師可讀
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, onSnapshot, writeBatch, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

export const configured = Object.values(firebaseConfig).every(v => v && !String(v).startsWith('請'));

let app, fs, auth;
export function init() {
  app = initializeApp(firebaseConfig);
  try {
    fs = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch (e) {
    fs = initializeFirestore(app, {});
  }
  auth = getAuth(app);
}

// ---------- 登入 ----------
export const watchAuth = cb => onAuthStateChanged(auth, cb);
export const login = () => signInWithPopup(auth, new GoogleAuthProvider());
export const logout = () => signOut(auth);

// 確認這個帳號有沒有寫入權限（規則裡的老師 UID）
export async function checkTeacher(uid) {
  const probe = setDoc(doc(fs, 'teacherCheck', uid), { at: serverTimestamp() });
  const timeout = new Promise(r => setTimeout(() => r('timeout'), 8000));
  try {
    return (await Promise.race([probe, timeout])) === 'timeout' ? 'offline' : 'ok';
  } catch (e) {
    return e.code === 'permission-denied' ? 'denied' : 'error:' + (e.code || e.message);
  }
}

// ---------- 工具 ----------
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const clean = v => JSON.parse(JSON.stringify(v ?? null));
const byId = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// 已和雲端一致的內容：路徑 → JSON 字串
const synced = new Map();

// ---------- 讀取（即時） ----------
// withNotes：老師頁面 true；學生頁面 false（學生讀不到備註）
export function watchClasses(cb, { withNotes = false, onError = () => {} } = {}) {
  const meta = {}, works = {}, notes = {}, subs = {}, loaded = {}, pending = {};
  let classesLoaded = false, fromCache = true;
  const opt = { includeMetadataChanges: true };

  const build = () => Object.keys(meta).sort(byId).map(cid => ({
    ...meta[cid], id: cid,
    works: Object.keys(works[cid] || {}).sort(byId).map(wid => {
      const w = works[cid][wid], n = notes[cid]?.[wid] || {}, records = {};
      for (const [seat, r] of Object.entries(w.records || {})) records[seat] = { ...r, note: n[seat] || '' };
      return { ...w, id: wid, records };
    })
  }));

  const allLoaded = () => classesLoaded && Object.keys(meta).every(cid => loaded[cid + '/works'] && (!withNotes || loaded[cid + '/notes']));
  // 自己剛寫入、還沒被雲端確認時先不更新畫面，避免畫面跳回舊資料
  const emit = () => { if (allLoaded() && !Object.values(pending).some(Boolean)) cb(build(), { fromCache }); };

  // 用整份快照更新 store，並記錄哪些內容已和雲端一致
  const absorb = (snap, store, prefix) => {
    const next = {};
    snap.forEach(d => { next[d.id] = d.data(); });
    for (const id of Object.keys(store)) if (!(id in next)) { delete store[id]; synced.delete(prefix + id); }
    for (const [id, data] of Object.entries(next)) {
      store[id] = data;
      if (!snap.metadata.hasPendingWrites) synced.set(prefix + id, stable(data));
    }
    return Object.keys(next);
  };

  const watchSub = (cid, kind, store) => onSnapshot(collection(fs, 'classes', cid, kind), opt, snap => {
    store[cid] = store[cid] || {};
    absorb(snap, store[cid], `classes/${cid}/${kind}/`);
    loaded[cid + '/' + kind] = true;
    pending[cid + '/' + kind] = snap.metadata.hasPendingWrites;
    fromCache = snap.metadata.fromCache;
    emit();
  }, onError);

  const top = onSnapshot(collection(fs, 'classes'), opt, snap => {
    const before = new Set(Object.keys(meta));
    const ids = absorb(snap, meta, 'classes/');
    for (const cid of before) if (!ids.includes(cid)) {
      (subs[cid] || []).forEach(u => u()); delete subs[cid];
      delete works[cid]; delete notes[cid];
      for (const k of Object.keys(pending)) if (k.startsWith(cid + '/')) delete pending[k];
    }
    for (const cid of ids) if (!subs[cid]) {
      subs[cid] = [watchSub(cid, 'works', works)];
      if (withNotes) subs[cid].push(watchSub(cid, 'notes', notes));
    }
    classesLoaded = true;
    pending.top = snap.metadata.hasPendingWrites;
    fromCache = snap.metadata.fromCache;
    emit();
  }, onError);

  return () => { top(); Object.values(subs).flat().forEach(u => u()); };
}

// ---------- 寫入（只寫有變動的部分） ----------
function serialize(classes) {
  const out = new Map();
  for (const c of classes) {
    const { id: cid, works = [], ...m } = c;
    out.set('classes/' + cid, clean(m));
    for (const w of works) {
      const { id: wid, records = {}, ...rest } = w, recs = {}, n = {};
      for (const [seat, r] of Object.entries(records)) {
        const { note = '', ...r2 } = r;
        recs[seat] = r2;
        if (note) n[seat] = note;
      }
      out.set(`classes/${cid}/works/${wid}`, clean({ ...rest, records: recs }));
      if (Object.keys(n).length) out.set(`classes/${cid}/notes/${wid}`, n);
    }
  }
  return out;
}

export function saveClasses(classes) {
  const next = serialize(classes), ops = [];
  for (const [path, data] of next) {
    const s = stable(data);
    if (synced.get(path) !== s) { ops.push(['set', path, data]); synced.set(path, s); }
  }
  for (const path of [...synced.keys()]) {
    if (!next.has(path)) { ops.push(['delete', path]); synced.delete(path); }
  }
  if (!ops.length) return Promise.resolve(0);
  const commits = [];
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(fs);
    for (const [type, path, data] of ops.slice(i, i + 450)) {
      const ref = doc(fs, path);
      type === 'set' ? batch.set(ref, data) : batch.delete(ref);
    }
    commits.push(batch.commit());
  }
  return Promise.all(commits).then(() => ops.length);
}
