/** Pure SRS date and queue rules. No browser UI or DOM access. */
export const REVIEW_INTERVAL_DAYS = Object.freeze([1, 3, 7, 21]);

export function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateKey, days) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  return localDateKey(date);
}

export function scheduleReview(vocab, result, dateKey = localDateKey()) {
  const stage = result === 'forgot' ? 1 : Math.min(5, Math.max(0, Number(vocab.stage) || 0) + 1);
  const nextReviewDate = stage === 5 ? null : addDays(dateKey, result === 'forgot' ? 1 : REVIEW_INTERVAL_DAYS[stage - 1]);
  return { ...vocab, stage, lastReviewed: dateKey, nextReviewDate };
}

export function pickNewWords(words, { drawMode = 'random', limit = 5, random = Math.random } = {}) {
  const candidates = words.filter((word) => Number(word.stage) === 0);
  if (drawMode === 'alphabetical') candidates.sort((a, b) => a.word.localeCompare(b.word));
  else candidates.sort((a, b) => (Number(a.randomKey) || random()) - (Number(b.randomKey) || random()));
  return candidates.slice(0, Math.max(0, Math.min(5, limit)));
}

export function getDueWords(words, dateKey = localDateKey()) {
  return words.filter((word) => Number(word.stage) > 0 && Number(word.stage) < 5 && word.nextReviewDate && word.nextReviewDate <= dateKey);
}
