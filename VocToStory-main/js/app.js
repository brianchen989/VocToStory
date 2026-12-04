/** DOM-owning application shell. Feature/data modules stay DOM-free. */
import { dataService, isCloudConfigured, observeUser, enterPreviewMode, leavePreviewMode, signInGoogle, signOutCurrent } from './modules/dataService.js';
import { generateStudySet, DEFAULT_STYLE_PROMPT, STYLE_PRESETS } from './modules/storyGenerator.js';
import { localDateKey, pickNewWords, getDueWords, scheduleReview } from './modules/srsScheduler.js';
import { parseVocabText, normalizeVocabRows } from './modules/vocabImporter.js';
import { renderTodayList, renderVocabTable, renderStudySet, renderStories, renderLoading, renderError, renderStatusMessage } from './ui/renderer.js';

const titles = { today: '今日學習', vocab: '我的單字庫', study: '今日學習內容', history: '故事紀錄', settings: '偏好設定' };
let user, settings, vocab = [], stories = [], currentStudySet, activeWords = [], toastTimer;
let authMode = 'preview';
let pendingLocalSnapshot = null;
const byId = (id) => document.getElementById(id);
const dateKey = localDateKey();
const dueToday = () => getDueWords(vocab, dateKey);
const newToday = () => pickNewWords(vocab, { drawMode: settings.drawMode });

function toast(message) {
  const node = byId('toast'); node.textContent = message; node.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 2400);
}
function navigate(view) {
  if (!titles[view]) return;
  document.querySelectorAll('.view').forEach((node) => node.classList.toggle('is-visible', node.id === `view-${view}`));
  document.querySelectorAll('.nav-item').forEach((node) => node.classList.toggle('is-active', node.dataset.view === view));
  byId('page-title').textContent = titles[view];
  document.querySelector('.sidebar').classList.remove('is-open');
  if (view === 'vocab') refreshVocab();
  if (view === 'history') refreshStories();
  if (view === 'today') refreshDashboard();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function updateStats() {
  byId('stat-total').textContent = vocab.length;
  byId('stat-new').textContent = newToday().length;
  byId('stat-due').textContent = dueToday().length;
  byId('stat-mastered').textContent = vocab.filter((item) => Number(item.stage) === 5).length;
}
function refreshDashboard() {
  updateStats();
  const newWords = newToday(), due = dueToday();
  renderTodayList(byId('today-list'), newWords, due);
  byId('daily-summary').textContent = `今日共 ${newWords.length + due.length} 個單字 · ${due.length} 個待複習`;
  byId('start-study').disabled = newWords.length + due.length === 0;
  byId('recent-stories').innerHTML = stories.slice(0, 3).map((story, index) => {
    const set = story.studySet || {};
    const title = set.newWordsArticle?.title || set.reviewArticles?.[0]?.title || set.newWords?.join(', ') || '單字學習故事';
    return `<button class="recent-story" data-recent-index="${index}"><strong>${escapeHtml(title)}</strong><small>${escapeHtml([...(set.newWords || []), ...(set.reviewWords || [])].join('、'))}</small></button>`;
  }).join('') || '<div class="empty-state"><span>完成一次學習，故事就會收藏在這裡。</span></div>';
}
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
function refreshVocab() {
  const query = byId('vocab-search').value.trim().toLowerCase();
  const deck = byId('deck-filter').value, stage = byId('stage-filter').value;
  const stages = stage ? stage.split(',').map(Number) : null;
  const filtered = vocab.filter((item) => (!query || `${item.word} ${item.chinese || ''}`.toLowerCase().includes(query)) && (!deck || item.deck === deck) && (!stages || stages.includes(Number(item.stage))));
  renderVocabTable(byId('vocab-table-wrap'), filtered);
  const decks = [...new Set(vocab.map((item) => item.deck || 'TOEFL'))].sort();
  const select = byId('deck-filter'), current = select.value;
  select.innerHTML = '<option value="">所有分類</option>' + decks.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  select.value = decks.includes(current) ? current : '';
}
function refreshStories() { renderStories(byId('history-list'), stories); }
async function syncData() {
  [vocab, stories] = await Promise.all([dataService.getVocab(), dataService.getStories()]);
  refreshDashboard();
}
function updateStyles() {
  const chosen = new Set(settings.selectedTags || []);
  byId('style-options').innerHTML = STYLE_PRESETS.map((preset) => `<button class="style-option ${chosen.has(preset.id) ? 'is-active' : ''}" data-style="${preset.id}" aria-pressed="${chosen.has(preset.id)}">${escapeHtml(preset.label)}</button>`).join('');
  document.querySelectorAll('[data-draw-mode]').forEach((button) => button.classList.toggle('is-active', button.dataset.drawMode === settings.drawMode));
  byId('style-prompt').value = settings.stylePrompt || '';
}
async function saveSettings(patch) {
  settings = await dataService.saveSettings(patch); updateStyles(); refreshDashboard();
  byId('settings-status').textContent = '設定已儲存於本機示範資料。';
}
function setUserUI() {
  const initial = (user.displayName || user.email || '學').slice(0, 1).toUpperCase();
  byId('profile-name').textContent = user.displayName || '學習者';
  byId('profile-email').textContent = user.email;
  byId('top-avatar').textContent = initial;
  document.querySelector('.avatar').textContent = initial;
  const label = authMode === 'google' ? 'Google 已同步' : '本機預覽';
  byId('mode-pill').innerHTML = `<i></i>${label}`;
  byId('account-mode').innerHTML = `<i></i>${label}`;
  byId('account-description').textContent = authMode === 'google'
    ? '你的字庫、複習進度與故事紀錄已儲存在 Firebase，可用同一 Google 帳戶跨裝置登入。'
    : '本機預覽資料只在目前瀏覽器保存；登入 Google 後，資料才會同步至 Firebase。';
  byId('switch-user').hidden = authMode !== 'google';
}
function showAuthScreen() {
  byId('app-shell').hidden = true;
  byId('auth-screen').hidden = false;
  byId('google-sign-in').disabled = !isCloudConfigured();
  byId('firebase-setup-hint').hidden = isCloudConfigured();
  byId('auth-description').textContent = isCloudConfigured()
    ? '使用 Google 登入，跨裝置同步你的單字庫、複習進度與故事紀錄。'
    : '完成 Firebase 專案設定後即可啟用 Google 登入；目前可以先使用本機預覽。';
}
async function openWorkspace(nextUser, mode) {
  user = nextUser;
  authMode = mode;
  settings = { drawMode: 'random', selectedTags: ['toefl-academic'], stylePrompt: '' };
  vocab = [];
  stories = [];
  byId('auth-screen').hidden = true;
  byId('app-shell').hidden = false;
  setUserUI(); updateStyles(); refreshDashboard();
  try {
    const me = await dataService.getMe();
    user = me.user;
    settings = me.settings;
    setUserUI(); updateStyles(); await syncData(); refreshVocab(); refreshStories();
    await checkLocalSnapshot();
  } catch (error) {
    byId('app-notice').hidden = false;
    byId('app-notice').classList.add('error');
    byId('app-notice').textContent = `無法載入帳號資料：${error.message}`;
  }
}
async function checkLocalSnapshot() {
  pendingLocalSnapshot = null;
  byId('local-migration').hidden = true;
  if (authMode !== 'google') return;
  const snapshot = await dataService.getLocalSnapshot(user.uid);
  if (!snapshot || (!snapshot.vocab?.length && !snapshot.stories?.length)) return;
  pendingLocalSnapshot = snapshot;
  const parts = [];
  if (snapshot.vocab?.length) parts.push(`${snapshot.vocab.length} 個單字（含示範字與目前進度）`);
  if (snapshot.stories?.length) parts.push(`${snapshot.stories.length} 筆故事`);
  byId('migration-summary').textContent = `找到 ${parts.join('、')}。匯入時會保留本機複習進度；與雲端重複的單字會略過，不會覆蓋雲端紀錄。`;
  byId('local-migration').hidden = false;
}
function authErrorMessage(error) {
  const messages = {
    'auth/unauthorized-domain': '這個網站網址尚未加入 Firebase 授權網域，請先在 Firebase Authentication 設定中新增網域。',
    'auth/popup-blocked': '瀏覽器封鎖了登入視窗，請允許此網站開啟彈出視窗後重試。',
    'auth/popup-closed-by-user': '登入視窗已關閉，尚未完成登入。',
    'auth/network-request-failed': '網路連線失敗，請確認網路後重試。',
  };
  return messages[error?.code] || error?.message || 'Google 登入失敗，請稍後重試。';
}
async function startStudy() {
  const fresh = newToday(), due = dueToday();
  const newWords = fresh.map((item) => item.word), reviewWords = due.map((item) => item.word);
  if (!newWords.length && !reviewWords.length) { toast('今天的學習清單已完成'); return; }
  activeWords = [...fresh, ...due];
  navigate('study'); byId('review-actions').hidden = true;
  renderLoading(byId('study-feedback'), '正在準備單字卡與故事…（前端模擬，不呼叫 Gemini）');
  byId('study-content').replaceChildren();
  try {
    currentStudySet = await generateStudySet(newWords, reviewWords, '', { stylePrompt: settings.stylePrompt || DEFAULT_STYLE_PROMPT, onProgress: (message) => renderLoading(byId('study-feedback'), `${message}（模擬）`) });
    renderStudySet(byId('study-content'), currentStudySet);
    await dataService.saveStory(currentStudySet);
    stories = await dataService.getStories();
    byId('study-feedback').replaceChildren();
    byId('review-actions').hidden = false;
  } catch (error) { renderError(byId('study-feedback'), error.message || '無法準備學習內容，請再試一次。'); }
}
async function finishReviews(forgot = false) {
  const today = localDateKey();
  const reviews = activeWords.map((item) => scheduleReview(item, forgot ? 'forgot' : 'remembered', today));
  await dataService.saveReviews(reviews);
  vocab = await dataService.getVocab();
  byId('review-actions').hidden = true;
  toast(forgot ? '已安排明天再次複習' : '太好了，今日複習已完成');
  navigate('today');
}
async function addWords(rows, deck) {
  const normalized = normalizeVocabRows(rows, deck);
  if (!normalized.length) { byId('import-message').textContent = '找不到可匯入的單字，請確認檔案內容。'; return; }
  const result = await dataService.importVocab(normalized, deck);
  byId('import-message').textContent = `匯入完成：新增 ${result.addedCount} 個，略過重複 ${result.skippedCount} 個。`;
  vocab = await dataService.getVocab(); refreshVocab(); refreshDashboard(); toast(`成功新增 ${result.addedCount} 個單字`);
}
function showRecentStory(index) {
  const story = stories[index]; if (!story) return;
  navigate('history'); const detail = byId('history-detail'); detail.hidden = false; renderStudySet(detail, story.studySet); detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function escapeHtmlDate(date) { return date.toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }); }

function bindEvents() {
  byId('google-sign-in').addEventListener('click', async () => {
    byId('auth-error').hidden = true;
    byId('google-sign-in').disabled = true;
    try { await signInGoogle(); }
    catch (error) { byId('auth-error').textContent = authErrorMessage(error); byId('auth-error').hidden = false; }
    finally { byId('google-sign-in').disabled = !isCloudConfigured(); }
  });
  byId('preview-mode-button').addEventListener('click', async () => {
    const me = await enterPreviewMode();
    await openWorkspace(me.user, 'preview');
  });
  byId('skip-migration').addEventListener('click', async () => {
    await dataService.dismissLocalSnapshot(user.uid);
    pendingLocalSnapshot = null;
    byId('local-migration').hidden = true;
  });
  byId('import-migration').addEventListener('click', async () => {
    if (!pendingLocalSnapshot) return;
    const button = byId('import-migration'); button.disabled = true; button.textContent = '正在安全匯入…';
    try {
      const result = await dataService.importLocalSnapshot(pendingLocalSnapshot);
      await dataService.dismissLocalSnapshot(user.uid);
      pendingLocalSnapshot = null; byId('local-migration').hidden = true;
      await syncData(); refreshVocab(); refreshStories();
      toast(`匯入完成：${result.addedWords} 個單字、${result.addedStories} 筆故事${result.settingsCopied ? '，並帶入本機偏好' : ''}；重複單字保留雲端進度。`);
    } catch (error) {
      byId('app-notice').hidden = false; byId('app-notice').classList.add('error');
      byId('app-notice').textContent = `本機資料尚未匯入：${error.message}`;
    } finally { button.disabled = false; button.textContent = '匯入目前帳號'; }
  });
  document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.view)));
  document.querySelectorAll('[data-go]').forEach((button) => button.addEventListener('click', () => navigate(button.dataset.go)));
  byId('mobile-menu').addEventListener('click', () => document.querySelector('.sidebar').classList.toggle('is-open'));
  byId('start-study').addEventListener('click', startStudy);
  byId('complete-review').addEventListener('click', () => finishReviews(false));
  byId('forgot-words').addEventListener('click', () => finishReviews(true));
  byId('quick-add-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const result = await dataService.addWord({ word: String(form.get('word')).trim(), chinese: String(form.get('chinese')).trim(), deck: 'TOEFL' });
    if (result.addedCount) { event.currentTarget.reset(); await syncData(); toast('已加入單字庫'); } else toast('這個單字已在字庫中');
  });
  byId('open-import').addEventListener('click', () => { byId('import-panel').hidden = false; byId('import-panel').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  byId('close-import').addEventListener('click', () => { byId('import-panel').hidden = true; });
  document.querySelectorAll('[data-import-tab]').forEach((button) => button.addEventListener('click', () => {
    document.querySelectorAll('[data-import-tab]').forEach((tab) => tab.classList.toggle('is-active', tab === button));
    byId('import-file-panel').hidden = button.dataset.importTab !== 'file'; byId('manual-import-panel').hidden = button.dataset.importTab !== 'manual';
  }));
  byId('import-file-button').addEventListener('click', async () => {
    const file = byId('vocab-file').files[0]; if (!file) { byId('import-message').textContent = '請先選擇 CSV 或 TXT 檔案。'; return; }
    try { await addWords(parseVocabText(await file.text(), byId('import-deck').value.trim() || 'TOEFL'), byId('import-deck').value.trim() || 'TOEFL'); }
    catch { byId('import-message').textContent = '讀取檔案失敗，請再試一次。'; }
  });
  byId('manual-import-panel').addEventListener('submit', async (event) => {
    event.preventDefault(); await addWords(parseVocabText(byId('manual-words').value, byId('manual-deck').value.trim() || 'TOEFL'), byId('manual-deck').value.trim() || 'TOEFL');
  });
  byId('vocab-search').addEventListener('input', refreshVocab); byId('deck-filter').addEventListener('change', refreshVocab); byId('stage-filter').addEventListener('change', refreshVocab);
  byId('history-list').addEventListener('click', (event) => { const button = event.target.closest('[data-story-index]'); if (!button) return; const story = stories[Number(button.dataset.storyIndex)]; if (story) { const detail = byId('history-detail'); detail.hidden = false; renderStudySet(detail, story.studySet); detail.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
  byId('recent-stories').addEventListener('click', (event) => { const button = event.target.closest('[data-recent-index]'); if (button) showRecentStory(Number(button.dataset.recentIndex)); });
  byId('style-options').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-style]'); if (!button) return;
    const selected = new Set(settings.selectedTags || []), id = button.dataset.style;
    if (selected.has(id)) selected.delete(id); else if (selected.size < 3) selected.add(id); else { toast('故事風格最多選擇 3 種'); return; }
    const prompt = [...selected].map((key) => STYLE_PRESETS.find((item) => item.id === key)?.prompt).filter(Boolean).join('\n');
    await saveSettings({ selectedTags: [...selected], stylePrompt: prompt });
  });
  document.querySelectorAll('[data-draw-mode]').forEach((button) => button.addEventListener('click', () => saveSettings({ drawMode: button.dataset.drawMode })));
  let promptTimer;
  byId('style-prompt').addEventListener('input', () => { clearTimeout(promptTimer); byId('settings-status').textContent = '正在儲存…'; promptTimer = setTimeout(() => saveSettings({ stylePrompt: byId('style-prompt').value }), 450); });
  byId('reset-settings').addEventListener('click', async () => { await saveSettings({ drawMode: 'random', selectedTags: ['toefl-academic'], stylePrompt: DEFAULT_STYLE_PROMPT }); toast('已恢復預設設定'); });
  byId('sign-out').addEventListener('click', async () => {
    await signOutCurrent();
    if (authMode === 'preview') { leavePreviewMode(); showAuthScreen(); }
  });
  byId('switch-user').addEventListener('click', async () => {
    try { await signOutCurrent(); await signInGoogle(); }
    catch (error) { byId('app-notice').hidden = false; byId('app-notice').textContent = authErrorMessage(error); }
  });
}
async function init() {
  byId('today-date').textContent = escapeHtmlDate(new Date());
  bindEvents();
  try {
    await observeUser(async (state) => {
      if (state.state === 'signed-in') await openWorkspace(state.user, 'google');
      else showAuthScreen();
    });
  } catch (error) {
    showAuthScreen();
    byId('auth-error').textContent = authErrorMessage(error);
    byId('auth-error').hidden = false;
  }
}
init();
