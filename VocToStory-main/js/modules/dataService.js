/** Selects cloud storage when configured; preview storage is always explicit. */
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig.js';

let previewMode = false;
let previewPromise;
let firebasePromise;

function getPreview() {
  previewPromise ||= import('./mockDataService.js').then((module) => module.mockDataService);
  return previewPromise;
}
function getFirebase() {
  if (!isFirebaseConfigured(firebaseConfig)) throw new Error('尚未完成 Firebase Web 設定。');
  firebasePromise ||= import('./firebaseDataService.js').then((module) => module.firebaseDataService);
  return firebasePromise;
}
async function implementation() {
  return previewMode ? getPreview() : getFirebase();
}

export const isCloudConfigured = () => isFirebaseConfigured(firebaseConfig);
export const isPreviewMode = () => previewMode;

export async function enterPreviewMode() {
  previewMode = true;
  return (await getPreview()).getMe();
}
export function leavePreviewMode() { previewMode = false; }
export async function observeUser(callback) {
  if (previewMode) return () => {};
  if (!isCloudConfigured()) {
    callback({ state: 'unconfigured', user: null });
    return () => {};
  }
  const firebase = await getFirebase();
  return firebase.observeFirebaseUser((user) => callback({ state: user ? 'signed-in' : 'signed-out', user }));
}
export async function signInGoogle() {
  if (!isCloudConfigured()) throw new Error('請先在 js/modules/firebaseConfig.js 填入 Firebase Web app 設定。');
  return (await getFirebase()).signInWithGoogle();
}
export async function signOutCurrent() {
  if (previewMode) { previewMode = false; return; }
  return (await getFirebase()).signOutFirebase();
}

const methods = ['getMe', 'getSettings', 'saveSettings', 'getVocab', 'importVocab', 'addWord', 'saveReviews', 'getStories', 'saveStory'];
export const dataService = Object.freeze({
  ...Object.fromEntries(methods.map((name) => [name, async (...args) => {
    const impl = await implementation();
    return impl[name].apply(impl, args);
  }])),
  getLocalSnapshot: async (uid) => (await getPreview()).getLocalSnapshot(uid),
  dismissLocalSnapshot: async (uid) => (await getPreview()).dismissLocalSnapshot(uid),
  importLocalSnapshot: async (snapshot) => (await getFirebase()).importLocalSnapshot(snapshot),
  // Story generation remains a labeled local fixture until Firebase AI Logic is integrated.
  generateStructured: async (...args) => (await getPreview()).generateStructured(...args),
});
