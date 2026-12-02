// v3: German word studio with automatic English/Chinese translation and Memory Garden SM-2 sync.
state.vocabWords ||= {};
state.vocabRecycleBin ||= {};
state.vocabCache ||= {};
state.vocabReviewMode ||= 'de-to-bi';

const LOCAL_DE_DICT = {
  'der kaffee': { en: 'coffee', zh: '咖啡', pos: 'noun' },
  'kaffee': { en: 'coffee', zh: '咖啡', pos: 'noun' },
  'die milch': { en: 'milk', zh: '牛奶', pos: 'noun' },
  'milch': { en: 'milk', zh: '牛奶', pos: 'noun' },
  'der zucker': { en: 'sugar', zh: '糖', pos: 'noun' },
  'zucker': { en: 'sugar', zh: '糖', pos: 'noun' },
  'bezahlen': { en: 'to pay', zh: '付款；支付', pos: 'verb' },
  'zum mitnehmen': { en: 'to go / takeaway', zh: '打包带走', pos: 'phrase' },
  'der bahnhof': { en: 'train station', zh: '火车站', pos: 'noun' },
  'bahnhof': { en: 'train station', zh: '火车站', pos: 'noun' },
  'der hauptbahnhof': { en: 'central station', zh: '中央火车站', pos: 'noun' },
  'die bäckerei': { en: 'bakery', zh: '面包店', pos: 'noun' },
  'das brötchen': { en: 'bread roll', zh: '小面包', pos: 'noun' },
  'das brot': { en: 'bread', zh: '面包', pos: 'noun' },
  'das wasser': { en: 'water', zh: '水', pos: 'noun' },
  'der tee': { en: 'tea', zh: '茶', pos: 'noun' },
  'der apfel': { en: 'apple', zh: '苹果', pos: 'noun' },
  'apfel': { en: 'apple', zh: '苹果', pos: 'noun' },
  'das buch': { en: 'book', zh: '书', pos: 'noun' },
  'buch': { en: 'book', zh: '书', pos: 'noun' },
  'die zeit': { en: 'time', zh: '时间', pos: 'noun' },
  'zeit': { en: 'time', zh: '时间', pos: 'noun' },
  'die stadt': { en: 'city', zh: '城市', pos: 'noun' },
  'stadt': { en: 'city', zh: '城市', pos: 'noun' },
  'das haus': { en: 'house', zh: '房子', pos: 'noun' },
  'die wohnung': { en: 'apartment', zh: '公寓；住房', pos: 'noun' },
  'die straße': { en: 'street', zh: '街道', pos: 'noun' },
  'der freund': { en: 'friend (male)', zh: '朋友（男）', pos: 'noun' },
  'die freundin': { en: 'friend (female)', zh: '朋友（女）', pos: 'noun' },
  'die familie': { en: 'family', zh: '家庭', pos: 'noun' },
  'die arbeit': { en: 'work; job', zh: '工作', pos: 'noun' },
  'die schule': { en: 'school', zh: '学校', pos: 'noun' },
  'die sprache': { en: 'language', zh: '语言', pos: 'noun' },
  'das wort': { en: 'word', zh: '单词；词语', pos: 'noun' },
  'der satz': { en: 'sentence', zh: '句子', pos: 'noun' },
  'der tag': { en: 'day', zh: '天；日子', pos: 'noun' },
  'der morgen': { en: 'morning', zh: '早晨', pos: 'noun' },
  'der abend': { en: 'evening', zh: '晚上', pos: 'noun' },
  'die nacht': { en: 'night', zh: '夜晚', pos: 'noun' },
  'die woche': { en: 'week', zh: '星期；周', pos: 'noun' },
  'der monat': { en: 'month', zh: '月份', pos: 'noun' },
  'das jahr': { en: 'year', zh: '年', pos: 'noun' },
  'das geld': { en: 'money', zh: '钱', pos: 'noun' },
  'die karte': { en: 'card; ticket; map', zh: '卡；票；地图', pos: 'noun' },
  'die tüte': { en: 'bag', zh: '袋子', pos: 'noun' },
  'die tasche': { en: 'bag; pocket', zh: '包；口袋', pos: 'noun' },
  'das krankenhaus': { en: 'hospital', zh: '医院', pos: 'noun' },
  'krankenhaus': { en: 'hospital', zh: '医院', pos: 'noun' },
  'die apotheke': { en: 'pharmacy', zh: '药店', pos: 'noun' },
  'der arzt': { en: 'doctor', zh: '医生', pos: 'noun' },
  'der termin': { en: 'appointment', zh: '预约；日程', pos: 'noun' },
  'termin': { en: 'appointment', zh: '预约；日程', pos: 'noun' },
  'die erfahrung': { en: 'experience', zh: '经验；经历', pos: 'noun' },
  'erfahrung': { en: 'experience', zh: '经验；经历', pos: 'noun' },
  'die gewohnheit': { en: 'habit', zh: '习惯', pos: 'noun' },
  'die nachbarschaft': { en: 'neighborhood', zh: '邻里；社区', pos: 'noun' },
  'die bibliothek': { en: 'library', zh: '图书馆', pos: 'noun' },
  'entschuldigung': { en: 'excuse me; sorry', zh: '不好意思；对不起', pos: 'noun' },
  'danke': { en: 'thank you', zh: '谢谢', pos: 'interjection' },
  'bitte': { en: 'please; you are welcome', zh: '请；不客气', pos: 'adverb' },
  'lernen': { en: 'to learn; to study', zh: '学习', pos: 'verb' },
  'sprechen': { en: 'to speak', zh: '说；讲', pos: 'verb' },
  'verstehen': { en: 'to understand', zh: '理解；听懂', pos: 'verb' },
  'lesen': { en: 'to read', zh: '阅读；读', pos: 'verb' },
  'schreiben': { en: 'to write', zh: '写', pos: 'verb' },
  'hören': { en: 'to hear; to listen', zh: '听', pos: 'verb' },
  'sehen': { en: 'to see', zh: '看见；看', pos: 'verb' },
  'gehen': { en: 'to go; to walk', zh: '走；去', pos: 'verb' },
  'kommen': { en: 'to come', zh: '来', pos: 'verb' },
  'fahren': { en: 'to drive; to ride', zh: '乘坐；驾驶', pos: 'verb' },
  'essen': { en: 'to eat', zh: '吃', pos: 'verb' },
  'trinken': { en: 'to drink', zh: '喝', pos: 'verb' },
  'kaufen': { en: 'to buy', zh: '买', pos: 'verb' },
  'bestellen': { en: 'to order', zh: '点单；预订', pos: 'verb' },
  'arbeiten': { en: 'to work', zh: '工作', pos: 'verb' },
  'wohnen': { en: 'to live; to reside', zh: '居住', pos: 'verb' },
  'leben': { en: 'to live', zh: '生活；生存', pos: 'verb' },
  'schlafen': { en: 'to sleep', zh: '睡觉', pos: 'verb' },
  'aufstehen': { en: 'to get up', zh: '起床', pos: 'verb' },
  'anfangen': { en: 'to begin; to start', zh: '开始', pos: 'verb' },
  'einkaufen': { en: 'to shop; to buy groceries', zh: '购物；采买', pos: 'verb' },
  'mitnehmen': { en: 'to take along; takeaway', zh: '带走；随身携带', pos: 'verb' },
  'helfen': { en: 'to help', zh: '帮助', pos: 'verb' },
  'fragen': { en: 'to ask', zh: '问；询问', pos: 'verb' },
  'antworten': { en: 'to answer', zh: '回答', pos: 'verb' },
  'suchen': { en: 'to look for; to search', zh: '寻找', pos: 'verb' },
  'finden': { en: 'to find', zh: '找到；觉得', pos: 'verb' },
  'brauchen': { en: 'to need', zh: '需要', pos: 'verb' },
  'warten': { en: 'to wait', zh: '等待', pos: 'verb' },
  'wiederholen': { en: 'to repeat; to review', zh: '重复；复习', pos: 'verb' },
  'erinnern': { en: 'to remember; to remind', zh: '记得；提醒', pos: 'verb' },
  'gemütlich': { en: 'cozy; comfortable', zh: '舒适的；惬意的', pos: 'adjective' },
  'freundlich': { en: 'friendly; kind', zh: '友好的；亲切的', pos: 'adjective' },
  'schnell': { en: 'fast; quick', zh: '快的；迅速的', pos: 'adjective' },
  'langsam': { en: 'slow', zh: '慢的', pos: 'adjective' },
  'wichtig': { en: 'important', zh: '重要的', pos: 'adjective' },
  'einfach': { en: 'simple; easy', zh: '简单的；容易的', pos: 'adjective' },
  'schwierig': { en: 'difficult', zh: '困难的', pos: 'adjective' },
  'frisch': { en: 'fresh', zh: '新鲜的', pos: 'adjective' },
  'ruhig': { en: 'quiet; calm', zh: '安静的；平静的', pos: 'adjective' },
  'heute': { en: 'today', zh: '今天', pos: 'adverb' },
  'morgen': { en: 'tomorrow', zh: '明天', pos: 'adverb' },
  'gestern': { en: 'yesterday', zh: '昨天', pos: 'adverb' },
  'immer': { en: 'always', zh: '总是；一直', pos: 'adverb' },
  'manchmal': { en: 'sometimes', zh: '有时', pos: 'adverb' },
  'vielleicht': { en: 'maybe; perhaps', zh: '也许；可能', pos: 'adverb' },
  'zusammen': { en: 'together', zh: '一起', pos: 'adverb' },
  'geradeaus': { en: 'straight ahead', zh: '直走', pos: 'adverb' },
  'links': { en: 'left', zh: '向左；左边', pos: 'adverb' },
  'rechts': { en: 'right', zh: '向右；右边', pos: 'adverb' }
};

const VOCAB_SAMPLES = ['der Bahnhof', 'aufstehen', 'gemütlich', 'die Erfahrung'];
const POS_LABELS = {
  noun: '名词',
  verb: '动词',
  adjective: '形容词',
  adverb: '副词',
  phrase: '短语',
  preposition: '介词',
  conjunction: '连词',
  pronoun: '代词',
  interjection: '感叹词',
  article: '冠词'
};

let vocabInputValue = '';
let vocabDraft = null;
let vocabLoading = false;
let vocabError = '';
let vocabQuery = '';
let vocabFilter = 'all';
let vocabRequestSeq = 0;
let vocabAutoTimer = 0;

function vocabKey(text) {
  return String(text || '').trim().replace(/\s+/g, ' ').toLowerCase();
}
function cleanSpace(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}
function vocabValues() {
  return Object.values(state.vocabWords || {});
}
function vocabRecycleValues() {
  return Object.values(state.vocabRecycleBin || {});
}
function vocabByText(text) {
  const key = vocabKey(text);
  return vocabValues().find(x => vocabKey(x.de) === key);
}
function gardenVocabValues() {
  return vocabValues().filter(x => x.inGarden !== false);
}
function dueVocab() {
  return gardenVocabValues()
    .filter(x => (x.due || 0) <= Date.now())
    .sort((a, b) => (a.due || 0) - (b.due || 0));
}
function vocabDueLabel(item) {
  if (item.inGarden === false) return '未加入记忆花园';
  if ((item.due || 0) <= Date.now()) return '现在复习';
  const diff = item.due - Date.now();
  if (diff < 3600000) return `${Math.max(1, Math.round(diff / 60000))} 分钟后`;
  if (diff < 86400000) return `${Math.max(1, Math.round(diff / 3600000))} 小时后`;
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(item.due);
}
function vocabMasteryLabel(item) {
  if (item.inGarden === false) return '仅词本';
  if ((item.reps || 0) >= 2) return `已稳定 · 连续 ${item.reps} 次`;
  if ((item.reps || 0) === 1) return '巩固中';
  return '新词';
}
function posLabel(pos) {
  if (!pos) return '';
  const k = String(pos).toLowerCase().trim();
  return POS_LABELS[k] ? `${POS_LABELS[k]} · ${k}` : k;
}

function isLikelyMojibake(text) {
  const s = String(text || '');
  if (!s) return false;
  if (/[\u0080-\u009f]/.test(s)) return true;
  if (/[ÃÂÅÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞàáâãåçèéêëìíîïðñòóôõøùúûýþÿ]{2,}/.test(s) && !/[äöüÄÖÜß]/.test(s)) return true;
  return false;
}
function hasChinese(text) {
  return /[\u3400-\u9fff]/.test(String(text || ''));
}
function hasLatin(text) {
  return /[A-Za-z]/.test(String(text || ''));
}
function uniqueClean(list, primary = '') {
  const out = [];
  const seen = new Set(primary ? [primary.toLowerCase()] : []);
  for (const item of list || []) {
    const t = cleanSpace(item);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out;
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ct = res.headers.get('content-type') || '';
    const text = await res.text();
    if (!ct.includes('json') && !text.trim().startsWith('[') && !text.trim().startsWith('{')) {
      throw new Error('Non-JSON response');
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

async function queryGoogleTranslate(de, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=de&tl=${encodeURIComponent(targetLang)}&dt=t&dt=bd&q=${encodeURIComponent(de)}`;
  const data = await fetchJsonWithTimeout(url, 4200);
  const primary = cleanSpace((data?.[0] || []).map(part => part?.[0] || '').join(''));
  const extras = [];
  let pos = '';
  if (Array.isArray(data?.[1])) {
    for (const group of data[1]) {
      if (!pos && typeof group?.[0] === 'string') pos = group[0];
      if (Array.isArray(group?.[1])) {
        for (const term of group[1].slice(0, 4)) extras.push(term);
      }
    }
  }
  if (targetLang.startsWith('zh') && !hasChinese(primary)) throw new Error('Invalid zh');
  if (targetLang === 'en' && !hasLatin(primary)) throw new Error('Invalid en');
  return {
    text: primary,
    extras: uniqueClean(extras, primary).slice(0, 4),
    pos
  };
}

async function queryMyMemory(de, targetLang) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(de)}&langpair=${encodeURIComponent(`de|${targetLang}`)}`;
  const data = await fetchJsonWithTimeout(url, 6000);
  const isZh = targetLang.startsWith('zh');
  const valid = s => {
    const t = cleanSpace(s);
    if (!t || isLikelyMojibake(t)) return false;
    if (/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t)) return false;
    return isZh ? hasChinese(t) : hasLatin(t);
  };
  const scored = [];
  const main = cleanSpace(data?.responseData?.translatedText);
  if (valid(main)) scored.push({ t: main, score: 100 });
  for (const m of data?.matches || []) {
    const t = cleanSpace(m?.translation);
    if (!valid(t)) continue;
    const score = (Number(m.match) || 0) * 80 + (Number(m.quality) || 0) * 0.2;
    scored.push({ t, score });
  }
  scored.sort((a, b) => b.score - a.score);
  if (!scored.length) throw new Error('No valid MyMemory result');
  const primary = scored[0].t;
  const extras = uniqueClean(scored.slice(1).map(x => x.t), primary).slice(0, 3);
  return { text: primary, extras, pos: '' };
}

async function queryWiktionaryEn(de) {
  const head = cleanSpace(de).replace(/^(der|die|das|ein|eine)\s+/i, '');
  if (!head || /\s/.test(head)) throw new Error('Single word only');
  const url = `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(head)}`;
  const data = await fetchJsonWithTimeout(url, 4500);
  const entries = data?.de;
  if (!Array.isArray(entries) || !entries.length) throw new Error('No de entry');
  const pos = entries[0]?.partOfSpeech || '';
  const defs = [];
  for (const e of entries) {
    for (const d of e.definitions || []) {
      const stripped = cleanSpace(String(d.definition || '').replace(/<[^>]+>/g, ' ').replace(/\([^)]*\)/g, ' '));
      if (stripped && hasLatin(stripped) && stripped.length < 90) defs.push(stripped);
      if (defs.length >= 3) break;
    }
    if (defs.length >= 3) break;
  }
  if (!defs.length) throw new Error('No clean definition');
  return { text: defs[0], extras: uniqueClean(defs.slice(1), defs[0]).slice(0, 2), pos };
}

function lookupLocalGerman(de) {
  const key = vocabKey(de);
  if (LOCAL_DE_DICT[key]) return { ...LOCAL_DE_DICT[key], provider: 'local' };
  const stripped = key.replace(/^(der|die|das|ein|eine)\s+/i, '');
  if (stripped && LOCAL_DE_DICT[stripped]) return { ...LOCAL_DE_DICT[stripped], provider: 'local' };
  return null;
}

function cacheTranslation(de, result) {
  const key = vocabKey(de);
  if (!key || (!result.en && !result.zh)) return;
  state.vocabCache[key] = {
    en: result.en,
    zh: result.zh,
    enExtra: result.enExtra || [],
    zhExtra: result.zhExtra || [],
    pos: result.pos || '',
    provider: result.provider || 'online',
    cachedAt: Date.now()
  };
  const keys = Object.keys(state.vocabCache);
  if (keys.length > 200) {
    keys
      .sort((a, b) => (state.vocabCache[a].cachedAt || 0) - (state.vocabCache[b].cachedAt || 0))
      .slice(0, keys.length - 200)
      .forEach(k => delete state.vocabCache[k]);
  }
  save();
}

async function translateGermanWord(rawDe, { forceRefresh = false } = {}) {
  const de = cleanSpace(rawDe);
  const key = vocabKey(de);
  if (!de) return null;

  const existing = vocabByText(de);
  if (existing && !forceRefresh) {
    return {
      de: existing.de,
      en: existing.en,
      zh: existing.zh,
      enExtra: existing.enExtra || [],
      zhExtra: existing.zhExtra || [],
      pos: existing.pos || '',
      note: existing.note || '',
      provider: existing.provider || 'saved',
      existingId: existing.id
    };
  }

  const cached = state.vocabCache[key];
  if (!forceRefresh && cached && cached.en && cached.zh) {
    return {
      de,
      en: cached.en,
      zh: cached.zh,
      enExtra: cached.enExtra || [],
      zhExtra: cached.zhExtra || [],
      pos: cached.pos || '',
      note: existing?.note || '',
      provider: cached.provider || 'cache',
      existingId: existing?.id || ''
    };
  }

  const local = lookupLocalGerman(de);

  const fetchLang = async target => {
    try {
      const g = await queryGoogleTranslate(de, target);
      return { ...g, provider: 'google' };
    } catch {
      try {
        const m = await queryMyMemory(de, target);
        return { ...m, provider: 'mymemory' };
      } catch {
        if (target === 'en') {
          try {
            const w = await queryWiktionaryEn(de);
            return { ...w, provider: 'wiktionary' };
          } catch {}
        }
        return null;
      }
    }
  };

  const [enRes, zhRes] = await Promise.all([fetchLang('en'), fetchLang('zh-CN')]);

  const en = enRes?.text || local?.en || '';
  const zh = zhRes?.text || local?.zh || '';
  const enExtra = uniqueClean([...(enRes?.extras || []), ...(local?.en && local.en !== en ? [local.en] : [])], en).slice(0, 4);
  const zhExtra = uniqueClean([...(zhRes?.extras || []), ...(local?.zh && local.zh !== zh ? [local.zh] : [])], zh).slice(0, 4);
  const pos = enRes?.pos || zhRes?.pos || local?.pos || '';
  const providers = [...new Set([enRes?.provider, zhRes?.provider].filter(Boolean))];
  const provider = providers.length ? providers.join('+') : (local ? 'local' : 'manual');

  const result = { de, en, zh, enExtra, zhExtra, pos, note: existing?.note || '', provider, existingId: existing?.id || '' };
  if (en && zh) cacheTranslation(de, result);
  return result;
}

function providerBadgeText(provider) {
  if (!provider || provider === 'manual') return '手动填写';
  if (provider === 'saved') return '已在词本中';
  if (provider === 'local') return '内置词库';
  if (provider === 'cache') return '已缓存 · 双语';
  if (provider.includes('google')) return '自动生成 · 双语词典';
  if (provider.includes('mymemory')) return '自动生成 · 备选词典';
  return '自动生成 · 双语';
}

function saveVocabDraft({ joinGarden = true, clearAfter = true } = {}) {
  const inputVal = cleanSpace($('#vocabInput')?.value || '');
  if (vocabDraft && inputVal && vocabKey(inputVal) !== vocabKey(vocabDraft.de)) {
    handleTranslateSubmit(inputVal);
    toast('检测到你输入了新单词，正在先生成新翻译…');
    return null;
  }
  const de = cleanSpace(vocabDraft?.de || inputVal);
  const en = cleanSpace($('#draftEn')?.value || vocabDraft?.en || '');
  const zh = cleanSpace($('#draftZh')?.value || vocabDraft?.zh || '');
  const note = cleanSpace($('#draftNote')?.value || vocabDraft?.note || '');
  if (!de) {
    toast('请先输入德语单词。');
    return null;
  }
  if (!en && !zh) {
    toast('请先生成或填写英语、中文翻译。');
    return null;
  }

  const existing = vocabByText(de);
  const recycled = vocabRecycleValues().find(x => vocabKey(x.de) === vocabKey(de));
  if (recycled) delete state.vocabRecycleBin[recycled.id];

  const now = Date.now();
  let entry;
  if (existing) {
    const wasInGarden = existing.inGarden !== false;
    entry = {
      ...existing,
      de,
      en,
      zh,
      enExtra: vocabDraft?.enExtra || existing.enExtra || [],
      zhExtra: vocabDraft?.zhExtra || existing.zhExtra || [],
      pos: vocabDraft?.pos || existing.pos || '',
      note,
      inGarden: joinGarden ? true : existing.inGarden,
      due: joinGarden && !wasInGarden ? now : (existing.due || now),
      updatedAt: now
    };
    state.vocabWords[existing.id] = entry;
  } else {
    const id = `vocab_${now}_${Math.random().toString(36).slice(2, 6)}`;
    entry = {
      id,
      de,
      en,
      zh,
      enExtra: vocabDraft?.enExtra || [],
      zhExtra: vocabDraft?.zhExtra || [],
      pos: vocabDraft?.pos || '',
      note,
      provider: vocabDraft?.provider || 'manual',
      inGarden: joinGarden,
      due: now,
      interval: 0,
      ease: 2.5,
      reps: 0,
      reviews: 0,
      createdAt: now,
      updatedAt: now
    };
    state.vocabWords[id] = entry;
    today().words++;
  }

  clearTimeout(vocabAutoTimer);
  if (clearAfter) {
    vocabInputValue = '';
    vocabDraft = null;
    vocabError = '';
  } else {
    vocabDraft = { ...entry, existingId: entry.id };
  }
  save();
  syncDueBadge();
  render();
  toast(
    existing
      ? (joinGarden ? `「${de}」已更新并保持在记忆花园中。` : `「${de}」释义已更新。`)
      : (joinGarden ? `「${de}」已加入记忆花园，随时可以复习！` : `「${de}」已保存到词本。`)
  );
  return entry;
}

function toggleVocabGarden(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  const next = item.inGarden === false;
  item.inGarden = next;
  if (next && !item.due) item.due = Date.now();
  item.updatedAt = Date.now();
  save();
  syncDueBadge();
  render();
  toast(next ? `「${item.de}」已加入记忆花园。` : `「${item.de}」已暂离记忆花园，仍保留在词本中。`);
}

function moveVocabToRecycleBin(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  state.vocabRecycleBin[id] = { ...item, deletedAt: Date.now() };
  delete state.vocabWords[id];
  if (vocabDraft?.existingId === id) vocabDraft.existingId = '';
  save();
  syncDueBadge();
  render();
  toast(`「${item.de}」已移到回收站，可在记忆花园回收站恢复。`);
}

function restoreVocabFromRecycleBin(id) {
  const item = state.vocabRecycleBin[id];
  if (!item) return;
  if (!vocabByText(item.de)) {
    const restored = { ...item };
    delete restored.deletedAt;
    state.vocabWords[id] = restored;
  }
  delete state.vocabRecycleBin[id];
  save();
  syncDueBadge();
  renderRecycleBin();
  toast(`「${item.de}」已恢复到词本与记忆花园。`);
}

function confirmPermanentDeleteVocab(id) {
  const item = state.vocabRecycleBin[id];
  if (!item) return;
  modal(`<div class="delete-confirm"><div class="eyebrow">第一次确认</div><h2>要继续删除这个单词吗？</h2><p class="dialog-note">“${esc(item.de)}”将从回收站进入永久删除流程。</p><div class="actions"><button class="secondary" id="cancelVocabDelete">取消</button><button class="primary danger-action" id="continueVocabDelete">继续删除</button></div></div>`);
  $('#cancelVocabDelete').onclick = renderRecycleBin;
  $('#continueVocabDelete').onclick = () => {
    modal(`<div class="delete-confirm"><div class="eyebrow">第二次确认</div><h2>确认永久删除？</h2><p class="dialog-note">删除后无法恢复 “${esc(item.de)}” 及其记忆进度。</p><div class="actions"><button class="secondary" id="cancelVocabDeleteFinal">返回</button><button class="primary danger-action" id="deleteVocabFinally">确认永久删除</button></div></div>`);
    $('#cancelVocabDeleteFinal').onclick = renderRecycleBin;
    $('#deleteVocabFinally').onclick = () => {
      delete state.vocabRecycleBin[id];
      save();
      syncDueBadge();
      renderRecycleBin();
      toast('单词已永久删除。');
    };
  };
}

function loadVocabIntoEditor(id) {
  const item = state.vocabWords[id];
  if (!item) return;
  vocabInputValue = item.de;
  vocabError = '';
  vocabLoading = false;
  vocabDraft = {
    de: item.de,
    en: item.en,
    zh: item.zh,
    enExtra: item.enExtra || [],
    zhExtra: item.zhExtra || [],
    pos: item.pos || '',
    note: item.note || '',
    provider: 'saved',
    existingId: item.id
  };
  if (page !== 'home') {
    navigate('home');
  } else {
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  setTimeout(() => $('#draftEn')?.focus(), 40);
}

function filteredVocabList() {
  const q = vocabQuery.trim().toLowerCase();
  const now = Date.now();
  return vocabValues()
    .filter(item => {
      if (vocabFilter === 'due') return item.inGarden !== false && (item.due || 0) <= now;
      if (vocabFilter === 'steady') return item.inGarden !== false && (item.reps || 0) >= 2;
      if (vocabFilter === 'garden') return item.inGarden !== false;
      return true;
    })
    .filter(item => !q || `${item.de} ${item.en} ${item.zh} ${item.note || ''}`.toLowerCase().includes(q))
    .sort((a, b) => {
      const aDue = a.inGarden !== false && (a.due || 0) <= now ? 0 : 1;
      const bDue = b.inGarden !== false && (b.due || 0) <= now ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });
}

function renderVocabDraftCard() {
  if (vocabLoading) {
    return `<div class="vocab-result loading"><span class="vocab-spinner" aria-hidden="true"></span><div><strong>正在查询 “${esc(vocabInputValue)}”…</strong><small>同时生成英语和中文翻译，马上就好。</small></div></div>`;
  }
  if (!vocabDraft) {
    return `<div class="vocab-placeholder">
      <div class="vocab-placeholder-copy">
        <strong>输入任意德语单词或短语，按回车即可生成双语翻译</strong>
        <p>支持带冠词输入（如 <code>der Bahnhof</code>）或直接输入动词、形容词；生成的英文和中文释义都可以按需微调后再加入记忆花园。</p>
      </div>
      <div class="vocab-samples">
        <span>试试看：</span>
        ${VOCAB_SAMPLES.map(w => `<button type="button" class="sample-chip" data-sample="${esc(w)}">${esc(w)}</button>`).join('')}
      </div>
    </div>`;
  }
  const existing = vocabDraft.existingId ? state.vocabWords[vocabDraft.existingId] : vocabByText(vocabDraft.de);
  const inGarden = existing && existing.inGarden !== false;
  return `<div class="vocab-result ready">
    <div class="vocab-result-head">
      <div>
        <div class="vocab-word-line">
          <strong class="vocab-headword" lang="de">${esc(vocabDraft.de)}</strong>
          ${vocabDraft.pos ? `<span class="vocab-pos">${esc(posLabel(vocabDraft.pos))}</span>` : ''}
        </div>
        <small class="vocab-source-tag">${esc(providerBadgeText(vocabDraft.provider))}${vocabError ? ` · ${esc(vocabError)}` : ''}</small>
      </div>
      <button type="button" class="secondary vocab-speak-btn" data-say="${esc(vocabDraft.de)}" aria-label="朗读德语单词">🔊 听发音</button>
    </div>
    <div class="vocab-fields">
      <label class="vocab-field">
        <span>English <b>英语翻译</b></span>
        <input id="draftEn" type="text" lang="en" value="${esc(vocabDraft.en || '')}" placeholder="输入或微调英语翻译">
        ${vocabDraft.enExtra?.length ? `<div class="meaning-chips">${vocabDraft.enExtra.map(t => `<button type="button" class="meaning-chip" data-append-target="draftEn" data-append-val="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>` : ''}
      </label>
      <label class="vocab-field">
        <span>中文 <b>汉语释义</b></span>
        <input id="draftZh" type="text" lang="zh-CN" value="${esc(vocabDraft.zh || '')}" placeholder="输入或微调中文翻译">
        ${vocabDraft.zhExtra?.length ? `<div class="meaning-chips">${vocabDraft.zhExtra.map(t => `<button type="button" class="meaning-chip" data-append-target="draftZh" data-append-val="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>` : ''}
      </label>
    </div>
    <label class="vocab-note-field">
      <span>助记笔记 / 例句（可选）</span>
      <input id="draftNote" type="text" value="${esc(vocabDraft.note || '')}" placeholder="例如：Ich warte am Bahnhof. / 词性复数提示…">
    </label>
    <div class="vocab-result-actions">
      <button type="button" class="primary" id="saveVocabGarden">${inGarden ? '✓ 更新词条（已在记忆花园）' : '★ 保存并加入记忆花园'}</button>
      ${inGarden ? `<button type="button" class="secondary" id="reviewDraftNow">立即记忆 →</button>` : `<button type="button" class="secondary" id="saveVocabOnly">仅存词本</button>`}
      <button type="button" class="text-btn" id="retranslateDraft">↻ 重新翻译</button>
      <button type="button" class="text-btn" id="clearDraft">清空</button>
    </div>
  </div>`;
}

function renderVocabHome() {
  const d = today();
  const all = vocabValues();
  const inGarden = gardenVocabValues();
  const dueList = dueVocab();
  const totalDue = due().length + dueFavorites().length + dueList.length;
  const steady = inGarden.filter(x => (x.reps || 0) >= 2).length;
  const shown = filteredVocabList();

  return `<section class="intro">
      <div>
        <div class="eyebrow">WORTBUCH · GERMAN WORD STUDIO</div>
        <h1>输入德语单词，自动生成英中翻译。</h1>
        <p>查词、听标准德语发音，一键同步进记忆花园，用间隔重复把生词真正记住。</p>
      </div>
      <button class="passport-chip" id="goGardenChip">◷ 记忆花园 <b>${totalDue ? `${totalDue} 条待复习 →` : `${inGarden.length} 个单词在花园`}</b></button>
    </section>
    <section class="dashboard vocab-dashboard">
      <article class="panel vocab-studio">
        <div class="panel-title">
          <div>
            <div class="eyebrow">DE → EN · 中文</div>
            <h2>德语生词翻译台</h2>
          </div>
          <span class="pill">自动双语 · 联动花园</span>
        </div>
        <form class="vocab-form" id="vocabForm">
          <input id="vocabInput" type="text" lang="de" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(vocabInputValue)}" placeholder="输入德语单词或短语，如 der Bahnhof、aufstehen…" aria-label="输入德语单词">
          <button type="submit" class="primary" id="vocabTranslateBtn" ${vocabLoading ? 'disabled' : ''}>${vocabLoading ? '翻译中…' : '自动翻译 →'}</button>
        </form>
        <div class="umlaut-bar" aria-label="快速输入德语特殊字母">
          <span>快捷字母</span>
          ${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(ch => `<button type="button" class="umlaut-key" data-insert-char="${ch}">${ch}</button>`).join('')}
          <button type="button" class="text-btn vocab-podcast-shortcut" id="goPodcastQuick">▣ 每日播客 ↗</button>
        </div>
        <div id="vocabResult">${renderVocabDraftCard()}</div>
      </article>
      <div class="right-stack">
        <article class="panel review-card vocab-garden-card">
          <div class="eyebrow">◷ &nbsp; 记忆花园联动</div>
          <h3>${dueList.length ? `有 ${dueList.length} 个德语单词，等你今天复习。` : inGarden.length ? `已为 ${inGarden.length} 个德语单词安排好记忆节奏。` : '把查过的德语词，种进记忆花园。'}</h3>
          <p>每个加入记忆花园的单词都会按 SM-2 间隔重复安排复习，支持「德 → 英/中」与「英/中 → 德」双向回忆。</p>
          <div class="vocab-mini-stats">
            <span><strong>${all.length}</strong>词本收录</span>
            <span><strong>${dueList.length}</strong>待复习</span>
            <span><strong>${steady}</strong>已稳定</span>
          </div>
          <div class="vocab-garden-card-actions">
            <button type="button" class="primary wide" id="startVocabReview" ${inGarden.length ? '' : 'disabled'}>
              <span>${dueList.length ? `开始复习到期单词 · ${dueList.length}` : inGarden.length ? '开始闪卡巩固' : '先在左侧添加第一个单词'}</span>
              <span>→</span>
            </button>
            <button type="button" class="review-link" id="goReview">
              <span>前往记忆花园查看全部进度（共 ${totalDue} 待复习）</span>
              <span>↗</span>
            </button>
          </div>
        </article>
        <article class="panel daily">
          <div class="daily-head"><h2>今天，走一小步</h2><button class="edit-btn" id="editGoal">调整 ↗</button></div>
          <p>每收录一个新德语单词，都会记录到今天的积累里。</p>
          <div class="goal-row"><span class="goal-icon">Aa</span><div><strong>认识新单词</strong><small>查词并收入词本</small></div><b>${d.words}<span> / ${state.goal}</span></b></div>
          <div class="goal-row"><span class="goal-icon">≋</span><div><strong>学会实用句子</strong><small>教材与入门句型</small></div><b>${d.sentences}<span> / ${state.sentenceGoal}</span></b></div>
          <div class="goal-row"><span class="goal-icon">♧</span><div><strong>完成一次生活故事</strong><small>3 回合真实场景对话</small></div><b>${d.expressions}<span> / 1</span></b></div>
        </article>
      </div>
    </section>
    <section class="vocab-bank">
      <div class="section-heading vocab-bank-head">
        <div>
          <h2>我的德语词本 <span>MY VOCABULARY · ${all.length}</span></h2>
        </div>
        <div class="vocab-bank-tools">
          <label class="vocab-search"><span>⌕</span><input id="vocabSearch" type="search" value="${esc(vocabQuery)}" placeholder="搜索德语 / English / 中文" aria-label="搜索已收录单词"></label>
          <div class="vocab-filters" role="tablist" aria-label="筛选单词">
            ${[['all', `全部 ${all.length}`], ['due', `待复习 ${dueList.length}`], ['steady', `已稳定 ${steady}`]].map(([k, label]) => `<button type="button" class="vocab-filter ${vocabFilter === k ? 'active' : ''}" data-vocab-filter="${k}">${label}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="vocab-grid">
        ${shown.length ? shown.map(item => {
          const isDue = item.inGarden !== false && (item.due || 0) <= Date.now();
          return `<article class="panel vocab-card ${isDue ? 'due' : ''}">
            <div class="vocab-card-top">
              <div>
                <strong class="vocab-card-de" lang="de">${esc(item.de)}</strong>
                ${item.pos ? `<span class="vocab-card-pos">${esc(posLabel(item.pos))}</span>` : ''}
              </div>
              <button type="button" class="secondary vocab-card-sound" data-say="${esc(item.de)}" aria-label="朗读 ${esc(item.de)}">🔊</button>
            </div>
            <div class="vocab-card-meanings">
              <div class="vocab-meaning-row" lang="en"><b>EN</b><span>${esc(item.en || '—')}</span></div>
              <div class="vocab-meaning-row"><b>中</b><span>${esc(item.zh || '—')}</span></div>
              ${item.note ? `<p class="vocab-card-note">${esc(item.note)}</p>` : ''}
            </div>
            <div class="vocab-card-meta">
              <span class="vocab-status ${isDue ? 'due' : item.inGarden === false ? 'muted' : ''}">${esc(vocabDueLabel(item))}</span>
              <small>${esc(vocabMasteryLabel(item))}</small>
            </div>
            <div class="vocab-card-actions">
              <button type="button" class="primary" data-vocab-review="${esc(item.id)}">记忆复习</button>
              <button type="button" class="secondary ${item.inGarden !== false ? 'in-garden' : ''}" data-vocab-garden="${esc(item.id)}">${item.inGarden !== false ? '★ 花园中' : '☆ 入花园'}</button>
              <button type="button" class="text-btn" data-vocab-edit="${esc(item.id)}">编辑</button>
              <button type="button" class="text-btn danger-text" data-vocab-trash="${esc(item.id)}">删除</button>
            </div>
          </article>`;
        }).join('') : `<div class="panel vocab-empty">
          <strong>${all.length ? '没有找到匹配的单词' : '你的德语词本还是空的'}</strong>
          <p>${all.length ? '换一个搜索词或切换筛选条件看看。' : '在上方输入你遇到的第一个德语单词，自动生成英语和中文翻译，并加入记忆花园开始记忆。'}</p>
        </div>`}
      </div>
    </section>`;
}

function handleVocabInputChange(rawValue, isComposing = false) {
  vocabInputValue = rawValue;
  clearTimeout(vocabAutoTimer);
  const cleaned = cleanSpace(rawValue);
  if (vocabDraft && vocabKey(cleaned) !== vocabKey(vocabDraft.de)) {
    vocabRequestSeq++;
    vocabLoading = false;
    vocabDraft = null;
    vocabError = '';
    if ($('#vocabResult')) {
      $('#vocabResult').innerHTML = renderVocabDraftCard();
      bindVocabDraft();
    }
    if ($('#vocabTranslateBtn')) {
      $('#vocabTranslateBtn').disabled = false;
      $('#vocabTranslateBtn').textContent = '自动翻译 →';
    }
  }
  if (!isComposing && cleaned.length >= 2 && (!vocabDraft || vocabKey(cleaned) !== vocabKey(vocabDraft.de))) {
    vocabAutoTimer = setTimeout(() => {
      if (page === 'home' && cleanSpace($('#vocabInput')?.value || '') === cleaned) {
        handleTranslateSubmit(cleaned);
      }
    }, 650);
  }
}

async function handleTranslateSubmit(customWord = '', { forceRefresh = false } = {}) {
  clearTimeout(vocabAutoTimer);
  const input = $('#vocabInput');
  const word = cleanSpace(customWord || input?.value || vocabInputValue);
  if (!word) {
    toast('请先输入一个德语单词或短语。');
    input?.focus();
    return;
  }
  vocabInputValue = word;
  vocabDraft = null;
  vocabLoading = true;
  vocabError = '';
  if ($('#vocabResult')) $('#vocabResult').innerHTML = renderVocabDraftCard();
  if ($('#vocabTranslateBtn')) {
    $('#vocabTranslateBtn').disabled = true;
    $('#vocabTranslateBtn').textContent = '翻译中…';
  }
  const reqId = ++vocabRequestSeq;
  try {
    const result = await translateGermanWord(word, { forceRefresh });
    if (reqId !== vocabRequestSeq) return;
    vocabLoading = false;
    vocabDraft = result;
    if (!result.en && !result.zh) {
      vocabError = '当前网络未返回结果，可手动填写翻译后保存';
    } else if (!result.en || !result.zh) {
      vocabError = '部分语种未自动获取到，可直接补充';
    }
  } catch {
    if (reqId !== vocabRequestSeq) return;
    vocabLoading = false;
    vocabDraft = { de: word, en: '', zh: '', enExtra: [], zhExtra: [], pos: '', note: '', provider: 'manual' };
    vocabError = '网络暂时不可用，你可以手动输入翻译后保存';
  }
  if (page === 'home') {
    if ($('#vocabResult')) {
      $('#vocabResult').innerHTML = renderVocabDraftCard();
      bindVocabDraft();
    }
    if ($('#vocabTranslateBtn')) {
      $('#vocabTranslateBtn').disabled = false;
      $('#vocabTranslateBtn').textContent = '自动翻译 →';
    }
  }
}

function bindVocabDraft() {
  bindAudio();
  document.querySelectorAll('[data-sample]').forEach(b => {
    b.onclick = () => {
      vocabInputValue = b.dataset.sample;
      if ($('#vocabInput')) $('#vocabInput').value = vocabInputValue;
      handleTranslateSubmit(vocabInputValue);
    };
  });
  document.querySelectorAll('[data-append-target]').forEach(b => {
    b.onclick = () => {
      const target = $('#' + b.dataset.appendTarget);
      if (!target) return;
      const val = b.dataset.appendVal;
      const cur = cleanSpace(target.value);
      if (!cur) target.value = val;
      else if (!cur.toLowerCase().includes(val.toLowerCase())) target.value = `${cur}; ${val}`;
      if (vocabDraft) {
        if (b.dataset.appendTarget === 'draftEn') vocabDraft.en = target.value;
        if (b.dataset.appendTarget === 'draftZh') vocabDraft.zh = target.value;
      }
      target.focus();
    };
  });
  if ($('#draftEn')) $('#draftEn').oninput = e => { if (vocabDraft) vocabDraft.en = e.target.value; };
  if ($('#draftZh')) $('#draftZh').oninput = e => { if (vocabDraft) vocabDraft.zh = e.target.value; };
  if ($('#draftNote')) $('#draftNote').oninput = e => { if (vocabDraft) vocabDraft.note = e.target.value; };
  if ($('#saveVocabGarden')) $('#saveVocabGarden').onclick = () => saveVocabDraft({ joinGarden: true, clearAfter: true });
  if ($('#saveVocabOnly')) $('#saveVocabOnly').onclick = () => saveVocabDraft({ joinGarden: false, clearAfter: true });
  if ($('#reviewDraftNow')) {
    $('#reviewDraftNow').onclick = () => {
      const entry = saveVocabDraft({ joinGarden: true, clearAfter: false });
      if (entry) showVocabReview(entry.id);
    };
  }
  if ($('#retranslateDraft')) {
    $('#retranslateDraft').onclick = () => {
      const word = cleanSpace($('#vocabInput')?.value || vocabDraft?.de || '');
      if (word) handleTranslateSubmit(word, { forceRefresh: true });
    };
  }
  if ($('#clearDraft')) {
    $('#clearDraft').onclick = () => {
      clearTimeout(vocabAutoTimer);
      vocabRequestSeq++;
      vocabLoading = false;
      vocabInputValue = '';
      vocabDraft = null;
      vocabError = '';
      if ($('#vocabInput')) $('#vocabInput').value = '';
      if ($('#vocabResult')) {
        $('#vocabResult').innerHTML = renderVocabDraftCard();
        bindVocabDraft();
      }
      $('#vocabInput')?.focus();
    };
  }
}

function bindVocabHome() {
  bindAudio();
  bindVocabDraft();
  if ($('#vocabForm')) {
    $('#vocabForm').onsubmit = e => {
      e.preventDefault();
      const word = cleanSpace($('#vocabInput')?.value || vocabInputValue);
      handleTranslateSubmit(word, { forceRefresh: !vocabByText(word) });
    };
  }
  if ($('#vocabInput')) {
    $('#vocabInput').oninput = e => {
      handleVocabInputChange(e.target.value, !!e.isComposing);
    };
  }
  document.querySelectorAll('[data-insert-char]').forEach(b => {
    b.onclick = () => {
      const input = $('#vocabInput');
      if (!input) return;
      const start = input.selectionStart ?? input.value.length;
      const end = input.selectionEnd ?? input.value.length;
      const ch = b.dataset.insertChar;
      input.value = input.value.slice(0, start) + ch + input.value.slice(end);
      input.focus();
      input.setSelectionRange(start + ch.length, start + ch.length);
      handleVocabInputChange(input.value, false);
    };
  });
  if ($('#goGardenChip')) $('#goGardenChip').onclick = () => navigate('review');
  if ($('#goReview')) $('#goReview').onclick = () => navigate('review');
  if ($('#goPodcastQuick')) $('#goPodcastQuick').onclick = () => navigate('gallery');
  if ($('#editGoal')) $('#editGoal').onclick = settings;
  if ($('#startVocabReview')) $('#startVocabReview').onclick = startVocabReviewSession;
  if ($('#vocabSearch')) {
    $('#vocabSearch').oninput = e => {
      vocabQuery = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const el = $('#vocabSearch');
      if (el) {
        el.focus();
        if (pos !== null) el.setSelectionRange(pos, pos);
      }
    };
  }
  document.querySelectorAll('[data-vocab-filter]').forEach(b => {
    b.onclick = () => {
      vocabFilter = b.dataset.vocabFilter;
      render();
    };
  });
  document.querySelectorAll('[data-vocab-review]').forEach(b => {
    b.onclick = () => showVocabReview(b.dataset.vocabReview);
  });
  document.querySelectorAll('[data-vocab-garden]').forEach(b => {
    b.onclick = () => toggleVocabGarden(b.dataset.vocabGarden);
  });
  document.querySelectorAll('[data-vocab-edit]').forEach(b => {
    b.onclick = () => loadVocabIntoEditor(b.dataset.vocabEdit);
  });
  document.querySelectorAll('[data-vocab-trash]').forEach(b => {
    b.onclick = () => moveVocabToRecycleBin(b.dataset.vocabTrash);
  });
}

// Memory Garden integration & SM-2 Flashcard Modal
function startVocabReviewSession() {
  const first = dueVocab()[0] || gardenVocabValues().sort((a, b) => (a.reps || 0) - (b.reps || 0))[0];
  if (!first) {
    toast('记忆花园里还没有你的德语单词，先添加一个吧。');
    return;
  }
  showVocabReview(first.id);
}

function showVocabReview(id, mode = state.vocabReviewMode || 'de-to-bi') {
  const item = state.vocabWords[id];
  if (!item) return;
  if (item.inGarden === false) {
    item.inGarden = true;
    if (!item.due) item.due = Date.now();
    save();
    syncDueBadge();
  }
  state.vocabReviewMode = mode;
  save();

  let revealed = false;
  let enShown = false;
  let zhShown = false;
  const isReverse = mode === 'bi-to-de';

  const renderModal = () => {
    modal(`<div class="vocab-practice">
      <div class="vocab-practice-top">
        <div class="eyebrow">MEMORY GARDEN · 单词记忆</div>
        <div class="mode-switch" role="group" aria-label="记忆方向">
          <button type="button" class="${!isReverse ? 'selected' : ''}" data-vocab-mode="de-to-bi">德 → 英/中</button>
          <button type="button" class="${isReverse ? 'selected' : ''}" data-vocab-mode="bi-to-de">英/中 → 德</button>
        </div>
      </div>
      ${!isReverse ? `
        <div class="vocab-flash-word" lang="de">${esc(item.de)}</div>
        ${item.pos ? `<div class="vocab-flash-pos">${esc(posLabel(item.pos))}</div>` : ''}
        ${favoriteAudioControls(item.de, '')}
        <div class="quest-translations vocab-flash-translations">
          <p lang="en"><b>English</b><span id="vocabFlashEn" class="${revealed || enShown ? '' : 'translation-hidden'}">${revealed || enShown ? esc(item.en || '—') : '翻译已隐藏'}</span><button type="button" class="secondary translation-toggle" id="toggleFlashEn">${revealed || enShown ? '隐藏英文' : '显示英文'}</button></p>
          <p><b>中文</b><span id="vocabFlashZh" class="${revealed || zhShown ? '' : 'translation-hidden'}">${revealed || zhShown ? esc(item.zh || '—') : '翻译已隐藏'}</span><button type="button" class="secondary translation-toggle" id="toggleFlashZh">${revealed || zhShown ? '隐藏中文' : '显示中文'}</button></p>
        </div>
        ${revealed && item.note ? `<div class="vocab-flash-note">笔记：${esc(item.note)}</div>` : ''}
      ` : `
        <div class="vocab-reverse-prompt">
          <div class="vocab-meaning-row" lang="en"><b>English</b><span>${esc(item.en || '—')}</span></div>
          <div class="vocab-meaning-row"><b>中文</b><span>${esc(item.zh || '—')}</span></div>
          ${item.note ? `<small class="vocab-reverse-note">提示：${esc(item.note)}</small>` : ''}
        </div>
        ${!revealed ? `
          <div class="vocab-recall-box">
            <input id="vocabRecallInput" type="text" lang="de" autocomplete="off" autocapitalize="off" placeholder="选填：试着默写这个德语单词…">
            <div id="vocabRecallHint" class="vocab-recall-hint"></div>
          </div>
        ` : `
          <div class="vocab-flash-word revealed" lang="de">${esc(item.de)}</div>
          ${item.pos ? `<div class="vocab-flash-pos">${esc(posLabel(item.pos))}</div>` : ''}
          ${favoriteAudioControls(item.de, '')}
        `}
      `}
      ${!revealed ? `
        <p class="dialog-note">${isReverse ? '先在心里回忆或拼出德语原词，再点击核对答案。' : '先凭声音和德语原词回忆意思，再翻面核对英语与中文翻译。'}</p>
        <button type="button" class="primary wide" id="revealVocabCard"><span>${isReverse ? '核对德语原词与发音' : '翻面查看英语与中文翻译'}</span><span>→</span></button>
      ` : `
        <p class="dialog-note">刚才回忆起来有多轻松？如实选择，记忆花园会自动安排下一次相遇。</p>
        <div class="vocab-grade-actions">
          <button type="button" class="secondary" data-vocab-grade="0">忘记了 · 10 分钟</button>
          <button type="button" class="secondary" data-vocab-grade="3">有点难</button>
          <button type="button" class="primary" data-vocab-grade="4">记住了</button>
          <button type="button" class="secondary" data-vocab-grade="5">很轻松</button>
        </div>
      `}
      <div id="vocabGradeResult" aria-live="polite"></div>
    </div>`);

    bindAudio();
    document.querySelectorAll('[data-vocab-mode]').forEach(b => {
      b.onclick = () => showVocabReview(id, b.dataset.vocabMode);
    });
    if ($('#toggleFlashEn')) {
      $('#toggleFlashEn').onclick = () => {
        enShown = !enShown;
        if (enShown && zhShown) revealed = true;
        renderModal();
      };
    }
    if ($('#toggleFlashZh')) {
      $('#toggleFlashZh').onclick = () => {
        zhShown = !zhShown;
        if (enShown && zhShown) revealed = true;
        renderModal();
      };
    }
    if ($('#vocabRecallInput')) {
      $('#vocabRecallInput').onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          $('#revealVocabCard')?.click();
        }
      };
    }
    if ($('#revealVocabCard')) {
      $('#revealVocabCard').onclick = () => {
        const typed = cleanSpace($('#vocabRecallInput')?.value || '');
        revealed = true;
        enShown = true;
        zhShown = true;
        renderModal();
        if (isReverse && typed) {
          const exact = vocabKey(typed) === vocabKey(item.de);
          const strippedMatch = vocabKey(typed) === vocabKey(item.de.replace(/^(der|die|das)\s+/i, ''));
          const banner = exact
            ? `<div class="feedback"><strong>✓ 拼写完全正确！</strong><p>你的输入：${esc(typed)}</p></div>`
            : strippedMatch
              ? `<div class="feedback"><strong>✓ 词干拼对了，记得留意冠词</strong><p>你的输入：${esc(typed)} · 完整词条：${esc(item.de)}</p></div>`
              : `<div class="feedback warn"><strong>再核对一下拼写</strong><p>你的输入：${esc(typed)} · 正确写法：${esc(item.de)}</p></div>`;
          $('#vocabGradeResult').innerHTML = banner;
        }
      };
    }
    document.querySelectorAll('[data-vocab-grade]').forEach(b => {
      b.onclick = () => gradeVocabWord(id, +b.dataset.vocabGrade);
    });
  };

  renderModal();
}

function gradeVocabWord(id, q) {
  const item = state.vocabWords[id];
  if (!item) return;
  const scheduled = schedule(item, q);
  state.vocabWords[id] = {
    ...item,
    ...scheduled,
    reviews: (item.reviews || 0) + 1,
    updatedAt: Date.now()
  };
  save();
  syncDueBadge();
  render();

  const updated = state.vocabWords[id];
  const remainingDue = dueVocab().filter(x => x.id !== id);
  const nextDue = remainingDue[0];
  const nextAny = gardenVocabValues().filter(x => x.id !== id).sort((a, b) => (a.due || 0) - (b.due || 0))[0];
  const next = nextDue || nextAny;

  document.querySelectorAll('[data-vocab-grade]').forEach(b => (b.disabled = true));
  $('#vocabGradeResult').innerHTML = `<div class="feedback">
    <strong>✓ 已更新记忆曲线</strong>
    <p>下次复习：${esc(vocabDueLabel(updated))} · 连续记住 ${updated.reps} 次${remainingDue.length ? ` · 还有 ${remainingDue.length} 个到期单词` : ' · 到期单词已全部照顾好'}</p>
  </div>
  <div class="quest-result-actions">
    <button type="button" class="secondary" id="closeVocabPractice">完成返回</button>
    ${next ? `<button type="button" class="primary" id="nextVocabPractice">${nextDue ? '下一个到期单词' : '继续巩固下一个'} →</button>` : `<button type="button" class="primary" id="addMoreVocab">去添加新单词 →</button>`}
  </div>`;

  $('#closeVocabPractice').onclick = () => {
    $('#lesson').close();
    render();
  };
  if ($('#nextVocabPractice')) $('#nextVocabPractice').onclick = () => showVocabReview(next.id, state.vocabReviewMode);
  if ($('#addMoreVocab')) {
    $('#addMoreVocab').onclick = () => {
      $('#lesson').close();
      navigate('home');
      setTimeout(() => $('#vocabInput')?.focus(), 60);
    };
  }
}

function renderVocabGarden() {
  const items = gardenVocabValues().sort((a, b) => {
    const aDue = (a.due || 0) <= Date.now() ? 0 : 1;
    const bDue = (b.due || 0) <= Date.now() ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    return (a.due || 0) - (b.due || 0);
  });
  const dueCount = dueVocab().length;
  const steady = items.filter(x => (x.reps || 0) >= 2).length;
  const binCount = recycleValues().length + vocabRecycleValues().length;

  return `<section class="vocab-garden">
    <div class="favorite-garden-head">
      <div>
        <div class="eyebrow">WORD STUDIO · 词本联动</div>
        <h2>我的德语单词</h2>
        <p>在「我的词本」查过的德语单词会自动同步到这里，按间隔重复帮助你长久记住。</p>
      </div>
      <div class="favorite-garden-head-actions">
        <button type="button" class="secondary" id="addVocabFromGarden">+ 添加新单词</button>
        <button type="button" class="secondary" id="openVocabRecycleBin">回收站 ${binCount}</button>
        <button type="button" class="primary" id="startGardenVocabReview" ${items.length ? '' : 'disabled'}>${dueCount ? `复习到期单词 · ${dueCount}` : '开始单词记忆'} →</button>
      </div>
    </div>
    <div class="favorite-stats">
      <span><strong>${items.length}</strong> 花园词条</span>
      <span><strong>${dueCount}</strong> 今日待复习</span>
      <span><strong>${steady}</strong> 已稳定两轮</span>
    </div>
    <div class="favorite-list">
      ${items.length ? items.map(item => {
        const isDue = (item.due || 0) <= Date.now();
        return `<article class="favorite-item vocab-garden-item ${isDue ? 'due' : ''}">
          <span class="favorite-star saved" aria-hidden="true">✦</span>
          <div class="favorite-item-copy">
            <strong lang="de">${esc(item.de)}</strong>
            <div class="vocab-garden-bi">
              <span lang="en"><b>EN</b> ${esc(item.en || '—')}</span>
              <span><b>中</b> ${esc(item.zh || '—')}</span>
            </div>
            <small>${esc(vocabDueLabel(item))} · ${esc(vocabMasteryLabel(item))}${item.note ? ` · ${esc(item.note)}` : ''}</small>
          </div>
          <div class="favorite-item-actions">
            <button type="button" class="secondary" data-say="${esc(item.de)}" aria-label="朗读 ${esc(item.de)}">🔊</button>
            <button type="button" class="primary" data-garden-vocab-review="${esc(item.id)}">记忆</button>
            <button type="button" class="secondary favorite-trash" data-garden-vocab-trash="${esc(item.id)}">移到回收站</button>
          </div>
        </article>`;
      }).join('') : `<div class="favorite-empty">
        <span>✦</span>
        <strong>还没有加入记忆花园的德语单词</strong>
        <p>去「我的词本」输入德语单词，自动生成英语和中文翻译后即可一键加入这里。</p>
        <button type="button" class="secondary" id="emptyGoVocab">去添加第一个单词 →</button>
      </div>`}
    </div>
  </section>`;
}

function bindVocabGarden() {
  bindAudio();
  if ($('#addVocabFromGarden')) {
    $('#addVocabFromGarden').onclick = () => {
      navigate('home');
      setTimeout(() => $('#vocabInput')?.focus(), 60);
    };
  }
  if ($('#emptyGoVocab')) {
    $('#emptyGoVocab').onclick = () => {
      navigate('home');
      setTimeout(() => $('#vocabInput')?.focus(), 60);
    };
  }
  if ($('#openVocabRecycleBin')) $('#openVocabRecycleBin').onclick = renderRecycleBin;
  if ($('#startGardenVocabReview')) $('#startGardenVocabReview').onclick = startVocabReviewSession;
  document.querySelectorAll('[data-garden-vocab-review]').forEach(b => {
    b.onclick = () => showVocabReview(b.dataset.gardenVocabReview);
  });
  document.querySelectorAll('[data-garden-vocab-trash]').forEach(b => {
    b.onclick = () => moveVocabToRecycleBin(b.dataset.gardenVocabTrash);
  });
}

// Enhance Recycle Bin to show both deleted vocab words and deleted textbook favorites.
const booksRenderRecycleBin = renderRecycleBin;
renderRecycleBin = function () {
  const favItems = recycleValues();
  const vocItems = vocabRecycleValues();
  modal(`<div class="recycle-bin">
    <button class="back-transcript" id="closeRecycleBin">← 返回记忆花园</button>
    <div class="eyebrow">RECYCLE BIN</div>
    <h2>记忆回收站</h2>
    <p class="dialog-note">移入回收站的德语单词与教材收藏都可以恢复。彻底删除前会进行两次确认，删除后无法恢复。</p>
    ${vocItems.length ? `<div class="recycle-group-title">德语词本（${vocItems.length}）</div><div class="recycle-list">${vocItems.map(item => `<article class="favorite-item">
      <div class="favorite-item-copy"><strong lang="de">${esc(item.de)}</strong><small>${esc(item.en || '—')} · ${esc(item.zh || '—')}</small></div>
      <div class="favorite-item-actions"><button class="secondary" data-vbin-restore="${esc(item.id)}">恢复</button><button class="secondary danger-action" data-vbin-delete="${esc(item.id)}">彻底删除</button></div>
    </article>`).join('')}</div>` : ''}
    ${favItems.length ? `<div class="recycle-group-title">教材收藏（${favItems.length}）</div><div class="recycle-list">${favItems.map(item => `<article class="favorite-item">
      <div class="favorite-item-copy"><strong lang="de">${esc(item.text)}</strong><small>${esc(item.section)} · Kapitel ${esc(item.chapter)} · ${favoriteDueLabel(item)}</small></div>
      <div class="favorite-item-actions"><button class="secondary" data-bin-restore="${esc(item.id)}">恢复</button><button class="secondary danger-action" data-bin-delete="${esc(item.id)}">彻底删除</button></div>
    </article>`).join('')}</div>` : ''}
    ${!vocItems.length && !favItems.length ? '<div class="recycle-list"><div class="favorite-empty"><span>✓</span><strong>回收站是空的</strong><p>暂时没有待处理的词条。</p></div></div>' : ''}
  </div>`);
  bindRecycleBin();
  document.querySelectorAll('[data-vbin-restore]').forEach(b => (b.onclick = () => restoreVocabFromRecycleBin(b.dataset.vbinRestore)));
  document.querySelectorAll('[data-vbin-delete]').forEach(b => (b.onclick = () => confirmPermanentDeleteVocab(b.dataset.vbinDelete)));
};

// Keep due badge unified across starter cards, textbook favorites, and custom German words.
syncDueBadge = function () {
  if ($('#dueBadge')) {
    $('#dueBadge').textContent = due().length + dueFavorites().length + dueVocab().length;
  }
};

// Chain render cleanly after books.js
const booksRender = render;
render = function () {
  if (page === 'home') {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.page === 'home'));
    $('#pageLabel').textContent = '我的词本';
    $('#app').innerHTML = renderVocabHome();
    syncDueBadge();
    bindVocabHome();
    return;
  }
  booksRender();
  syncDueBadge();
  if (page === 'review') {
    const starterMemory = Object.values(state.memory || {});
    const favList = favoriteValues();
    const vocList = gardenVocabValues();
    const totalSown = starterMemory.length + favList.length + vocList.length;
    const totalDue = due().length + dueFavorites().length + dueVocab().length;
    const totalSteady =
      starterMemory.filter(m => (m.reps || 0) >= 2).length +
      favList.filter(m => (m.reps || 0) >= 2).length +
      vocList.filter(m => (m.reps || 0) >= 2).length;

    const statNodes = document.querySelectorAll('#app > .stats .stat strong');
    if (statNodes.length >= 3) {
      statNodes[0].textContent = totalSown;
      statNodes[1].textContent = totalDue;
      statNodes[2].textContent = totalSteady;
    }
    const reviewBtn = $('#reviewNow');
    if (reviewBtn) {
      reviewBtn.textContent = `复习到期内容 · ${totalDue}`;
      reviewBtn.disabled = totalDue === 0;
      reviewBtn.onclick = () => {
        if (dueVocab().length) {
          showVocabReview(dueVocab()[0].id);
        } else if (dueFavorites().length) {
          showFavoritePractice(dueFavorites()[0].id);
        } else if (due().length) {
          startReview();
        } else {
          toast('暂时没有到期的内容。');
        }
      };
    }
    const statsEl = $('#app > .stats');
    if (statsEl) {
      statsEl.insertAdjacentHTML('afterend', renderVocabGarden());
      bindVocabGarden();
    }
    const starterList = $('#app > .memory-list');
    if (starterList && !Object.keys(state.memory || {}).length && (vocList.length || favList.length)) {
      starterList.classList.add('memory-list-compact');
    }
    const binBtn = $('#openRecycleBin');
    if (binBtn) {
      binBtn.textContent = `回收站 ${recycleValues().length + vocabRecycleValues().length}`;
    }
  }
};

// Update nav label & run initial render
const homeNavSpan = document.querySelector('[data-page="home"] span');
if (homeNavSpan) homeNavSpan.textContent = '我的词本';
render();
