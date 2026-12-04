/**
 * Local demo adapter shaped around the future Firebase data layer.
 * Replace this module with Firebase Auth / Firestore / AI Logic calls at integration time.
 * It intentionally has no DOM access and never stores a personal Gemini API key.
 */
const STORAGE_KEY = 'vocatale_frontend_demo_v1';
const migrationKey = (uid) => `vocatale_local_imported_${uid}`;
const DEFAULT_SETTINGS = Object.freeze({ drawMode: 'random', selectedTags: ['toefl-academic'], stylePrompt: '' });
const SEED = {
  user: { uid: 'demo-learner', email: 'learner@example.test', displayName: '學習者' },
  settings: { ...DEFAULT_SETTINGS },
  vocab: [
    { word: 'analyze', chinese: '分析', deck: 'TOEFL', stage: 2, lastReviewed: null, nextReviewDate: '2020-01-01', randomKey: 0.12 },
    { word: 'resilient', chinese: '有韌性的', deck: 'TOEFL', stage: 1, lastReviewed: null, nextReviewDate: '2020-01-01', randomKey: 0.23 },
    { word: 'substantial', chinese: '大量的；重要的', deck: 'TOEFL', stage: 3, lastReviewed: null, nextReviewDate: '2020-01-01', randomKey: 0.42 },
    { word: 'ubiquitous', chinese: '無所不在的', deck: 'TOEFL', stage: 0, lastReviewed: null, nextReviewDate: null, randomKey: 0.31 },
    { word: 'mitigate', chinese: '減輕；緩和', deck: 'TOEFL', stage: 0, lastReviewed: null, nextReviewDate: null, randomKey: 0.64 },
    { word: 'ephemeral', chinese: '短暫的', deck: 'TOEFL', stage: 0, lastReviewed: null, nextReviewDate: null, randomKey: 0.84 },
    { word: 'corroborate', chinese: '證實；支持', deck: 'TOEFL', stage: 0, lastReviewed: null, nextReviewDate: null, randomKey: 0.53 },
    { word: 'pragmatic', chinese: '務實的', deck: 'TOEFL', stage: 0, lastReviewed: null, nextReviewDate: null, randomKey: 0.73 },
    { word: 'evidence', chinese: '證據', deck: 'TOEFL', stage: 5, lastReviewed: null, nextReviewDate: null, randomKey: 0.92 },
  ], stories: [],
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function readState() {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    return saved ? { ...clone(SEED), ...JSON.parse(saved) } : clone(SEED);
  } catch { return clone(SEED); }
}
let state = readState();
function persist() {
  try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new Error('瀏覽器無法儲存示範資料，請檢查本機儲存空間設定。'); }
}
function wait(ms = 160) { return new Promise((resolve) => setTimeout(resolve, ms)); }
function targetsFromPrompt(prompt) {
  const section = String(prompt).split(/【本次目標新單字】|【本批目標複習單字】/)[1] || '';
  return section.split(/\n\n/)[0].split('\n').map((line) => line.replace(/^\s*\d+\.\s*/, '').trim()).filter(Boolean);
}
function articleFor(words, heading) {
  const marked = words.map((word) => `**${word}**`).join(', ');
  return `${heading}\n\nDuring a visit to a small coastal town, a group of students began a project to learn how people protect their shared home. Each person had a different idea, so they first listened to local families and watched the daily changes along the shore. The team used ${marked} as the focus of their reading story.\n\nThey compared notes, asked clear questions, and looked for facts before making a plan. When the first idea did not work, the students tried a simpler path and invited more neighbors to help. Their careful work showed that learning new ideas is easier when words appear in a meaningful setting. By the end of the week, the group had a useful plan and a stronger sense of what they could achieve together.`;
}
async function mockGenerate({ prompt }) {
  await wait(520);
  const words = targetsFromPrompt(prompt);
  if (String(prompt).includes('newWordCards')) {
    return { candidates: [{ content: { parts: [{ text: JSON.stringify({
      newWordCards: words.map((word) => ({ word, chinese: '（示範釋義）', mnemonic: `試著把「${word}」放進自己的生活情境中聯想。`, example: `The students used ${word} to describe their discovery.` })),
      newWordsArticle: { title: 'A Small Idea by the Sea', content: articleFor(words, 'A Small Idea by the Sea') },
    }) }] } }] };
  }
  return { candidates: [{ content: { parts: [{ text: JSON.stringify({ title: 'A Plan That Brought People Together', content: articleFor(words, 'A Plan That Brought People Together') }) }] } }] };
}

export const mockDataService = Object.freeze({
  async getLocalSnapshot(uid) {
    try {
      if (globalThis.localStorage?.getItem(migrationKey(uid))) return null;
      const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!saved) return null;
      const data = JSON.parse(saved);
      return { vocab: clone(data.vocab || []), stories: clone(data.stories || []), settings: clone(data.settings || DEFAULT_SETTINGS) };
    } catch { return null; }
  },
  async dismissLocalSnapshot(uid) {
    try { globalThis.localStorage?.setItem(migrationKey(uid), new Date().toISOString()); } catch { /* optional local marker */ }
  },
  async getMe() { await wait(); return { user: clone(state.user), settings: clone(state.settings) }; },
  async signIn(email = 'learner@example.test') {
    state.user = { uid: `demo-${email.toLowerCase().replace(/[^a-z0-9]/g, '-')}`, email, displayName: email.split('@')[0] || '學習者' };
    persist(); return clone(state.user);
  },
  async signOut() { return true; },
  async getSettings() { await wait(); return clone(state.settings); },
  async saveSettings(settings) { state.settings = { ...state.settings, ...settings }; persist(); await wait(); return clone(state.settings); },
  async getVocab() { await wait(); return clone(state.vocab); },
  async importVocab(rows, deck = 'TOEFL') {
    const known = new Set(state.vocab.map((item) => item.word.toLowerCase()));
    let addedCount = 0;
    for (const item of rows) {
      const word = String(item.word || '').trim();
      if (!word || known.has(word.toLowerCase())) continue;
      known.add(word.toLowerCase());
      state.vocab.push({ word, chinese: item.chinese || '', example: item.example || '', deck: item.deck || deck, stage: 0, lastReviewed: null, nextReviewDate: null, randomKey: Math.random() });
      addedCount += 1;
    }
    persist(); await wait(); return { addedCount, skippedCount: rows.length - addedCount };
  },
  async addWord(item) { return this.importVocab([item], item.deck); },
  async saveReviews(reviews) {
    const byWord = new Map(reviews.map((item) => [item.word.toLowerCase(), item]));
    state.vocab = state.vocab.map((item) => byWord.has(item.word.toLowerCase()) ? { ...item, ...byWord.get(item.word.toLowerCase()) } : item);
    persist(); return true;
  },
  async getStories() { await wait(); return clone(state.stories); },
  async saveStory(studySet) { const story = { id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, studySet: clone(studySet), createdAt: new Date().toISOString() }; state.stories.unshift(story); state.stories = state.stories.slice(0, 10); persist(); return clone(story); },
  async generateStructured(payload) { return mockGenerate(payload); },
  async clearDemoData() { state = clone(SEED); persist(); },
});
