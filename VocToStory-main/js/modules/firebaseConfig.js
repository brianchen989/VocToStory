/** Public Firebase Web SDK settings. These values are not server secrets. */
export const firebaseConfig = Object.freeze({
  apiKey: 'YOUR_FIREBASE_WEB_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_FIREBASE_APP_ID',
});

const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
export function isFirebaseConfigured(config = firebaseConfig) {
  return required.every((key) => typeof config[key] === 'string' && config[key].trim() && !config[key].startsWith('YOUR_'));
}
