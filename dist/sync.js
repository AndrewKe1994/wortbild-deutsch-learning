// v4: GitHub Private Gist automatic cloud sync across desktop and mobile devices.
const SYNC_STORAGE_KEY = 'wortbild-sync-v1';
const SYNC_FILENAME = 'wortbild-sync.json';
const SYNC_DESCRIPTION = 'Wortbild Deutsch Learning Sync Data (Private)';
const TOKEN_CREATE_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Wortbild-Sync';

function loadSyncConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY));
    if (raw && typeof raw === 'object') {
      return {
        token: String(raw.token || '').trim(),
        gistId: String(raw.gistId || '').trim(),
        login: String(raw.login || '').trim(),
        lastSyncAt: Number(raw.lastSyncAt || 0),
        enabled: !!raw.enabled && !!raw.token
      };
    }
  } catch {}
  return { token: '', gistId: '', login: '', lastSyncAt: 0, enabled: false };
}

let syncConfig = loadSyncConfig();
let syncStatus = syncConfig.enabled ? 'idle' : 'off'; // off | idle | syncing | synced | error
let syncLastError = '';
let syncDebounceTimer = 0;
let syncInFlight = null;
let syncPendingAfterFlight = false;
let isApplyingRemoteSync = false;

function saveSyncConfig() {
  try {
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(syncConfig));
  } catch {}
}

function formatSyncAgo(ts) {
  if (!ts) return '尚未同步';
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(ts);
}

function updateSyncIndicator() {
  const host = document.querySelector('.header-right');
  if (!host) return;
  let btn = $('#syncStatusBtn');
  if (!btn) {
    const level = host.querySelector('.level');
    host.innerHTML = '';
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'syncStatusBtn';
    btn.className = 'sync-pill';
    btn.onclick = openSyncModal;
    host.appendChild(btn);
    if (level) host.appendChild(level);
  }

  btn.classList.remove('is-syncing', 'is-synced', 'is-error', 'is-off');
  if (!syncConfig.enabled) {
    btn.classList.add('is-off');
    btn.innerHTML = '<span class="live-dot"></span><span>本地保存 · 开启云同步</span>';
    btn.title = '配置 GitHub 私有 Gist，实现电脑和手机自动同步';
  } else if (syncStatus === 'syncing') {
    btn.classList.add('is-syncing');
    btn.innerHTML = '<span class="live-dot"></span><span>云同步中…</span>';
    btn.title = '正在与 GitHub 私有 Gist 双向同步';
  } else if (syncStatus === 'error') {
    btn.classList.add('is-error');
    btn.innerHTML = '<span class="live-dot"></span><span>同步重试</span>';
    btn.title = syncLastError || '同步失败，点击查看详情并重试';
  } else {
    btn.classList.add('is-synced');
    btn.innerHTML = `<span class="live-dot"></span><span>云端已同步 · ${esc(formatSyncAgo(syncConfig.lastSyncAt))}</span>`;
    btn.title = '点击查看同步状态或手动立即同步';
  }
}

function buildSyncPayload() {
  const copy = {
    schemaVersion: 1,
    syncUpdatedAt: Number(state.syncUpdatedAt || Date.now()),
    learned: Array.isArray(state.learned) ? state.learned : [],
    memory: state.memory || {},
    passed: Array.isArray(state.passed) ? state.passed : [],
    daily: state.daily || {},
    goal: state.goal || 5,
    sentenceGoal: state.sentenceGoal || 2,
    journeys: state.journeys || {},
    stamps: Array.isArray(state.stamps) ? state.stamps : [],
    audioRate: state.audioRate || 1,
    podcast: state.podcast || { listened: {} },
    courseProgress: state.courseProgress || {},
    lastCourseUnit: state.lastCourseUnit || '',
    courseFavorites: state.courseFavorites || {},
    favoriteRecycleBin: state.favoriteRecycleBin || {},
    chapterQuestDecks: state.chapterQuestDecks || {},
    chapterQuestStats: state.chapterQuestStats || {},
    vocabWords: state.vocabWords || {},
    vocabRecycleBin: state.vocabRecycleBin || {},
    vocabReviewMode: state.vocabReviewMode || 'de-to-bi',
    weiqi: state.weiqi || {}
  };
  return copy;
}

function mergeVocabState(localActive = {}, localBin = {}, remoteActive = {}, remoteBin = {}) {
  const byId = new Map();
  const putActive = item => {
    if (!item || !item.id || !item.de) return;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, { kind: 'active', item: { ...item }, ts: Number(item.updatedAt || item.createdAt || 0) });
      return;
    }
    const ts = Number(item.updatedAt || item.createdAt || 0);
    if (prev.kind === 'bin') {
      if (ts > prev.ts) byId.set(item.id, { kind: 'active', item: { ...item }, ts });
      return;
    }
    if (ts > prev.ts || (ts === prev.ts && (item.reviews || 0) > (prev.item.reviews || 0))) {
      byId.set(item.id, { kind: 'active', item: { ...item }, ts });
    }
  };
  const putBin = item => {
    if (!item || !item.id || !item.de) return;
    const ts = Number(item.deletedAt || item.updatedAt || item.createdAt || 0);
    const prev = byId.get(item.id);
    if (!prev || ts >= prev.ts) {
      byId.set(item.id, { kind: 'bin', item: { ...item }, ts });
    }
  };

  Object.values(localActive).forEach(putActive);
  Object.values(remoteActive).forEach(putActive);
  Object.values(localBin).forEach(putBin);
  Object.values(remoteBin).forEach(putBin);

  // Deduplicate active words with identical normalized German text created on different devices.
  const activeByKey = new Map();
  const outActive = {};
  const outBin = {};
  for (const [id, rec] of byId.entries()) {
    if (rec.kind === 'bin') {
      outBin[id] = rec.item;
      continue;
    }
    const key = typeof vocabKey === 'function' ? vocabKey(rec.item.de) : String(rec.item.de).trim().toLowerCase();
    const existing = activeByKey.get(key);
    if (!existing) {
      activeByKey.set(key, rec);
    } else {
      const pickNew =
        (rec.item.reviews || 0) > (existing.item.reviews || 0) ||
        ((rec.item.reviews || 0) === (existing.item.reviews || 0) && rec.ts > existing.ts);
      if (pickNew) activeByKey.set(key, rec);
    }
  }
  for (const rec of activeByKey.values()) {
    outActive[rec.item.id] = rec.item;
  }
  return { active: outActive, bin: outBin };
}

function mergeFavoritesState(localActive = {}, localBin = {}, remoteActive = {}, remoteBin = {}) {
  const byId = new Map();
  const itemTs = x => Number(x.updatedAt || x.due || x.createdAt || 0);
  const putActive = item => {
    if (!item || !item.id || !item.text) return;
    const ts = itemTs(item);
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, { kind: 'active', item: { ...item }, ts });
      return;
    }
    if (prev.kind === 'bin') {
      if (ts > prev.ts) byId.set(item.id, { kind: 'active', item: { ...item }, ts });
      return;
    }
    if ((item.reps || 0) > (prev.item.reps || 0) || ((item.reps || 0) === (prev.item.reps || 0) && ts > prev.ts)) {
      byId.set(item.id, { kind: 'active', item: { ...item }, ts });
    }
  };
  const putBin = item => {
    if (!item || !item.id || !item.text) return;
    const ts = Number(item.deletedAt || item.createdAt || 0);
    const prev = byId.get(item.id);
    if (!prev || ts >= prev.ts) byId.set(item.id, { kind: 'bin', item: { ...item }, ts });
  };
  Object.values(localActive).forEach(putActive);
  Object.values(remoteActive).forEach(putActive);
  Object.values(localBin).forEach(putBin);
  Object.values(remoteBin).forEach(putBin);

  const outActive = {};
  const outBin = {};
  for (const [id, rec] of byId.entries()) {
    if (rec.kind === 'bin') outBin[id] = rec.item;
    else outActive[id] = rec.item;
  }
  return { active: outActive, bin: outBin };
}

function mergeStates(local, remote) {
  if (!remote || typeof remote !== 'object') return buildSyncPayload();
  const localTs = Number(local.syncUpdatedAt || 0);
  const remoteTs = Number(remote.syncUpdatedAt || 0);
  const preferRemote = remoteTs > localTs;

  const unionNums = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];

  const mergedMemory = { ...(local.memory || {}) };
  for (const [k, rm] of Object.entries(remote.memory || {})) {
    const lm = mergedMemory[k];
    if (!lm || (rm.reps || 0) > (lm.reps || 0) || ((rm.reps || 0) === (lm.reps || 0) && (rm.due || 0) > (lm.due || 0))) {
      mergedMemory[k] = { ...rm };
    }
  }

  const mergedDaily = {};
  const allDays = new Set([...Object.keys(local.daily || {}), ...Object.keys(remote.daily || {})]);
  for (const d of allDays) {
    const ld = local.daily?.[d] || {};
    const rd = remote.daily?.[d] || {};
    mergedDaily[d] = {
      words: Math.max(Number(ld.words || 0), Number(rd.words || 0)),
      sentences: Math.max(Number(ld.sentences || 0), Number(rd.sentences || 0)),
      expressions: Math.max(Number(ld.expressions || 0), Number(rd.expressions || 0))
    };
  }

  const mergedCourseProgress = {};
  const unitIds = new Set([...Object.keys(local.courseProgress || {}), ...Object.keys(remote.courseProgress || {})]);
  for (const u of unitIds) {
    const lp = local.courseProgress?.[u] || {};
    const rp = remote.courseProgress?.[u] || {};
    mergedCourseProgress[u] = {
      tracks: { ...(lp.tracks || {}), ...(rp.tracks || {}) },
      completed: !!(lp.completed || rp.completed)
    };
  }

  const mergedStats = {};
  const packIds = new Set([...Object.keys(local.chapterQuestStats || {}), ...Object.keys(remote.chapterQuestStats || {})]);
  for (const pid of packIds) {
    const ls = local.chapterQuestStats?.[pid] || {};
    const rs = remote.chapterQuestStats?.[pid] || {};
    const mergeCountMap = (m1 = {}, m2 = {}) => {
      const out = { ...m1 };
      for (const [k, v] of Object.entries(m2)) out[k] = Math.max(Number(out[k] || 0), Number(v || 0));
      return out;
    };
    mergedStats[pid] = {
      rounds: Math.max(Number(ls.rounds || 0), Number(rs.rounds || 0)),
      challenges: Math.max(Number(ls.challenges || 0), Number(rs.challenges || 0)),
      visits: mergeCountMap(ls.visits, rs.visits),
      completions: mergeCountMap(ls.completions, rs.completions)
    };
  }

  const mergedVocab = mergeVocabState(local.vocabWords, local.vocabRecycleBin, remote.vocabWords, remote.vocabRecycleBin);
  const mergedFavs = mergeFavoritesState(local.courseFavorites, local.favoriteRecycleBin, remote.courseFavorites, remote.favoriteRecycleBin);

  const lw = local.weiqi && typeof local.weiqi === 'object' ? local.weiqi : {};
  const rw = remote.weiqi && typeof remote.weiqi === 'object' ? remote.weiqi : {};
  const mergedSolved = { ...(lw.solved || {}) };
  for (const [k, ts] of Object.entries(rw.solved || {})) {
    if (!mergedSolved[k] || Number(ts) > Number(mergedSolved[k])) mergedSolved[k] = Number(ts);
  }
  const mergedWrong = { ...(lw.wrong || {}), ...(rw.wrong || {}) };
  for (const k of Object.keys(mergedSolved)) {
    if (mergedWrong[k] && Number(mergedSolved[k]) >= Number(mergedWrong[k])) delete mergedWrong[k];
  }
  const mergedWeiqi = {
    unlockedStage: Math.max(Number(lw.unlockedStage || 0), Number(rw.unlockedStage || 0)),
    danUnlockedStage: Math.max(Number(lw.danUnlockedStage || 0), Number(rw.danUnlockedStage || 0)),
    solved: mergedSolved,
    wrong: mergedWrong,
    stats: {
      attempted: Math.max(Number(lw.stats?.attempted || 0), Number(rw.stats?.attempted || 0)),
      correct: Math.max(Number(lw.stats?.correct || 0), Number(rw.stats?.correct || 0)),
      streak: preferRemote ? Number(rw.stats?.streak || 0) : Number(lw.stats?.streak || 0),
      bestStreak: Math.max(Number(lw.stats?.bestStreak || 0), Number(rw.stats?.bestStreak || 0)),
      clearedStages: unionNums(lw.stats?.clearedStages, rw.stats?.clearedStages),
      danClearedStages: unionNums(lw.stats?.danClearedStages, rw.stats?.danClearedStages)
    },
    dailyDone: { ...(lw.dailyDone || {}), ...(rw.dailyDone || {}) },
    confirmMode: preferRemote ? !!rw.confirmMode : !!lw.confirmMode,
    timerEnabled: preferRemote ? (rw.timerEnabled !== false) : (lw.timerEnabled !== false),
    soundEnabled: preferRemote ? (rw.soundEnabled !== false) : (lw.soundEnabled !== false),
    randomOrient: preferRemote ? !!rw.randomOrient : !!lw.randomOrient
  };

  return {
    schemaVersion: 1,
    syncUpdatedAt: Math.max(localTs, remoteTs, Date.now()),
    learned: unionNums(local.learned, remote.learned),
    memory: mergedMemory,
    passed: unionNums(local.passed, remote.passed),
    daily: mergedDaily,
    goal: preferRemote ? (remote.goal || local.goal || 5) : (local.goal || remote.goal || 5),
    sentenceGoal: preferRemote ? (remote.sentenceGoal || local.sentenceGoal || 2) : (local.sentenceGoal || remote.sentenceGoal || 2),
    journeys: preferRemote ? { ...(local.journeys || {}), ...(remote.journeys || {}) } : { ...(remote.journeys || {}), ...(local.journeys || {}) },
    stamps: unionNums(local.stamps, remote.stamps),
    audioRate: preferRemote ? (remote.audioRate || local.audioRate || 1) : (local.audioRate || remote.audioRate || 1),
    podcast: {
      listened: { ...(local.podcast?.listened || {}), ...(remote.podcast?.listened || {}) }
    },
    courseProgress: mergedCourseProgress,
    lastCourseUnit: preferRemote ? (remote.lastCourseUnit || local.lastCourseUnit || '') : (local.lastCourseUnit || remote.lastCourseUnit || ''),
    courseFavorites: mergedFavs.active,
    favoriteRecycleBin: mergedFavs.bin,
    chapterQuestDecks: preferRemote ? { ...(local.chapterQuestDecks || {}), ...(remote.chapterQuestDecks || {}) } : { ...(remote.chapterQuestDecks || {}), ...(local.chapterQuestDecks || {}) },
    chapterQuestStats: mergedStats,
    vocabWords: mergedVocab.active,
    vocabRecycleBin: mergedVocab.bin,
    vocabReviewMode: preferRemote ? (remote.vocabReviewMode || local.vocabReviewMode || 'de-to-bi') : (local.vocabReviewMode || remote.vocabReviewMode || 'de-to-bi'),
    weiqi: mergedWeiqi
  };
}

function applyMergedState(merged) {
  isApplyingRemoteSync = true;
  try {
    Object.assign(state, merged);
    localStorage.setItem('wortbild-v1', JSON.stringify(state));
  } catch {} finally {
    isApplyingRemoteSync = false;
  }
}

async function githubRequest(path, { method = 'GET', token = syncConfig.token, body } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
      const msg = json?.message || `HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

async function findOrCreateSyncGist(token) {
  // Verify token & check existing Gist ID first.
  if (syncConfig.gistId) {
    try {
      const existing = await githubRequest(`/gists/${encodeURIComponent(syncConfig.gistId)}`, { token });
      if (existing?.id) return existing;
    } catch (e) {
      if (e.status === 401 || e.status === 403) throw e;
      syncConfig.gistId = '';
    }
  }

  // Auto-discover any existing Wortbild sync Gist under this GitHub account.
  const list = await githubRequest('/gists?per_page=100', { token });
  if (Array.isArray(list)) {
    const found = list.find(g => g?.files && g.files[SYNC_FILENAME]);
    if (found?.id) {
      const full = await githubRequest(`/gists/${encodeURIComponent(found.id)}`, { token });
      syncConfig.gistId = full.id;
      syncConfig.login = full.owner?.login || syncConfig.login;
      saveSyncConfig();
      return full;
    }
  }

  // None exists yet: create a new Secret (private) Gist with current state.
  const payload = buildSyncPayload();
  const created = await githubRequest('/gists', {
    method: 'POST',
    token,
    body: {
      description: SYNC_DESCRIPTION,
      public: false,
      files: {
        [SYNC_FILENAME]: {
          content: JSON.stringify(payload, null, 2)
        }
      }
    }
  });
  syncConfig.gistId = created.id;
  syncConfig.login = created.owner?.login || syncConfig.login;
  saveSyncConfig();
  return created;
}

async function extractGistPayload(gist) {
  const file = gist?.files?.[SYNC_FILENAME];
  if (!file) return null;
  let content = file.content;
  if (file.truncated && file.raw_url) {
    const res = await fetch(file.raw_url);
    if (res.ok) content = await res.text();
  }
  if (!content) return null;
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

async function syncNow({ silent = false, forceUpload = false } = {}) {
  if (!syncConfig.enabled || !syncConfig.token) return false;
  if (syncInFlight) {
    syncPendingAfterFlight = true;
    return syncInFlight;
  }

  syncStatus = 'syncing';
  syncLastError = '';
  updateSyncIndicator();

  const run = (async () => {
    try {
      const gist = await findOrCreateSyncGist(syncConfig.token);
      const remoteData = await extractGistPayload(gist);
      const localBefore = buildSyncPayload();
      const merged = remoteData ? mergeStates(localBefore, remoteData) : localBefore;

      // Apply merged data locally first (without re-triggering debounce).
      const localJson = JSON.stringify({ ...localBefore, syncUpdatedAt: 0 });
      const mergedComparable = JSON.stringify({ ...merged, syncUpdatedAt: 0 });
      const remoteComparable = remoteData ? JSON.stringify({ ...mergeStates(remoteData, remoteData), syncUpdatedAt: 0 }) : '';

      const localChanged = localJson !== mergedComparable;
      const remoteChanged = forceUpload || !remoteData || remoteComparable !== mergedComparable;

      if (localChanged) {
        applyMergedState(merged);
        if (!$('#lesson')?.open) render();
        else if (typeof syncDueBadge === 'function') syncDueBadge();
      }

      if (remoteChanged) {
        await githubRequest(`/gists/${encodeURIComponent(gist.id)}`, {
          method: 'PATCH',
          token: syncConfig.token,
          body: {
            description: SYNC_DESCRIPTION,
            files: {
              [SYNC_FILENAME]: {
                content: JSON.stringify(merged, null, 2)
              }
            }
          }
        });
      }

      syncConfig.lastSyncAt = Date.now();
      syncConfig.gistId = gist.id;
      syncConfig.login = gist.owner?.login || syncConfig.login;
      saveSyncConfig();
      syncStatus = 'synced';
      syncLastError = '';
      updateSyncIndicator();
      if (!silent) {
        const wordCount = Object.keys(state.vocabWords || {}).length;
        toast(`云端同步完成 · 共 ${wordCount} 个德语单词已同步。`);
      }
      return true;
    } catch (err) {
      syncStatus = 'error';
      if (err.status === 401) {
        syncLastError = 'Token 无效或已过期，请检查后重新粘贴。';
      } else if (err.status === 403) {
        syncLastError = 'Token 缺少 gist 权限，请重新生成并勾选 gist 权限。';
      } else if (err.name === 'AbortError') {
        syncLastError = '连接 GitHub 超时，请检查网络后重试。';
      } else {
        syncLastError = `同步失败：${err.message || '网络异常'}`;
      }
      updateSyncIndicator();
      if (!silent) toast(syncLastError);
      return false;
    } finally {
      syncInFlight = null;
      if (syncPendingAfterFlight) {
        syncPendingAfterFlight = false;
        scheduleAutoSync(1200);
      }
    }
  })();

  syncInFlight = run;
  return run;
}

function scheduleAutoSync(delayMs = 2500) {
  if (!syncConfig.enabled || !syncConfig.token || isApplyingRemoteSync) return;
  clearTimeout(syncDebounceTimer);
  syncDebounceTimer = setTimeout(() => {
    syncNow({ silent: true });
  }, delayMs);
}

async function connectGitHubSync(rawToken) {
  const token = String(rawToken || '').trim();
  if (!token) {
    toast('请先粘贴 GitHub Personal Access Token。');
    return;
  }
  syncConfig = {
    ...syncConfig,
    token,
    enabled: true
  };
  saveSyncConfig();
  const ok = await syncNow({ silent: false, forceUpload: true });
  if (!ok) {
    // Keep config editable if token failed, disable auto-loop until valid.
    if (syncLastError.includes('Token')) {
      syncConfig.enabled = false;
      saveSyncConfig();
      updateSyncIndicator();
    }
  }
  openSyncModal();
}

function disconnectGitHubSync() {
  clearTimeout(syncDebounceTimer);
  syncConfig = { token: '', gistId: '', login: '', lastSyncAt: 0, enabled: false };
  syncStatus = 'off';
  syncLastError = '';
  saveSyncConfig();
  updateSyncIndicator();
  openSyncModal();
  toast('已断开云端同步，本地学习记录均完整保留。');
}

function openSyncModal() {
  const connected = syncConfig.enabled && !!syncConfig.token;
  const wordCount = Object.keys(state.vocabWords || {}).length;
  const favCount = Object.keys(state.courseFavorites || {}).length;
  modal(`<div class="sync-modal">
    <div class="eyebrow">CLOUD SYNC · GITHUB PRIVATE GIST</div>
    <h2>跨设备云同步（电脑 ↔ 手机）</h2>
    <p class="dialog-note">使用你自己 GitHub 账号下的 <strong>私密 Gist（Secret Gist）</strong> 自动同步德语词本、记忆花园复习曲线和教材收藏。Token 只保存在你当前浏览器，不会上传到云端。</p>

    <div class="sync-status-card ${connected ? (syncStatus === 'error' ? 'warn' : 'ok') : ''}">
      <div>
        <strong>${connected ? (syncStatus === 'syncing' ? '正在双向同步…' : syncStatus === 'error' ? '同步遇到问题' : '已开启自动云同步') : '尚未开启云同步'}</strong>
        <small>${connected
          ? `${syncConfig.login ? `GitHub: ${esc(syncConfig.login)} · ` : ''}上次同步：${esc(formatSyncAgo(syncConfig.lastSyncAt))} · 词本 ${wordCount} 词 / 收藏 ${favCount} 条`
          : '当前仅保存在本设备浏览器中'}</small>
        ${syncLastError ? `<p class="sync-error-msg">${esc(syncLastError)}</p>` : ''}
      </div>
      ${connected ? `<button type="button" class="primary" id="syncNowBtn" ${syncStatus === 'syncing' ? 'disabled' : ''}>${syncStatus === 'syncing' ? '同步中…' : '立即同步'}</button>` : ''}
    </div>

    ${connected ? `
      <div class="sync-connected-tips">
        <p><strong>怎么在另一台设备（如手机）同步？</strong></p>
        <p>在手机上打开同一个线上网址，点击右上角「开启云同步」，粘贴<strong>同一个 GitHub Token</strong>，系统会自动找到你的私密 Gist 并智能合并两边的数据。</p>
        <details class="sync-advanced">
          <summary>查看同步详情 / 高级选项</summary>
          <p class="dialog-note">Gist ID：<code>${esc(syncConfig.gistId || '自动生成中')}</code><br>文件名：<code>${SYNC_FILENAME}</code>（仅你自己可见）</p>
          <div class="actions">
            <button type="button" class="secondary" id="copyTokenForPhone">复制当前 Token（方便粘贴到手机）</button>
            <button type="button" class="secondary danger-action" id="disconnectSyncBtn">断开此设备同步</button>
          </div>
        </details>
      </div>
    ` : `
      <ol class="sync-steps">
        <li>打开 GitHub 生成专用 Token：<a href="${TOKEN_CREATE_URL}" target="_blank" rel="noopener noreferrer">一键打开 Token 创建页 ↗</a>（已自动预选 <code>gist</code> 权限，滚动到底部点绿色 <strong>Generate token</strong> 即可，建议有效期选 <code>No expiration</code> 或 <code>90 days</code>）。</li>
        <li>复制生成的 Token（通常以 <code>ghp_</code> 开头），粘贴到下方输入框并点击连接。</li>
        <li>在手机上打开线上网址，粘贴<strong>同一个 Token</strong>，电脑和手机就会自动双向同步。</li>
      </ol>
      <div class="sync-token-row">
        <input id="syncTokenInput" type="password" autocomplete="off" spellcheck="false" value="${esc(syncConfig.token || '')}" placeholder="粘贴你的 GitHub Token（ghp_...）" aria-label="GitHub Token">
        <button type="button" class="secondary" id="toggleTokenVisible">显示</button>
      </div>
      <div class="actions">
        <button type="button" class="primary wide" id="connectSyncBtn"><span>连接 GitHub 私有 Gist 并立即同步</span><span>→</span></button>
      </div>
    `}

    <hr class="soft-rule">
    <details class="sync-backup">
      <summary>备选：手动导出 / 导入 JSON 备份</summary>
      <p class="dialog-note">不想用 Token 时，也可以随时复制完整学习数据，在另一台设备粘贴合并。</p>
      <div class="actions">
        <button type="button" class="secondary" id="exportBackupBtn">复制备份数据</button>
        <button type="button" class="secondary" id="importBackupToggle">粘贴导入并合并</button>
      </div>
      <div id="importBackupArea" style="display:none;margin-top:12px">
        <textarea id="importBackupText" placeholder="把从另一台设备复制的 JSON 备份粘贴到这里…"></textarea>
        <button type="button" class="primary" id="confirmImportBackup" style="margin-top:8px">合并导入到当前设备</button>
      </div>
    </details>
  </div>`);

  if ($('#syncNowBtn')) {
    $('#syncNowBtn').onclick = async () => {
      await syncNow({ silent: false });
      if ($('#lesson')?.open) openSyncModal();
    };
  }
  if ($('#toggleTokenVisible')) {
    $('#toggleTokenVisible').onclick = () => {
      const inp = $('#syncTokenInput');
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      $('#toggleTokenVisible').textContent = show ? '隐藏' : '显示';
    };
  }
  if ($('#connectSyncBtn')) {
    $('#connectSyncBtn').onclick = () => connectGitHubSync($('#syncTokenInput')?.value);
  }
  if ($('#syncTokenInput')) {
    $('#syncTokenInput').onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        connectGitHubSync($('#syncTokenInput')?.value);
      }
    };
  }
  if ($('#copyTokenForPhone')) {
    $('#copyTokenForPhone').onclick = async () => {
      try {
        await navigator.clipboard.writeText(syncConfig.token);
        toast('Token 已复制，发到手机后在云同步面板粘贴即可（请勿泄露给他人）。');
      } catch {
        toast('复制失败，请手动保存你的 Token。');
      }
    };
  }
  if ($('#disconnectSyncBtn')) {
    $('#disconnectSyncBtn').onclick = disconnectGitHubSync;
  }
  if ($('#exportBackupBtn')) {
    $('#exportBackupBtn').onclick = async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(buildSyncPayload()));
        toast('学习备份已复制到剪贴板。');
      } catch {
        toast('剪贴板不可用，请检查浏览器权限。');
      }
    };
  }
  if ($('#importBackupToggle')) {
    $('#importBackupToggle').onclick = () => {
      const area = $('#importBackupArea');
      if (area) area.style.display = area.style.display === 'none' ? 'block' : 'none';
    };
  }
  if ($('#confirmImportBackup')) {
    $('#confirmImportBackup').onclick = () => {
      try {
        const parsed = JSON.parse($('#importBackupText')?.value || '');
        const merged = mergeStates(buildSyncPayload(), parsed);
        applyMergedState(merged);
        render();
        $('#lesson').close();
        toast('已成功合并导入学习记录！');
        scheduleAutoSync(800);
      } catch {
        toast('备份格式不正确，请确认完整复制了 JSON 内容。');
      }
    };
  }
}

// Hook global save() so every local state change stamps syncUpdatedAt and queues background sync.
const originalSaveForSync = save;
save = function () {
  if (!isApplyingRemoteSync) {
    state.syncUpdatedAt = Date.now();
  }
  originalSaveForSync();
  if (!isApplyingRemoteSync) {
    scheduleAutoSync(2500);
  }
};

// Hook Settings modal to add a prominent Cloud Sync entry point.
const prevSettingsForSync = settings;
settings = function () {
  prevSettingsForSync();
  const content = $('#lessonContent');
  if (!content) return;
  content.insertAdjacentHTML(
    'beforeend',
    `<hr class="soft-rule"><h3>跨设备云同步</h3><p class="dialog-note">${
      syncConfig.enabled
        ? `已连接 GitHub 私有 Gist（上次同步：${esc(formatSyncAgo(syncConfig.lastSyncAt))}）。`
        : '开启 GitHub 私有 Gist 同步后，电脑和手机的德语词本与记忆花园会自动保持一致。'
    }</p><button type="button" class="primary" id="openSyncFromSettings">${
      syncConfig.enabled ? '管理云同步 / 立即同步 →' : '开启电脑 ↔ 手机云同步 →'
    }</button>`
  );
  if ($('#openSyncFromSettings')) $('#openSyncFromSettings').onclick = openSyncModal;
};
if ($('#settings')) $('#settings').onclick = settings;

// Keep indicator fresh and auto-pull when returning to tab or reconnecting.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && syncConfig.enabled) {
    if (Date.now() - (syncConfig.lastSyncAt || 0) > 20000) {
      syncNow({ silent: true });
    } else {
      updateSyncIndicator();
    }
  }
});
window.addEventListener('online', () => {
  if (syncConfig.enabled) syncNow({ silent: true });
});
setInterval(updateSyncIndicator, 60000);

// Initialize header pill & trigger initial pull if already configured.
updateSyncIndicator();
if (syncConfig.enabled && syncConfig.token) {
  syncNow({ silent: true });
}
