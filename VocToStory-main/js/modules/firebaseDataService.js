/** Firebase Auth + Firestore adapter. UI and DOM code are intentionally absent. */
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
  setPersistence, browserLocalPersistence,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, collection, getDocs, addDoc, query, orderBy, limit,
  runTransaction, writeBatch, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from './firebaseConfig.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const DEFAULT_SETTINGS = Object.freeze({ drawMode: 'random', selectedTags: ['toefl-academic'], stylePrompt: '' });

function requireUser() {
  if (!auth.currentUser) throw new Error('登入狀態已失效，請重新使用 Google 登入。');
  return auth.currentUser;
}
function userPath(uid, ...parts) { return ['users', uid, ...parts]; }
function wordDocId(word) { return encodeURIComponent(String(word).trim().toLocaleLowerCase()); }
function userSummary(user) {
  return { uid: user.uid, email: user.email || '', displayName: user.displayName || '學習者', photoURL: user.photoURL || '' };
}

export function observeFirebaseUser(callback) {
  return onAuthStateChanged(auth, (user) => callback(user ? userSummary(user) : null));
}
export async function signInWithGoogle() {
  await setPersistence(auth, browserLocalPersistence);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return userSummary((await signInWithPopup(auth, provider)).user);
}
export function signOutFirebase() { return signOut(auth); }

export const firebaseDataService = Object.freeze({
  observeFirebaseUser,
  signInWithGoogle,
  signOutFirebase,
  async getMe() {
    const user = requireUser();
    const profile = userSummary(user);
    const profileRef = doc(db, ...userPath(user.uid));
    const settingsRef = doc(db, ...userPath(user.uid, 'settings', 'preferences'));
    const [profileSnap, settingsSnap] = await Promise.all([getDoc(profileRef), getDoc(settingsRef)]);
    if (!profileSnap.exists()) await setDoc(profileRef, { ...profile, updatedAt: serverTimestamp() });
    else await setDoc(profileRef, { ...profile, updatedAt: serverTimestamp() }, { merge: true });
    if (!settingsSnap.exists()) await setDoc(settingsRef, { ...DEFAULT_SETTINGS, updatedAt: serverTimestamp() });
    return { user: profile, settings: settingsSnap.exists() ? settingsSnap.data() : { ...DEFAULT_SETTINGS } };
  },
  async getSettings() {
    const user = requireUser();
    const snap = await getDoc(doc(db, ...userPath(user.uid, 'settings', 'preferences')));
    return snap.exists() ? snap.data() : { ...DEFAULT_SETTINGS };
  },
  async saveSettings(settings) {
    const user = requireUser();
    const safeSettings = {
      drawMode: settings.drawMode === 'alphabetical' ? 'alphabetical' : 'random',
      selectedTags: Array.isArray(settings.selectedTags) ? settings.selectedTags.slice(0, 3) : DEFAULT_SETTINGS.selectedTags,
      stylePrompt: typeof settings.stylePrompt === 'string' ? settings.stylePrompt.slice(0, 4000) : '',
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, ...userPath(user.uid, 'settings', 'preferences')), safeSettings, { merge: true });
    return this.getSettings();
  },
  async getVocab() {
    const user = requireUser();
    const snap = await getDocs(collection(db, ...userPath(user.uid, 'vocab')));
    return snap.docs.map((item) => ({ ...item.data(), id: item.id }));
  },
  async importVocab(rows, deck = 'TOEFL') {
    const user = requireUser();
    let addedCount = 0;
    for (const item of rows) {
      const word = String(item.word || '').trim();
      if (!word) continue;
      const ref = doc(db, ...userPath(user.uid, 'vocab', wordDocId(word)));
      const added = await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(ref);
        if (existing.exists()) return false;
        transaction.set(ref, {
          word,
          chinese: String(item.chinese || '').slice(0, 500),
          example: String(item.example || '').slice(0, 2000),
          stage: 0,
          lastReviewed: null,
          nextReviewDate: null,
          randomKey: Math.random(),
          deck: String(item.deck || deck || 'TOEFL').slice(0, 100),
          createdAt: serverTimestamp(),
        });
        return true;
      });
      if (added) addedCount += 1;
    }
    return { addedCount, skippedCount: rows.length - addedCount };
  },
  async importLocalSnapshot(snapshot) {
    const user = requireUser();
    let addedWords = 0, skippedWords = 0, addedStories = 0, skippedStories = 0, settingsCopied = false;
    for (const source of snapshot?.vocab || []) {
      const word = String(source.word || '').trim();
      if (!word) continue;
      const ref = doc(db, ...userPath(user.uid, 'vocab', wordDocId(word)));
      const created = await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(ref);
        if (existing.exists()) return false;
        const stage = Math.max(0, Math.min(5, Math.trunc(Number(source.stage) || 0)));
        transaction.set(ref, {
          word,
          chinese: String(source.chinese || '').slice(0, 500),
          example: String(source.example || '').slice(0, 2000),
          stage,
          lastReviewed: typeof source.lastReviewed === 'string' ? source.lastReviewed : null,
          nextReviewDate: typeof source.nextReviewDate === 'string' ? source.nextReviewDate : null,
          randomKey: Math.max(0, Math.min(1, Number(source.randomKey) || Math.random())),
          deck: String(source.deck || 'TOEFL').slice(0, 100),
          createdAt: serverTimestamp(),
        });
        return true;
      });
      if (created) addedWords += 1; else skippedWords += 1;
    }
    for (const source of snapshot?.stories || []) {
      if (!source?.studySet || typeof source.studySet !== 'object') continue;
      const legacyId = encodeURIComponent(String(source.id || `${source.createdAt || ''}-${addedStories}`)).slice(0, 100);
      const ref = doc(db, ...userPath(user.uid, 'stories', `local_${legacyId}`));
      const created = await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(ref);
        if (existing.exists()) return false;
        transaction.set(ref, { studySet: source.studySet, createdAt: serverTimestamp() });
        return true;
      });
      if (created) addedStories += 1; else skippedStories += 1;
    }
    if (snapshot?.settings) {
      const ref = doc(db, ...userPath(user.uid, 'settings', 'preferences'));
      settingsCopied = await runTransaction(db, async (transaction) => {
        const current = await transaction.get(ref);
        const data = current.exists() ? current.data() : { ...DEFAULT_SETTINGS };
        const stillDefault = data.drawMode === 'random'
          && JSON.stringify(data.selectedTags || []) === JSON.stringify(DEFAULT_SETTINGS.selectedTags)
          && !data.stylePrompt;
        if (!stillDefault) return false;
        transaction.set(ref, {
          drawMode: snapshot.settings.drawMode === 'alphabetical' ? 'alphabetical' : 'random',
          selectedTags: Array.isArray(snapshot.settings.selectedTags) ? snapshot.settings.selectedTags.slice(0, 3) : DEFAULT_SETTINGS.selectedTags,
          stylePrompt: typeof snapshot.settings.stylePrompt === 'string' ? snapshot.settings.stylePrompt.slice(0, 4000) : '',
          updatedAt: serverTimestamp(),
        });
        return true;
      });
    }
    return { addedWords, skippedWords, addedStories, skippedStories, settingsCopied };
  },
  async addWord(item) { return this.importVocab([item], item.deck); },
  async saveReviews(reviews) {
    const user = requireUser();
    for (let offset = 0; offset < reviews.length; offset += 450) {
      const batch = writeBatch(db);
      reviews.slice(offset, offset + 450).forEach((item) => {
        const ref = doc(db, ...userPath(user.uid, 'vocab', wordDocId(item.word)));
        batch.update(ref, { stage: item.stage, lastReviewed: item.lastReviewed, nextReviewDate: item.nextReviewDate });
      });
      await batch.commit();
    }
    return true;
  },
  async getStories() {
    const user = requireUser();
    const storiesRef = collection(db, ...userPath(user.uid, 'stories'));
    const snap = await getDocs(query(storiesRef, orderBy('createdAt', 'desc'), limit(10)));
    return snap.docs.map((item) => {
      const data = item.data();
      const createdAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : data.createdAt || null;
      return { id: item.id, studySet: data.studySet, createdAt };
    });
  },
  async saveStory(studySet) {
    const user = requireUser();
    const ref = await addDoc(collection(db, ...userPath(user.uid, 'stories')), { studySet, createdAt: serverTimestamp() });
    return { id: ref.id, studySet, createdAt: new Date().toISOString() };
  },
  generateStructured() { throw new Error('Firebase AI Logic 將於後續階段串接；目前生成仍為本機示範內容。'); },
});
