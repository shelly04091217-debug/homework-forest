// 作業小森林：雲端同步（Firebase Firestore）
// 資料結構：
//   classes/{班級id}               班級資料（owner = 建立這班的老師 UID）   → 知道網址的人可讀；只有該老師可改
//   classes/{班級id}/works/{作業id} 作業與每位學生的繳交狀態（不含備註）   → 知道網址的人可讀；只有該老師可改
//   classes/{班級id}/notes/{作業id} 每位學生的備註                         → 只有該老師可讀寫
// 每位老師登入後只會看到自己建立的班級。
import * as cfg from './firebase-config.js';
const { firebaseConfig } = cfg;
// 選填：Google 登入按鈕用的網頁用戶端 ID（讓 iPad／iPhone 的 Safari 也能登入）
export const googleClientId = String(cfg.googleClientId || '').includes('.apps.googleusercontent.com') ? cfg.googleClientId.trim() : '';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, onSnapshot, writeBatch } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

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
// 用 Google 官方登入按鈕拿到的憑證登入（不經過 firebaseapp.com，Safari 也能用）
export const loginWithGoogleToken = idToken => signInWithCredential(auth, GoogleAuthProvider.credential(idToken));

// ---------- 工具 ----------
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);
const clean = v => JSON.parse(JSON.stringify(v ?? null));
const byId = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// 已和雲端一致的內容：路徑 → JSON 字串
const synced = new Map();

// ---------- 讀取（即時） ----------
// 老師頁面：{ owner: uid, withNotes: true } → 只讀自己的班級
// 學生頁面：{ classId }                      → 只讀網址指定的那一班（讀不到備註）
export function watchClasses(cb, { owner = null, classId = null, withNotes = false, onError = () => {} } = {}) {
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

  const topRef = classId ? doc(fs, 'classes', classId) : query(collection(fs, 'classes'), where('owner', '==', owner));
  const top = onSnapshot(topRef, opt, raw => {
    // 單一班級的快照包裝成和清單一樣的形式
    const snap = classId ? { metadata: raw.metadata, forEach: f => { if (raw.exists()) f(raw) } } : raw;
    const before = new Set(Object.keys(meta));
    const ids = absorb(snap, meta, 'classes/');
    for (const cid of before) if (!ids.includes(cid)) {
      (subs[cid] || []).forEach(u => u()); delete subs[cid];
      delete works[cid]; delete notes[cid];
      for (const k of Object.keys(pending)) if (k.startsWith(cid + '/')) delete pending[k];
    }
    // 剛建立、雲端還沒確認的班級先不讀作業和備註（雲端還沒有這班，安全規則會拒絕）
    const unconfirmed = new Set();
    snap.forEach(d => { if (d.metadata.hasPendingWrites) unconfirmed.add(d.id); });
    for (const cid of ids) if (!subs[cid] && !unconfirmed.has(cid)) {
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
function serialize(classes, owner) {
  const out = new Map();
  for (const c of classes) {
    const { id: cid, works = [], ...m } = c;
    out.set('classes/' + cid, clean({ ...m, owner }));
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
  const owner = auth.currentUser?.uid;
  if (!owner) return Promise.reject(new Error('尚未登入'));
  const next = serialize(classes, owner), ops = [];
  for (const [path, data] of next) {
    const s = stable(data);
    if (synced.get(path) !== s) { ops.push(['set', path, data]); synced.set(path, s); }
  }
  for (const path of [...synced.keys()]) {
    if (!next.has(path)) { ops.push(['delete', path]); synced.delete(path); }
  }
  if (!ops.length) return Promise.resolve(0);
  // 依班級分開寫入；新增時班級資料先寫，刪除時班級資料最後刪（安全規則要靠班級的 owner 判斷）
  const groups = new Map();
  for (const op of ops) {
    const cid = op[1].split('/')[1];
    if (!groups.has(cid)) groups.set(cid, []);
    groups.get(cid).push(op);
  }
  const rank = ([type, path]) => path.split('/').length === 2 ? (type === 'set' ? 0 : 2) : 1;
  const commits = [];
  for (const list of groups.values()) {
    list.sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < list.length; i += 450) {
      const batch = writeBatch(fs);
      for (const [type, path, data] of list.slice(i, i + 450)) {
        const ref = doc(fs, path);
        type === 'set' ? batch.set(ref, data) : batch.delete(ref);
      }
      commits.push(batch.commit());
    }
  }
  return Promise.all(commits).then(() => ops.length);
}
