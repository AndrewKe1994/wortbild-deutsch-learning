// Memory Garden Immersive Drill Studio: Choice, Single-Card Focus Dictation & Continuous List Worksheet.
state.gardenDrillPrefs = {
  markWrongUnfamiliar: true,
  autoPlayAudio: true,
  choiceDirection: 'de-to-zh',
  requireArticle: false,
  showEnHint: true,
  ...(state.gardenDrillPrefs || {})
};

const GD_POOL_LABELS = {
  garden: '全部花园词',
  due: '今日待复习',
  unfamiliar: '未稳定生词',
  builtin: '高频精选词库'
};

const GD_MODE_LABELS = {
  choice: '选择题',
  focus: '单卡沉浸默写',
  list: '列表连续默写'
};

const GD_POS_SHORT = {
  noun: 'N.',
  verb: 'V.',
  adjective: 'ADJ.',
  adverb: 'ADV.',
  phrase: 'PHR.',
  preposition: 'PREP.',
  conjunction: 'CONJ.',
  pronoun: 'PRON.',
  interjection: 'INTERJ.',
  article: 'ART.'
};

let gardenDrillSelectedPool = '';
let gardenDrillSession = null;
let gardenDrillTimer = 0;

function clearGardenDrillTimer() {
  if (gardenDrillTimer) {
    clearTimeout(gardenDrillTimer);
    gardenDrillTimer = 0;
  }
}

function saveGardenDrillPrefs() {
  save();
}

function formatPosShort(pos, meta = '') {
  const p = String(pos || '').trim().toLowerCase();
  if (GD_POS_SHORT[p]) return GD_POS_SHORT[p];
  const m = String(meta || '').trim().toLowerCase();
  if (/^v\./.test(m)) return 'V.';
  if (/^adj\./.test(m)) return 'ADJ.';
  if (/^adv\./.test(m)) return 'ADV.';
  if (/^[mfn]\./.test(m)) return 'N.';
  return p ? p.toUpperCase().slice(0, 5) : '';
}

function streakPraise(streak) {
  if (streak >= 7) return '巅峰状态 · 继续保持';
  if (streak >= 4) return '渐入佳境 · 乘胜追击';
  if (streak >= 2) return '节奏渐起 · 继续保持';
  if (streak >= 1) return '答对了 · 好的开始';
  return '';
}

function gdShuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function gdCleanZh(s) {
  return String(s || '')
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .split(/[；;]/)
    .map(x => x.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join('；');
}

function buildDrillWord(item, source = 'vocab') {
  if (!item) return null;
  if (source === 'builtin') {
    const senses = Array.isArray(item.senses) ? item.senses : [];
    const zh = senses.map(s => gdCleanZh(Array.isArray(s) ? s[1] : s?.zh)).filter(Boolean).slice(0, 1).join('；');
    const en = senses.map(s => String(Array.isArray(s) ? s[0] : s?.en || '').split(';')[0].trim()).filter(Boolean).slice(0, 1).join('; ');
    return {
      id: `builtin:${item.lemma}`,
      source: 'builtin',
      de: String(item.lemma || '').trim(),
      zh: zh || '',
      en: en || '',
      posShort: formatPosShort(item.pos, item.meta),
      meta: item.meta || '',
      note: item.note || ''
    };
  }
  const senses = typeof getVocabSenses === 'function' ? getVocabSenses(item) : [];
  const zh = senses.map(s => gdCleanZh(s.zh)).filter(Boolean).slice(0, 2).join('；');
  const en = senses.map(s => String(s.en || '').split(';')[0].trim()).filter(Boolean).slice(0, 2).join('; ');
  return {
    id: item.id,
    source: 'vocab',
    de: String(item.de || '').trim(),
    zh: zh || String(item.zh || '').trim(),
    en: en || String(item.en || '').trim(),
    posShort: formatPosShort(item.pos, item.meta),
    meta: item.meta || '',
    note: item.note || ''
  };
}

function getAllBuiltinDrillWords() {
  if (typeof LOCAL_DE_DICT !== 'object' || !LOCAL_DE_DICT) return [];
  return Object.values(LOCAL_DE_DICT)
    .filter(e => e && e.lemma && Array.isArray(e.senses) && e.senses.length)
    .map(e => buildDrillWord(e, 'builtin'))
    .filter(w => w && w.de && w.zh);
}

function getDrillPoolCounts() {
  const garden = typeof gardenVocabValues === 'function' ? gardenVocabValues() : [];
  const dueList = typeof dueVocab === 'function' ? dueVocab() : [];
  const unfamiliar = garden.filter(x => (x.reps || 0) < 2);
  const builtinLen = Math.min(30, getAllBuiltinDrillWords().length);
  return {
    garden: garden.length,
    due: dueList.length,
    unfamiliar: unfamiliar.length,
    builtin: builtinLen
  };
}

function getDrillPoolWords(poolKey, limit = 30) {
  const garden = typeof gardenVocabValues === 'function' ? gardenVocabValues() : [];
  const dueList = typeof dueVocab === 'function' ? dueVocab() : [];
  if (poolKey === 'due') {
    return dueList.map(x => buildDrillWord(x, 'vocab')).filter(w => w && w.de && w.zh).slice(0, limit);
  }
  if (poolKey === 'unfamiliar') {
    return gdShuffle(garden.filter(x => (x.reps || 0) < 2))
      .map(x => buildDrillWord(x, 'vocab'))
      .filter(w => w && w.de && w.zh)
      .slice(0, limit);
  }
  if (poolKey === 'builtin') {
    return gdShuffle(getAllBuiltinDrillWords()).slice(0, limit);
  }
  const sorted = [...garden].sort((a, b) => {
    const aDue = (a.due || 0) <= Date.now() ? 0 : 1;
    const bDue = (b.due || 0) <= Date.now() ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
  return sorted.map(x => buildDrillWord(x, 'vocab')).filter(w => w && w.de && w.zh).slice(0, limit);
}

function activeGardenDrillPoolKey() {
  const counts = getDrillPoolCounts();
  if (gardenDrillSelectedPool && GD_POOL_LABELS[gardenDrillSelectedPool]) return gardenDrillSelectedPool;
  if (counts.due > 0) return 'due';
  if (counts.garden > 0) return 'garden';
  return 'builtin';
}

function gdStripArticle(text) {
  return String(text || '').trim().replace(/^(der|die|das|ein|eine|einen)\s+/i, '').trim();
}

function gdNormalizeSimple(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function matchGermanDictation(typed, targetDe, requireArticle = false) {
  const raw = String(typed || '').trim().replace(/\s+/g, ' ');
  if (!raw) return { ok: false, reason: 'empty' };
  const typedLow = gdNormalizeSimple(raw);
  const typedFold = typeof normalizeGerman === 'function' ? normalizeGerman(raw) : typedLow;

  const candidates = String(targetDe || '')
    .split('/')
    .map(x => x.trim())
    .filter(Boolean);

  for (const cand of candidates) {
    const candLow = gdNormalizeSimple(cand);
    const bareLow = gdNormalizeSimple(gdStripArticle(cand));
    if (typedLow === candLow) {
      return { ok: true, omittedArticle: false, matched: cand };
    }
    if (!requireArticle && bareLow && typedLow === bareLow) {
      return { ok: true, omittedArticle: candLow !== bareLow, matched: cand };
    }
  }

  for (const cand of candidates) {
    const candFold = typeof normalizeGerman === 'function' ? normalizeGerman(cand) : gdNormalizeSimple(cand);
    const bareFold = typeof normalizeGerman === 'function' ? normalizeGerman(gdStripArticle(cand)) : gdNormalizeSimple(gdStripArticle(cand));
    if (typedFold === candFold || (!requireArticle && bareFold && typedFold === bareFold)) {
      return { ok: false, reason: 'umlaut', hint: '拼写接近，请留意德语变音字母（ä / ö / ü / ß）' };
    }
  }

  return { ok: false, reason: 'wrong' };
}

function buildDistractors(target, poolWords, count = 3) {
  const seenDe = new Set([gdNormalizeSimple(target.de)]);
  const seenZh = new Set([gdNormalizeSimple(target.zh.split(/[；;]/)[0] || target.zh)]);
  const fallbackPool = [
    ...gdShuffle(poolWords || []),
    ...gdShuffle((typeof gardenVocabValues === 'function' ? gardenVocabValues() : []).map(x => buildDrillWord(x, 'vocab'))),
    ...gdShuffle(getAllBuiltinDrillWords())
  ];
  const out = [];
  for (const cand of fallbackPool) {
    if (!cand || !cand.de || !cand.zh) continue;
    const dk = gdNormalizeSimple(cand.de);
    const zk = gdNormalizeSimple(cand.zh.split(/[；;]/)[0] || cand.zh);
    if (seenDe.has(dk) || seenZh.has(zk)) continue;
    seenDe.add(dk);
    seenZh.add(zk);
    out.push(cand);
    if (out.length >= count) break;
  }
  return out;
}

function prepareChoiceOptions(itemState, poolWords) {
  if (!itemState.options || itemState.options.length < 2) {
    const dist = buildDistractors(itemState.word, poolWords, 3);
    itemState.options = gdShuffle([itemState.word, ...dist]);
  }
  return itemState.options;
}

function recordDrillGrade(session, itemState, isCorrect, { peeked = false } = {}) {
  if (!session || !itemState || itemState.graded) return false;
  itemState.graded = true;
  itemState.firstCorrect = !!isCorrect;
  session.attempted++;
  if (isCorrect) {
    session.correct++;
    session.streak++;
    session.bestStreak = Math.max(session.bestStreak, session.streak);
  } else {
    session.streak = 0;
  }

  if (itemState.word.source === 'vocab' && state.vocabWords?.[itemState.word.id]) {
    const orig = state.vocabWords[itemState.word.id];
    if (!isCorrect && state.gardenDrillPrefs.markWrongUnfamiliar) {
      state.vocabWords[itemState.word.id] = {
        ...orig,
        ...schedule(orig, 0),
        reviews: (orig.reviews || 0) + 1,
        updatedAt: Date.now()
      };
      session.markedUnfamiliarCount++;
      save();
      if (typeof syncDueBadge === 'function') syncDueBadge();
    } else if (isCorrect && !peeked) {
      state.vocabWords[itemState.word.id] = {
        ...orig,
        ...schedule(orig, 4),
        reviews: (orig.reviews || 0) + 1,
        updatedAt: Date.now()
      };
      save();
      if (typeof syncDueBadge === 'function') syncDueBadge();
    }
  }
  return true;
}

function launchGardenDrill(mode, poolKey = activeGardenDrillPoolKey(), customWords = null) {
  clearGardenDrillTimer();
  const words = Array.isArray(customWords) ? customWords : getDrillPoolWords(poolKey, 30);
  if (!words.length) {
    toast('当前词池还是空的，先去「我的词本」添加单词或切换到「高频精选词库」。');
    return;
  }
  const items = words.map(w => ({
    word: w,
    graded: false,
    firstCorrect: null,
    solvedNow: false,
    status: 'pending', // pending | correct | wrong
    typed: '',
    peeked: false,
    lastPraise: '',
    correctionHint: '',
    pickedId: null,
    options: null
  }));
  gardenDrillSession = {
    mode,
    poolKey,
    poolLabel: customWords ? '错词巩固' : (GD_POOL_LABELS[poolKey] || '练习词池'),
    items,
    cursor: 0,
    attempted: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    markedUnfamiliarCount: 0,
    summary: false
  };
  if (mode === 'choice') {
    prepareChoiceOptions(items[0], words);
  }
  render();
  if (state.gardenDrillPrefs.autoPlayAudio && mode !== 'list' && typeof speak === 'function') {
    if (mode === 'focus' || state.gardenDrillPrefs.choiceDirection === 'de-to-zh') {
      speak(items[0].word.de);
    }
  }
}

function finishGardenDrill() {
  clearGardenDrillTimer();
  if (!gardenDrillSession) return;
  gardenDrillSession.summary = true;
  render();
}

function exitGardenDrill() {
  clearGardenDrillTimer();
  gardenDrillSession = null;
  if (typeof stopAudio === 'function') stopAudio();
  render();
}

function drillAccuracy(session) {
  if (!session || !session.attempted) return 0;
  return Math.round((session.correct / session.attempted) * 100);
}

function renderGardenDrillLauncher() {
  const counts = getDrillPoolCounts();
  const poolKey = activeGardenDrillPoolKey();
  const activeCount = counts[poolKey] || 0;
  return `<section class="gd-studio" aria-label="沉浸刷题与手写默写">
    <div class="gd-studio-head">
      <div>
        <div class="eyebrow">ACTIVE RECALL · 选择题 &amp; 沉浸默写</div>
        <h2>沉浸刷题与手写默写</h2>
        <p>借鉴沉浸背词体验：支持四选一、单卡手写/输入默写（适配 iPad 手写笔）与整页列表连续默写，答错自动标为不认识并同步 SM-2 曲线。</p>
      </div>
    </div>
    <div class="gd-pool-bar" role="group" aria-label="选择练习词池">
      ${[
        ['due', counts.due],
        ['unfamiliar', counts.unfamiliar],
        ['garden', counts.garden],
        ['builtin', counts.builtin]
      ].map(([k, n]) => `<button type="button" class="gd-pool-pill ${poolKey === k ? 'active' : ''}" data-gd-pool="${k}">${esc(GD_POOL_LABELS[k])} <b>${n}</b></button>`).join('')}
    </div>
    <div class="gd-mode-grid">
      <button type="button" class="gd-mode-card" data-gd-launch="choice" ${activeCount ? '' : 'disabled'}>
        <span class="gd-mode-icon">⊞</span>
        <strong>选择题四选一</strong>
        <small>支持「看词选义 / 看义选词」双向切换、自动朗读、数字键 1–4 秒选，答错自动回炉。</small>
        <span class="gd-mode-cta">${activeCount ? `开始练习（${activeCount} 词）→` : '请先切换有词的词池'}</span>
      </button>
      <button type="button" class="gd-mode-card" data-gd-launch="focus" ${activeCount ? '' : 'disabled'}>
        <span class="gd-mode-icon">✎</span>
        <strong>单卡沉浸默写</strong>
        <small>极简大号下划线书写区（支持 Apple Pencil 手写转写与键盘），连击鼓励 + 底部播控栏。</small>
        <span class="gd-mode-cta">${activeCount ? `开始默写（${activeCount} 词）→` : '请先切换有词的词池'}</span>
      </button>
      <button type="button" class="gd-mode-card" data-gd-launch="list" ${activeCount ? '' : 'disabled'}>
        <span class="gd-mode-icon">☰</span>
        <strong>列表连续默写</strong>
        <small>一整页默写纸，答对整张变绿「巅峰状态 · 继续保持」，自动跳到下一题连续书写。</small>
        <span class="gd-mode-cta">${activeCount ? `打开默写纸（${activeCount} 词）→` : '请先切换有词的词池'}</span>
      </button>
    </div>
  </section>`;
}

function bindGardenDrillLauncher() {
  document.querySelectorAll('[data-gd-pool]').forEach(btn => {
    btn.onclick = () => {
      gardenDrillSelectedPool = btn.dataset.gdPool;
      render();
    };
  });
  document.querySelectorAll('[data-gd-launch]').forEach(btn => {
    btn.onclick = () => launchGardenDrill(btn.dataset.gdLaunch, activeGardenDrillPoolKey());
  });
}

function renderDrillTopbar(session) {
  const isList = session.mode === 'list';
  const doneCount = isList
    ? session.items.filter(x => x.status === 'correct').length
    : Math.min(session.items.length, session.attempted);
  const progressPct = session.items.length ? Math.round((doneCount / session.items.length) * 100) : 0;
  const prefs = state.gardenDrillPrefs;
  const dirHtml = session.mode === 'choice'
    ? `<div class="gd-dir-tabs" role="tablist" aria-label="出题方向">
        <button type="button" class="gd-dir-tab ${prefs.choiceDirection === 'zh-to-de' ? 'active' : ''}" data-gd-dir="zh-to-de">看释义选单词</button>
        <button type="button" class="gd-dir-tab ${prefs.choiceDirection === 'de-to-zh' ? 'active' : ''}" data-gd-dir="de-to-zh">看单词选翻译</button>
      </div>`
    : `<div class="gd-dir-tabs">
        <span class="gd-dir-tab active">${session.mode === 'focus' ? '单卡手写/输入默写' : '整页连续默写'}</span>
      </div>`;

  return `<header class="gd-topbar ${isList ? 'is-sticky' : ''}">
    <div class="gd-topbar-row">
      <div class="gd-topbar-left">
        <button type="button" class="gd-back-btn" id="gdExitBtn">← 返回</button>
        <div class="gd-title-block">
          <strong>${esc(GD_MODE_LABELS[session.mode] || '练习')}</strong>
          <small>${esc(session.poolLabel)} · 共 ${session.items.length} 词</small>
        </div>
      </div>
      <div class="gd-topbar-right">
        <span class="gd-acc-pill" id="gdAccPill">正确率 ${drillAccuracy(session)}%</span>
        <button type="button" class="gd-end-btn" id="gdFinishBtn">结束练习</button>
      </div>
    </div>
    <div class="gd-progress-wrap">
      <span>答题进度</span>
      <div class="gd-progress-track"><i id="gdProgressFill" style="width:${progressPct}%"></i></div>
      <span id="gdProgressNum">${isList ? `${doneCount} / ${session.items.length}` : `${session.cursor + 1} / ${session.items.length}`}</span>
    </div>
    <div class="gd-controls-strip">
      ${dirHtml}
      <div class="gd-toggles">
        <label class="gd-switch"><input type="checkbox" id="gdToggleMarkWrong" ${prefs.markWrongUnfamiliar ? 'checked' : ''}><span>答错标记为不认识</span></label>
        <label class="gd-switch"><input type="checkbox" id="gdToggleAutoAudio" ${prefs.autoPlayAudio ? 'checked' : ''}><span>自动播放音频</span></label>
        ${session.mode !== 'choice' ? `<label class="gd-switch"><input type="checkbox" id="gdToggleReqArticle" ${prefs.requireArticle ? 'checked' : ''}><span>需写冠词</span></label>` : ''}
      </div>
    </div>
  </header>`;
}

function renderChoiceStage(session) {
  const item = session.items[session.cursor];
  if (!item) return '';
  const allWords = session.items.map(x => x.word);
  const options = prepareChoiceOptions(item, allWords);
  const dir = state.gardenDrillPrefs.choiceDirection;
  const isDeToZh = dir === 'de-to-zh';
  const answered = item.pickedId !== null;
  const wasCorrect = answered && item.pickedId === item.word.id;

  return `<section class="gd-choice-stage">
    <div class="gd-choice-prompt">
      <div class="gd-choice-prompt-copy">
        <div class="gd-choice-hint">${isDeToZh ? '请选择正确的中文翻译' : '请选择对应的德语单词'}</div>
        <div class="gd-choice-stem ${isDeToZh ? '' : 'is-zh'}" lang="${isDeToZh ? 'de' : 'zh-CN'}">${esc(isDeToZh ? item.word.de : item.word.zh)}</div>
        <div class="gd-choice-sub">
          ${item.word.posShort ? `<span class="gd-pos-tag">${esc(item.word.posShort)}</span>` : ''}
          ${!isDeToZh && state.gardenDrillPrefs.showEnHint && item.word.en ? `<span>${esc(item.word.en)}</span>` : ''}
          ${isDeToZh && item.word.meta ? `<span>${esc(item.word.meta)}</span>` : ''}
        </div>
      </div>
      <button type="button" class="gd-round-sound" id="gdSpeakCurrent" aria-label="朗读 ${esc(item.word.de)}">🔊</button>
    </div>
    <div class="gd-choice-grid">
      ${options.map((opt, idx) => {
        const isTarget = opt.id === item.word.id;
        const isPicked = opt.id === item.pickedId;
        let cls = 'gd-choice-opt';
        let mark = '';
        if (answered) {
          if (isTarget) { cls += ' is-correct'; mark = '✓'; }
          else if (isPicked) { cls += ' is-wrong'; mark = '×'; }
        }
        const label = isDeToZh ? opt.zh : opt.de;
        return `<button type="button" class="${cls}" data-gd-opt="${esc(opt.id)}" ${answered ? 'disabled' : ''}>
          <span class="gd-opt-idx">${idx + 1}</span>
          <span class="gd-opt-text" lang="${isDeToZh ? 'zh-CN' : 'de'}">${esc(label)}</span>
          <span class="gd-opt-radio">${mark}</span>
        </button>`;
      }).join('')}
    </div>
    ${answered ? `<div class="gd-choice-feedback ${wasCorrect ? 'ok' : 'err'}">
      <div>
        <strong>${wasCorrect ? `✓ ${esc(streakPraise(session.streak) || '答对了！')}` : `× 正确答案：${esc(item.word.de)} — ${esc(item.word.zh)}`}</strong>
        <span>${!wasCorrect && item.word.source === 'vocab' && state.gardenDrillPrefs.markWrongUnfamiliar ? '已标记为不认识，将在 10 分钟后安排回炉复习。' : (item.word.en ? `English: ${esc(item.word.en)}` : '')}</span>
      </div>
      <button type="button" class="primary" id="gdNextBtn">${session.cursor + 1 < session.items.length ? '下一题 →' : '查看结算 →'}</button>
    </div>` : ''}
  </section>`;
}

function renderFocusStage(session) {
  const item = session.items[session.cursor];
  if (!item) return '';
  const praise = item.status === 'correct'
    ? `✓ ${item.lastPraise || streakPraise(session.streak)}`
    : item.status === 'wrong'
      ? (item.correctionHint || '再对照一下拼写，重新写一遍吧')
      : (session.streak >= 2 ? streakPraise(session.streak) : '');
  const praiseCls = item.status === 'wrong'
    ? (item.correctionHint && item.correctionHint.includes('变音') ? 'gd-streak-msg is-warn' : 'gd-streak-msg is-err')
    : 'gd-streak-msg';

  return `<section class="gd-focus-stage">
    <div class="gd-focus-meaning-row">
      <button type="button" class="gd-eye-btn ${item.peeked ? 'active' : ''}" id="gdFocusPeek" aria-label="查看答案">${item.peeked ? '🙈' : '👁'}</button>
      <span class="gd-focus-meaning">${esc(item.word.zh)}</span>
      ${item.word.posShort ? `<span class="gd-pos-tag">${esc(item.word.posShort)}</span>` : ''}
    </div>
    ${state.gardenDrillPrefs.showEnHint && item.word.en ? `<div class="gd-focus-en">${esc(item.word.en)}</div>` : ''}
    ${item.peeked ? `<div class="gd-peek-answer" lang="de">${esc(item.word.de)}</div>` : ''}
    <button type="button" class="gd-confirm-pill" id="gdFocusSubmit">确定 ↵</button>
    <div class="gd-enter-tip">建议使用自带的回车键提交单词，使用更流畅</div>
    <div class="${praiseCls}" id="gdFocusMsg">${esc(praise)}</div>
    <div class="gd-underline-wrap">
      <input
        id="gdFocusInput"
        class="gd-underline-input ${item.status === 'correct' ? 'is-correct' : item.status === 'wrong' ? 'is-wrong' : ''}"
        type="text"
        lang="de"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        enterkeyhint="done"
        value="${esc(item.typed)}"
        placeholder="在此手写或输入德语…"
        aria-label="输入对应的德语单词"
      >
    </div>
    <div class="gd-umlaut-row" aria-label="德语特殊字母快捷输入">
      ${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map(ch => `<button type="button" class="gd-umlaut-key" data-gd-char="${ch}">${ch}</button>`).join('')}
    </div>
    ${item.status === 'wrong' ? `<div class="gd-focus-correction">正确拼写：<strong lang="de">${esc(item.word.de)}</strong>${item.word.source === 'vocab' && state.gardenDrillPrefs.markWrongUnfamiliar ? ' · 已标为不认识' : ''}</div>` : ''}
    <div class="gd-media-bar">
      <button type="button" class="gd-media-btn" id="gdPrevBtn" ${session.cursor === 0 ? 'disabled' : ''} aria-label="上一词">⏮</button>
      <button type="button" class="gd-media-btn play" id="gdSpeakCurrent" aria-label="朗读德语发音">▶</button>
      <button type="button" class="gd-media-btn" id="gdNextBtn" aria-label="下一词">⏭</button>
    </div>
    <div class="gd-scribble-tip">手写笔手写：iPad 键盘切换为德语即可直接在线上书写 · 手机/电脑可直接输入回车核对</div>
  </section>`;
}

function renderListRowInner(item, idx) {
  const isCorrect = item.status === 'correct';
  const isWrong = item.status === 'wrong';
  return `<div class="gd-list-row-top">
    <div class="gd-list-meaning">
      <span>${esc(item.word.zh)}</span>
      ${item.word.posShort ? `<span class="gd-pos-tag">${esc(item.word.posShort)}</span>` : ''}
      ${state.gardenDrillPrefs.showEnHint && item.word.en ? `<span class="gd-list-en">${esc(item.word.en)}</span>` : ''}
    </div>
    <div class="gd-list-actions">
      <button type="button" class="gd-eye-btn ${item.peeked ? 'active' : ''}" data-gd-row-peek="${idx}" aria-label="偷看答案">${item.peeked ? '🙈' : '👁'}</button>
      <button type="button" class="gd-eye-btn" data-gd-row-say="${idx}" aria-label="朗读">🔊</button>
    </div>
  </div>
  <div class="gd-list-input-wrap">
    <input
      class="gd-list-input"
      type="text"
      lang="de"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      enterkeyhint="next"
      data-gd-row-input="${idx}"
      value="${esc(item.typed)}"
      placeholder="${item.peeked ? esc(item.word.de) : '在此手写或输入德语…'}"
      ${isCorrect ? 'readonly' : ''}
    >
    <button type="button" class="gd-row-check-btn" data-gd-row-check="${idx}">核对 ↵</button>
  </div>
  ${isWrong ? `<div class="gd-list-row-feedback">${esc(item.correctionHint || '拼写有误')} · 正确：<strong lang="de">${esc(item.word.de)}</strong></div>` : ''}
  ${isCorrect ? `<div class="gd-correct-banner"><i>✓</i><span>${esc(item.lastPraise || '答对了 · 继续保持')}</span></div>` : ''}`;
}

function renderListStage(session) {
  return `<section class="gd-list-stage" id="gdListStage">
    ${session.items.map((item, idx) => `<article class="gd-list-row ${item.status === 'correct' ? 'is-correct' : item.status === 'wrong' ? 'is-wrong' : ''}" data-gd-row="${idx}">${renderListRowInner(item, idx)}</article>`).join('')}
  </section>`;
}

function renderDrillSummary(session) {
  const wrongItems = session.items.filter(x => x.firstCorrect === false);
  const acc = drillAccuracy(session);
  return `<section class="gd-summary">
    <div>
      <div class="eyebrow">SESSION COMPLETE · 本轮结算</div>
      <h2>${acc >= 85 ? '手感火热，记得很扎实！' : acc >= 60 ? '稳步推进，把错词再过一遍吧。' : '本轮是一次好热身，重练错词加深印象。'}</h2>
    </div>
    <div class="gd-summary-stats">
      <div class="gd-stat-box"><strong>${acc}%</strong><small>首次正确率</small></div>
      <div class="gd-stat-box"><strong>${session.correct}/${session.items.length}</strong><small>首次答对</small></div>
      <div class="gd-stat-box"><strong>${session.bestStreak}</strong><small>最高连击</small></div>
      <div class="gd-stat-box"><strong>${session.markedUnfamiliarCount}</strong><small>已标不认识</small></div>
    </div>
    ${wrongItems.length ? `<div>
      <h3 style="margin:0 0 10px;font-size:15px">本轮待巩固错词（${wrongItems.length}）</h3>
      <div class="gd-wrong-list">
        ${wrongItems.map(x => `<div class="gd-wrong-card">
          <div><strong lang="de">${esc(x.word.de)}</strong><small>${esc(x.word.zh)}</small></div>
          <button type="button" class="gd-round-sound" data-say="${esc(x.word.de)}" aria-label="朗读 ${esc(x.word.de)}">🔊</button>
        </div>`).join('')}
      </div>
    </div>` : ''}
    <div class="gd-summary-actions">
      ${wrongItems.length ? `<button type="button" class="primary" id="gdRetryWrongs">只重练错词（${wrongItems.length}）→</button>` : ''}
      <button type="button" class="${wrongItems.length ? 'secondary' : 'primary'}" id="gdRestartSession">再来一轮</button>
      <button type="button" class="secondary" id="gdExitBtn">返回记忆花园</button>
    </div>
  </section>`;
}

function renderGardenDrillActive() {
  const s = gardenDrillSession;
  if (!s) return '';
  if (s.summary) return `<div class="gd-shell">${renderDrillSummary(s)}</div>`;
  const body = s.mode === 'choice'
    ? renderChoiceStage(s)
    : s.mode === 'focus'
      ? renderFocusStage(s)
      : renderListStage(s);
  return `<div class="gd-shell">${renderDrillTopbar(s)}${body}</div>`;
}

function updateDrillHeaderStats() {
  const s = gardenDrillSession;
  if (!s) return;
  const isList = s.mode === 'list';
  const doneCount = isList
    ? s.items.filter(x => x.status === 'correct').length
    : Math.min(s.items.length, s.attempted);
  const pct = s.items.length ? Math.round((doneCount / s.items.length) * 100) : 0;
  if ($('#gdAccPill')) $('#gdAccPill').textContent = `正确率 ${drillAccuracy(s)}%`;
  if ($('#gdProgressFill')) $('#gdProgressFill').style.width = `${pct}%`;
  if ($('#gdProgressNum')) $('#gdProgressNum').textContent = isList ? `${doneCount} / ${s.items.length}` : `${s.cursor + 1} / ${s.items.length}`;
}

function advanceDrillCursor(delta = 1) {
  const s = gardenDrillSession;
  if (!s) return;
  clearGardenDrillTimer();
  const nextIdx = s.cursor + delta;
  if (nextIdx >= s.items.length) {
    finishGardenDrill();
    return;
  }
  s.cursor = Math.max(0, nextIdx);
  if (s.mode === 'choice') {
    prepareChoiceOptions(s.items[s.cursor], s.items.map(x => x.word));
  }
  render();
  if (state.gardenDrillPrefs.autoPlayAudio && typeof speak === 'function') {
    if (s.mode === 'focus' || (s.mode === 'choice' && state.gardenDrillPrefs.choiceDirection === 'de-to-zh')) {
      speak(s.items[s.cursor].word.de);
    }
  }
}

function handleChoicePick(optId) {
  const s = gardenDrillSession;
  if (!s || s.mode !== 'choice') return;
  const item = s.items[s.cursor];
  if (!item || item.pickedId !== null) return;
  clearGardenDrillTimer();
  item.pickedId = optId;
  const ok = optId === item.word.id;
  item.status = ok ? 'correct' : 'wrong';
  recordDrillGrade(s, item, ok);
  if (state.gardenDrillPrefs.autoPlayAudio && typeof speak === 'function') {
    speak(item.word.de);
  }
  render();
  if (ok) {
    gardenDrillTimer = setTimeout(() => {
      if (gardenDrillSession === s && !s.summary && s.cursor < s.items.length) {
        advanceDrillCursor(1);
      }
    }, 680);
  }
}

function handleFocusSubmit(overrideText) {
  const s = gardenDrillSession;
  if (!s || s.mode !== 'focus') return;
  const item = s.items[s.cursor];
  if (!item) return;
  const inp = $('#gdFocusInput');
  const typed = overrideText !== undefined ? overrideText : (inp?.value || '');
  item.typed = typed;
  const res = matchGermanDictation(typed, item.word.de, state.gardenDrillPrefs.requireArticle);
  if (res.reason === 'empty') {
    toast('请先手写或输入德语单词。');
    inp?.focus();
    return;
  }
  if (res.ok) {
    clearGardenDrillTimer();
    recordDrillGrade(s, item, true, { peeked: item.peeked });
    item.status = 'correct';
    item.correctionHint = '';
    item.lastPraise = res.omittedArticle
      ? `${streakPraise(s.streak || 1)} · 完整词条：${item.word.de}`
      : streakPraise(s.streak || 1);
    if (state.gardenDrillPrefs.autoPlayAudio && typeof speak === 'function') speak(item.word.de);
    render();
    gardenDrillTimer = setTimeout(() => {
      if (gardenDrillSession === s && !s.summary) advanceDrillCursor(1);
    }, 760);
  } else {
    recordDrillGrade(s, item, false, { peeked: item.peeked });
    item.status = 'wrong';
    item.correctionHint = res.hint || '拼写有误，再核对一遍';
    if (state.gardenDrillPrefs.autoPlayAudio && typeof speak === 'function') speak(item.word.de);
    render();
  }
}

function bindListRow(rowEl, idx) {
  const s = gardenDrillSession;
  if (!s || !rowEl) return;
  const item = s.items[idx];
  const inp = rowEl.querySelector(`[data-gd-row-input="${idx}"]`);
  const checkBtn = rowEl.querySelector(`[data-gd-row-check="${idx}"]`);
  const peekBtn = rowEl.querySelector(`[data-gd-row-peek="${idx}"]`);
  const sayBtn = rowEl.querySelector(`[data-gd-row-say="${idx}"]`);

  const rerenderRow = (focusAfter = false) => {
    rowEl.className = `gd-list-row ${item.status === 'correct' ? 'is-correct' : item.status === 'wrong' ? 'is-wrong' : ''}`;
    rowEl.innerHTML = renderListRowInner(item, idx);
    bindListRow(rowEl, idx);
    updateDrillHeaderStats();
    if (focusAfter) {
      rowEl.querySelector(`[data-gd-row-input="${idx}"]`)?.focus();
    }
  };

  const submitRow = () => {
    if (item.status === 'correct') return;
    item.typed = inp?.value || '';
    const res = matchGermanDictation(item.typed, item.word.de, state.gardenDrillPrefs.requireArticle);
    if (res.reason === 'empty') return;
    if (res.ok) {
      recordDrillGrade(s, item, true, { peeked: item.peeked });
      item.status = 'correct';
      item.correctionHint = '';
      item.lastPraise = res.omittedArticle
        ? `${streakPraise(s.streak || 1)} · ${item.word.de}`
        : streakPraise(s.streak || 1);
      if (state.gardenDrillPrefs.autoPlayAudio && typeof speak === 'function') speak(item.word.de);
      rerenderRow(false);
      // Smoothly move focus to next incomplete row
      const nextIdx = s.items.findIndex((x, i) => i > idx && x.status !== 'correct');
      if (nextIdx >= 0) {
        const nextInp = document.querySelector(`[data-gd-row-input="${nextIdx}"]`);
        if (nextInp) {
          nextInp.focus();
          nextInp.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else if (s.items.every(x => x.status === 'correct')) {
        clearGardenDrillTimer();
        gardenDrillTimer = setTimeout(() => {
          if (gardenDrillSession === s) finishGardenDrill();
        }, 700);
      }
    } else {
      recordDrillGrade(s, item, false, { peeked: item.peeked });
      item.status = 'wrong';
      item.correctionHint = res.hint || '拼写有误';
      rerenderRow(true);
    }
  };

  if (inp) {
    inp.oninput = e => {
      item.typed = e.target.value;
    };
    inp.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitRow();
      }
    };
  }
  if (checkBtn) checkBtn.onclick = submitRow;
  if (peekBtn) {
    peekBtn.onclick = () => {
      item.peeked = !item.peeked;
      if (item.peeked && typeof speak === 'function') speak(item.word.de);
      rerenderRow(true);
    };
  }
  if (sayBtn) {
    sayBtn.onclick = () => {
      if (typeof speak === 'function') speak(item.word.de);
      inp?.focus();
    };
  }
}

function bindGardenDrillActive() {
  const s = gardenDrillSession;
  if (!s) return;
  if (typeof bindAudio === 'function') bindAudio();
  if ($('#gdExitBtn')) $('#gdExitBtn').onclick = exitGardenDrill;
  if ($('#gdFinishBtn')) $('#gdFinishBtn').onclick = finishGardenDrill;

  if (s.summary) {
    if ($('#gdRetryWrongs')) {
      $('#gdRetryWrongs').onclick = () => {
        const wrongs = s.items.filter(x => x.firstCorrect === false).map(x => x.word);
        launchGardenDrill(s.mode, s.poolKey, wrongs);
      };
    }
    if ($('#gdRestartSession')) {
      $('#gdRestartSession').onclick = () => launchGardenDrill(s.mode, s.poolKey);
    }
    return;
  }

  if ($('#gdToggleMarkWrong')) {
    $('#gdToggleMarkWrong').onchange = e => {
      state.gardenDrillPrefs.markWrongUnfamiliar = !!e.target.checked;
      saveGardenDrillPrefs();
    };
  }
  if ($('#gdToggleAutoAudio')) {
    $('#gdToggleAutoAudio').onchange = e => {
      state.gardenDrillPrefs.autoPlayAudio = !!e.target.checked;
      saveGardenDrillPrefs();
    };
  }
  if ($('#gdToggleReqArticle')) {
    $('#gdToggleReqArticle').onchange = e => {
      state.gardenDrillPrefs.requireArticle = !!e.target.checked;
      saveGardenDrillPrefs();
    };
  }

  document.querySelectorAll('[data-gd-dir]').forEach(btn => {
    btn.onclick = () => {
      state.gardenDrillPrefs.choiceDirection = btn.dataset.gdDir;
      saveGardenDrillPrefs();
      render();
    };
  });

  if (s.mode === 'choice') {
    if ($('#gdSpeakCurrent')) {
      $('#gdSpeakCurrent').onclick = () => speak(s.items[s.cursor].word.de);
    }
    document.querySelectorAll('[data-gd-opt]').forEach(btn => {
      btn.onclick = () => handleChoicePick(btn.dataset.gdOpt);
    });
    if ($('#gdNextBtn')) $('#gdNextBtn').onclick = () => advanceDrillCursor(1);
    return;
  }

  if (s.mode === 'focus') {
    const inp = $('#gdFocusInput');
    if (inp) {
      inp.oninput = e => { s.items[s.cursor].typed = e.target.value; };
      inp.onkeydown = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleFocusSubmit();
        }
      };
      if (s.items[s.cursor].status !== 'correct') {
        setTimeout(() => inp.focus(), 40);
      }
    }
    if ($('#gdFocusSubmit')) $('#gdFocusSubmit').onclick = () => handleFocusSubmit();
    if ($('#gdFocusPeek')) {
      $('#gdFocusPeek').onclick = () => {
        const cur = s.items[s.cursor];
        cur.peeked = !cur.peeked;
        if (cur.peeked && typeof speak === 'function') speak(cur.word.de);
        render();
      };
    }
    document.querySelectorAll('[data-gd-char]').forEach(btn => {
      btn.onmousedown = e => e.preventDefault();
      btn.onclick = () => {
        const target = $('#gdFocusInput');
        if (!target) return;
        const ch = btn.dataset.gdChar;
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        target.value = target.value.slice(0, start) + ch + target.value.slice(end);
        s.items[s.cursor].typed = target.value;
        target.focus();
        target.setSelectionRange(start + ch.length, start + ch.length);
      };
    });
    if ($('#gdPrevBtn')) $('#gdPrevBtn').onclick = () => advanceDrillCursor(-1);
    if ($('#gdNextBtn')) $('#gdNextBtn').onclick = () => advanceDrillCursor(1);
    if ($('#gdSpeakCurrent')) {
      $('#gdSpeakCurrent').onclick = () => speak(s.items[s.cursor].word.de);
    }
    return;
  }

  if (s.mode === 'list') {
    document.querySelectorAll('[data-gd-row]').forEach(rowEl => {
      bindListRow(rowEl, Number(rowEl.dataset.gdRow));
    });
  }
}

// Keyboard shortcuts for Choice mode (1-4 pick, Enter/Space next, R replay audio)
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('keydown', e => {
    if (page !== 'review' || !gardenDrillSession || gardenDrillSession.summary) return;
    if (gardenDrillSession.mode !== 'choice') return;
    const tag = String(e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const cur = gardenDrillSession.items[gardenDrillSession.cursor];
    if (!cur) return;
    if (['1', '2', '3', '4'].includes(e.key) && cur.pickedId === null) {
      const opt = cur.options?.[Number(e.key) - 1];
      if (opt) handleChoicePick(opt.id);
    } else if ((e.key === 'Enter' || e.key === ' ') && cur.pickedId !== null) {
      e.preventDefault();
      advanceDrillCursor(1);
    } else if ((e.key === 'r' || e.key === 'R') && typeof speak === 'function') {
      speak(cur.word.de);
    }
  });
}

// Chain render cleanly after tsumego.js
const prevRenderBeforeGardenDrill = render;
render = function () {
  if (page !== 'review') {
    clearGardenDrillTimer();
    gardenDrillSession = null;
    prevRenderBeforeGardenDrill();
    return;
  }
  if (gardenDrillSession) {
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.page === 'review'));
    if ($('#pageLabel')) $('#pageLabel').textContent = '记忆花园 · 沉浸练习';
    if ($('#app')) $('#app').innerHTML = renderGardenDrillActive();
    if (typeof syncDueBadge === 'function') syncDueBadge();
    bindGardenDrillActive();
    return;
  }
  prevRenderBeforeGardenDrill();
  const statsEl = $('#app > .stats');
  if (statsEl) {
    statsEl.insertAdjacentHTML('afterend', renderGardenDrillLauncher());
    bindGardenDrillLauncher();
  }
};
