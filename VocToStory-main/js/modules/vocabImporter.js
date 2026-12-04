/** Import helpers for CSV, TSV, and quick manual entry. Pure data transforms. */
export function parseVocabText(text, defaultDeck = 'TOEFL') {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const rows = [];
  for (const line of lines) {
    const cells = line.includes('\t') ? line.split('\t') : line.split(',');
    const word = String(cells[0] || '').trim().replace(/^"|"$/g, '');
    if (!word) continue;
    if (rows.length === 0 && /^(word|單字|vocabulary)$/i.test(word)) continue;
    rows.push({
      word,
      chinese: String(cells[1] || '').trim().replace(/^"|"$/g, ''),
      example: String(cells[2] || '').trim().replace(/^"|"$/g, ''),
      deck: String(cells[3] || defaultDeck).trim() || defaultDeck,
    });
  }
  return rows;
}

export function normalizeVocabRows(rows, deck = 'TOEFL') {
  const seen = new Set();
  return rows.map((item) => typeof item === 'string' ? { word: item } : item).filter((item) => {
    const word = String(item?.word || '').trim();
    const key = word.toLocaleLowerCase();
    if (!word || seen.has(key)) return false;
    seen.add(key);
    item.word = word;
    item.deck = String(item.deck || deck).trim() || deck;
    return true;
  });
}
