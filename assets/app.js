import {
  initPdfDrawer,
  openPdf,
  closePdf,
  isPdfOpen,
  isTocOpen,
  closeToc,
  isFullscreen,
  setFullscreen,
  toggleLastPdf,
} from './pdf_drawer.js';
import { VISUALIZERS, mountVisualizer } from './visualizers.js';

const STORAGE_STATE_KEY = 'oo_sprint_state_v2';
const STORAGE_DEVICE_KEY = 'oo_sprint_device_id';
const PROGRESS_BUCKETS = ['questions', 'flashcards', 'lessons', 'checklist', 'notes'];

const TAB_META = {
  curriculum: { num: '01', name: '通关课程' },
  visualizers: { num: '02', name: '交互图解' },
  quiz: { num: '03', name: '真题刷题' },
  library: { num: '04', name: '原书与课件' },
  flashcards: { num: '05', name: '闪卡与资料' },
  sync: { num: '06', name: '同步与设置' },
};

const STAGE_SHORT_NAMES = {
  '00': '地基',
  '01': '封装',
  '02': '深拷贝',
  '03': '静友链',
  '04': '运算符',
  '05': '继承多态',
  '06': '模板',
  '07': 'IO异常',
};

const SPRINT_CHECKLIST = [
  { id: 'chk_01', phase: 'Day 1-2 // 地基与基石 (前 40 分必拿)', text: '通关 Stage 00–01：指针/引用/动态内存 + 封装/this/const，确保判断与选择题零概念失分' },
  { id: 'chk_02', phase: 'Day 1-2 // 地基与基石 (前 40 分必拿)', text: '对照图解实验室跑通 v_ptr_mem 与 v_lifecycle，背熟“父→成员→子”与逆序析构' },
  { id: 'chk_03', phase: 'Day 3-4 // 核心拉分大题 (深拷贝与运算符)', text: '通关 Stage 02–04：深拷贝构造 + 析构 + operator= 四步法 + 前/后++与流友元重载' },
  { id: 'chk_04', phase: 'Day 3-4 // 核心拉分大题 (深拷贝与运算符)', text: '默写万能模板 01_MyString 与 03_Complex，并完成近 5 年读程序构造/自增追踪题' },
  { id: 'chk_05', phase: 'Day 5-6 // 多态、模板与 IO 异常', text: '通关 Stage 05–07：vptr/vtable 动态联编、纯虚函数抽象类、虚析构、类模板与文件流' },
  { id: 'chk_06', phase: 'Day 5-6 // 多态、模板与 IO 异常', text: '刷完 111 张闪卡中的高频易错卡，清零错题本中“继承私有成员/抽象类/运算符规则”错题' },
  { id: 'chk_07', phase: 'Day 7 // 全真模考与考场保底', text: '限时做完 2020-2021 与 2021-2022 原卷，对照 PDF 答案核对编程大题函数头与内存释放' },
];

const EXAM_PDF_FILES = [
  '2004-2005', '2005-2006', '2006-2007', '2008-2009',
  '2009-2010', '2010-2011', '2012-2013', '2013-2014',
  '2014-2015', '2015-2016', '2016-2017', '2017-2018',
  '2018-2019', '2019-2020', '2020-2021', '2021-2022',
];

const HANDWRITING_PDFS = [
  { name: '01_冲刺总规划与考频报告.pdf', label: '01 冲刺总规划与考频报告 (15P)' },
  { name: '02_知识点救命手册合集(8讲全).pdf', label: '02 知识点救命手册合集 8讲全 (53P)' },
  { name: '03_四大题型刷题_空白自测卷(手写版).pdf', label: '03 四大题型刷题·空白自测卷 (142P)' },
  { name: '04_四大题型刷题_全解答案册(分屏核对版).pdf', label: '04 四大题型刷题·全解答案册 (209P)' },
  { name: '05A_近5年真题模考_空白卷(2017-2022).pdf', label: '05A 近5年真题模考·空白卷 (45P)' },
  { name: '05B_近5年真题模考_全解答案(2017-2022).pdf', label: '05B 近5年真题模考·全解答案 (69P)' },
  { name: '06_万能类模板与核心大题代码手册.pdf', label: '06 万能类模板与核心大题代码手册 (57P)' },
];

const TYPE_LABELS = {
  true_false: '判断题',
  choice: '选择题',
  fill_blank: '填空/改错',
  read_code: '读程序写结果',
  short_answer: '简答题',
  programming: '编程/类设计',
};

const app = {
  tab: 'curriculum',
  deviceId: localStorage.getItem(STORAGE_DEVICE_KEY) || '',
  serverMode: false,
  syncStatus: 'checking', // 'checking' | 'online' | 'syncing' | 'offline'
  syncError: '',
  devices: [],
  syncTimer: null,
  state: createEmptyState(),

  data: {
    toc: null,
    slides: null,
    curriculum: null,
    questions: [],
    questionById: new Map(),
    manuals: [],
    flashcards: [],
    templates: [],
    loadedFlags: {},
  },

  ui: {
    appearanceOpen: false,
    activeStageIdx: 0,
    activeVizId: 'v_ptr_mem',
    quizFilter: {
      topic: 'all',
      era: 'all',
      qtype: 'all',
      exam: 'all',
      status: 'all',
      search: '',
      qids: null,
      stageLabel: '',
    },
    quizAdvOpen: false,
    quizJumpOpen: false,
    quizMode: 'list', // 'list' | 'focus'
    quizPage: 1,
    quizFocusIdx: 0,
    quizDisclosure: {}, // { [qid]: { h1, h2, ans, cpp } }
    quizVizOpen: {},    // { [qid]: boolean }
    lessonOpen: {},     // { [lid]: { example, stepIdx } }
    libSubTab: 'slides',
    slideSearch: '',
    tocSearch: '',
    fcSubTab: 'cards',
    fcDeck: 'all',      // 'all' | 'concepts' | 'templates'
    fcFilter: 'all',    // 'all' | 'new' | 'review' | 'good'
    fcIdx: 0,
    fcFlipped: false,
    manualIdx: 0,
    tplCategory: 'all',
  },
};

/* ---------------- History API Navigation Stack & Anti-Exit Guard ---------------- */
const nav = {
  seq: 1,
  viewStack: [], // previous views: { tab, libSubTab, fcSubTab, quizMode, qids, stageLabel, activeStageIdx, scrollY }
  lastExitAttemptAt: 0,
  suppressNextPop: false,
};

function getCurrentSubTab(tab = app.tab) {
  if (tab === 'library') return app.ui.libSubTab;
  if (tab === 'flashcards') return app.ui.fcSubTab;
  if (tab === 'visualizers') return app.ui.activeVizId;
  return null;
}

function buildNavState(layer = 'view') {
  nav.seq += 1;
  return {
    __oo: 'app',
    seq: nav.seq,
    layer,
    tab: app.tab,
    sub: getCurrentSubTab(),
    pdfOpen: isPdfOpen(),
  };
}

function pushNavState(layer = 'view') {
  try {
    window.history.pushState(buildNavState(layer), '');
  } catch {
    // ignore SecurityError under file:// edge cases
  }
}

function captureCurrentViewSnapshot() {
  return {
    tab: app.tab,
    libSubTab: app.ui.libSubTab,
    fcSubTab: app.ui.fcSubTab,
    activeStageIdx: app.ui.activeStageIdx,
    activeVizId: app.ui.activeVizId,
    quizMode: app.ui.quizMode,
    qids: Array.isArray(app.ui.quizFilter.qids) ? app.ui.quizFilter.qids.slice() : null,
    stageLabel: app.ui.quizFilter.stageLabel || '',
    scrollY: window.scrollY || 0,
  };
}

function pushViewHistory(snapshot) {
  nav.viewStack.push(snapshot);
  if (nav.viewStack.length > 30) nav.viewStack.shift();
  pushNavState('view');
}

function isAtRootView() {
  if (isTocOpen() || isPdfOpen() || app.ui.appearanceOpen || app.ui.quizAdvOpen) return false;
  if (app.tab !== 'curriculum') return false;
  return true;
}

function updateTopbarChrome() {
  const meta = TAB_META[app.tab] || { num: '01', name: '通关课程' };
  const numEl = document.getElementById('topbarNum');
  const nameEl = document.getElementById('topbarName');
  const backBtn = document.getElementById('topbarBackBtn');

  if (numEl) numEl.textContent = meta.num;
  if (nameEl) {
    if (app.tab === 'quiz' && app.ui.quizMode === 'focus') {
      nameEl.textContent = '单题聚焦';
    } else if (app.tab === 'quiz' && Array.isArray(app.ui.quizFilter.qids) && app.ui.quizFilter.qids.length) {
      nameEl.textContent = app.ui.quizFilter.stageLabel || '本关真题';
    } else {
      nameEl.textContent = meta.name;
    }
  }
  if (backBtn) {
    const showBack =
      app.tab !== 'curriculum' ||
      nav.viewStack.length > 0 ||
      app.ui.quizMode === 'focus' ||
      (Array.isArray(app.ui.quizFilter.qids) && app.ui.quizFilter.qids.length > 0);
    backBtn.classList.toggle('hidden', !showBack);
  }
}

function restoreViewSnapshot(snap) {
  if (!snap) return;
  app.tab = snap.tab || 'curriculum';
  if (snap.libSubTab) app.ui.libSubTab = snap.libSubTab;
  if (snap.fcSubTab) app.ui.fcSubTab = snap.fcSubTab;
  if (Number.isFinite(snap.activeStageIdx)) app.ui.activeStageIdx = snap.activeStageIdx;
  if (snap.activeVizId) app.ui.activeVizId = snap.activeVizId;
  app.ui.quizMode = snap.quizMode || 'list';
  app.ui.quizFilter.qids = Array.isArray(snap.qids) ? snap.qids : null;
  app.ui.quizFilter.stageLabel = snap.stageLabel || '';

  syncTabActiveClasses(app.tab);
  renderCurrentTab();
  updateTopbarChrome();
  const targetY = Number(snap.scrollY) || 0;
  requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: 'instant' }));
}

function performLayeredBack({ fromPopstate = false, popEventState = null } = {}) {
  // Priority 1: PDF TOC overlay
  if (isTocOpen()) {
    closeToc({ fromPopstate: true });
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('pdf');
    return true;
  }

  // Priority 2: PDF drawer / fullscreen
  if (isPdfOpen()) {
    closePdf({ fromPopstate: true });
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }

  // Priority 3: Appearance popover or Quiz Advanced Filter drawer
  if (app.ui.appearanceOpen) {
    setAppearanceOpen(false, { fromPopstate: true });
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }
  if (app.ui.quizAdvOpen) {
    setQuizAdvOpen(false, { fromPopstate: true });
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }

  // Priority 4: Pop previous view snapshot (quiz focus / stage quiz / sub-tab / non-root tab)
  if (nav.viewStack.length > 0) {
    const prev = nav.viewStack.pop();
    restoreViewSnapshot(prev);
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }

  // Fallback deep-state unwind if user arrived without viewStack
  if (app.tab === 'quiz' && app.ui.quizMode === 'focus') {
    app.ui.quizMode = 'list';
    renderQuiz();
    updateTopbarChrome();
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }
  if (app.tab === 'quiz' && Array.isArray(app.ui.quizFilter.qids) && app.ui.quizFilter.qids.length) {
    app.ui.quizFilter.qids = null;
    app.ui.quizFilter.stageLabel = '';
    switchTab('curriculum', { recordHistory: false });
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }
  if (app.tab !== 'curriculum') {
    switchTab('curriculum', { recordHistory: false });
    if (fromPopstate && popEventState?.__oo === 'guard') pushNavState('view');
    return true;
  }

  // Priority 5: At root page -> Double-back exit guard
  if (fromPopstate && popEventState?.__oo === 'guard') {
    const now = Date.now();
    if (now - nav.lastExitAttemptAt < 2000) {
      // Allow browser to actually exit
      nav.suppressNextPop = true;
      window.history.back();
      return false;
    }
    nav.lastExitAttemptAt = now;
    pushNavState('root');
    showToast('再按一次返回退出应用');
    return true;
  }

  return false;
}

function triggerInAppBack() {
  if (window.history.state && window.history.state.__oo === 'app' && !isAtRootView()) {
    window.history.back();
  } else {
    performLayeredBack({ fromPopstate: false });
  }
}

function initHistoryGuard() {
  try {
    window.history.replaceState({ __oo: 'guard' }, '');
    window.history.pushState({ __oo: 'app', seq: 1, layer: 'root', tab: 'curriculum', sub: null, pdfOpen: false }, '');
  } catch {
    // ignore under restricted file://
  }

  window.addEventListener('popstate', (e) => {
    if (nav.suppressNextPop) {
      nav.suppressNextPop = false;
      return;
    }
    performLayeredBack({ fromPopstate: true, popEventState: e.state });
  });
}

/* ---------------- Appearance Popover ---------------- */
function setAppearanceOpen(open, { fromPopstate = false } = {}) {
  const next = Boolean(open);
  if (app.ui.appearanceOpen === next) return;
  app.ui.appearanceOpen = next;
  const pop = document.getElementById('appearancePopover');
  const bd = document.getElementById('appearanceBackdrop');
  const btn = document.getElementById('btnAppearance');
  if (pop) pop.classList.toggle('hidden', !next);
  if (bd) bd.classList.toggle('hidden', !next);
  if (btn) {
    btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    btn.classList.toggle('btn-primary', next);
  }
  if (next) {
    pushNavState('popover');
  } else if (!fromPopstate && window.history.state?.layer === 'popover') {
    nav.suppressNextPop = true;
    window.history.back();
  }
}

function setQuizAdvOpen(open, { fromPopstate = false } = {}) {
  const next = Boolean(open);
  if (app.ui.quizAdvOpen === next) return;
  app.ui.quizAdvOpen = next;
  const drawer = document.getElementById('qfAdvancedDrawer');
  const btn = document.getElementById('btnToggleQuizAdv');
  if (drawer) drawer.classList.toggle('hidden', !next);
  if (btn) btn.classList.toggle('btn-primary', next);
  if (next) {
    pushNavState('quiz_adv');
  } else if (!fromPopstate && window.history.state?.layer === 'quiz_adv') {
    nav.suppressNextPop = true;
    window.history.back();
  }
}

/* ---------------- Core Utilities & State ---------------- */
function createEmptyState() {
  return {
    updatedAt: 0,
    theme: 'paper',
    font: 'md',
    questions: {},
    flashcards: {},
    lessons: {},
    checklist: {},
    notes: {},
  };
}

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderInlineMd(str) {
  return escHtml(str)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function formatTs(ts) {
  const n = Number(ts);
  if (!n || Number.isNaN(n)) return '暂无记录';
  try {
    const d = new Date(n);
    const pad = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch {
    return String(ts);
  }
}

function stripSpoilerMarkers(html) {
  return String(html || '').replace(/[（(]\s*[√×TF✓✗]\s*[)）]/g, '(　)');
}

function normalizeState(raw) {
  const base = createEmptyState();
  if (!raw || typeof raw !== 'object') return base;
  base.updatedAt = Number(raw.updatedAt) || 0;
  if (['paper', 'warm', 'dark'].includes(raw.theme)) base.theme = raw.theme;
  if (['sm', 'md', 'lg'].includes(raw.font)) base.font = raw.font;
  for (const bucket of PROGRESS_BUCKETS) {
    if (raw[bucket] && typeof raw[bucket] === 'object' && !Array.isArray(raw[bucket])) {
      base[bucket] = { ...raw[bucket] };
    }
  }
  return base;
}

function mergeStates(localRaw, remoteRaw) {
  const a = normalizeState(localRaw);
  const b = normalizeState(remoteRaw);
  const out = createEmptyState();

  out.updatedAt = Math.max(a.updatedAt, b.updatedAt);
  out.theme = b.updatedAt > a.updatedAt ? b.theme : a.theme;
  out.font = b.updatedAt > a.updatedAt ? b.font : a.font;

  for (const bucket of PROGRESS_BUCKETS) {
    const keys = new Set([...Object.keys(a[bucket]), ...Object.keys(b[bucket])]);
    for (const k of keys) {
      const va = a[bucket][k];
      const vb = b[bucket][k];
      if (va === undefined) {
        out[bucket][k] = vb;
      } else if (vb === undefined) {
        out[bucket][k] = va;
      } else {
        const ta = (va && typeof va === 'object' ? Number(va.updatedAt) : 0) || a.updatedAt || 0;
        const tb = (vb && typeof vb === 'object' ? Number(vb.updatedAt) : 0) || b.updatedAt || 0;
        out[bucket][k] = tb >= ta ? vb : va;
      }
    }
  }
  return out;
}

function loadLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) app.state = normalizeState(JSON.parse(raw));
  } catch {
    app.state = createEmptyState();
  }
}

function saveLocalState() {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(app.state));
  } catch {
    // ignore quota errors
  }
}

function applyThemeAndFont() {
  const html = document.documentElement;
  html.setAttribute('data-theme', app.state.theme || 'paper');
  html.setAttribute('data-font', app.state.font || 'md');
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeSet === app.state.theme);
  });
  document.querySelectorAll('[data-font-set]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.fontSet === app.state.font);
  });
}

function updateSyncUI() {
  const dot = document.getElementById('syncDot');
  const txt = document.getElementById('syncText');
  const nb = document.getElementById('nbSync');
  const devLbl = document.getElementById('sidebarDeviceLabel');

  if (devLbl) devLbl.textContent = app.deviceId || 'local';

  if (dot) {
    dot.className = 'sync-dot';
    if (app.syncStatus === 'online') dot.classList.add('online');
    else if (app.syncStatus === 'syncing') dot.classList.add('syncing');
    else if (app.syncStatus === 'offline') dot.classList.add('offline');
  }
  if (txt) {
    if (app.syncStatus === 'online') txt.textContent = `已连接同步 (${app.devices.length || 1} 端)`;
    else if (app.syncStatus === 'syncing') txt.textContent = '正在同步进度...';
    else if (app.syncStatus === 'offline') txt.textContent = '离线本地模式';
    else txt.textContent = '检测本地服务...';
  }
  if (nb) nb.textContent = app.syncStatus === 'online' ? 'ON' : 'LOC';
}

function updateTopStats() {
  const qs = app.data.questions || [];
  const totalQ = qs.length || 318;
  let doneCount = 0;
  let gradedCount = 0;
  let rightCount = 0;
  let wrongCount = 0;

  for (const q of qs) {
    const rec = app.state.questions[q.id];
    if (!rec) continue;
    if (rec.done) doneCount += 1;
    if (rec.isRight === true || rec.isRight === false) {
      gradedCount += 1;
      if (rec.isRight) rightCount += 1;
    }
    if (rec.wrong) wrongCount += 1;
  }

  const acc = gradedCount ? `${Math.round((rightCount / gradedCount) * 100)}%` : '--';

  const fcs = app.data.flashcards || [];
  const totalFc = fcs.length || 111;
  let masteredFc = 0;
  for (const fc of fcs) {
    if (app.state.flashcards[fc.id]?.status === 'good') masteredFc += 1;
  }

  const stages = app.data.curriculum?.stages || [];
  let totalLessons = 0;
  let doneLessons = 0;
  let doneStages = 0;
  for (const st of stages) {
    const ls = st.lessons || [];
    totalLessons += ls.length;
    const stDone = ls.filter((l) => app.state.lessons[l.id]?.completed).length;
    doneLessons += stDone;
    if (ls.length > 0 && stDone === ls.length) doneStages += 1;
  }

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('statDone', `${doneCount}/${totalQ}`);
  setText('statAcc', acc);
  setText('statAccDesk', acc);
  setText('statWrong', String(wrongCount));
  setText('statWrongDesk', String(wrongCount));
  setText('statFc', `${masteredFc}/${totalFc}`);
  setText('statFcDesk', `${masteredFc}/${totalFc}`);
  setText('statLessons', `${doneLessons}/${totalLessons || 16}`);
  setText('nbCurriculum', `${doneStages}/${stages.length || 8}`);
  setText('nbQuiz', String(totalQ));
  setText('nbFc', String(totalFc));

  // Global 2px Swiss Vermilion progress hairline
  const fill = document.getElementById('globalProgressFill');
  if (fill) {
    const qRatio = totalQ ? doneCount / totalQ : 0;
    const fcRatio = totalFc ? masteredFc / totalFc : 0;
    const lRatio = totalLessons ? doneLessons / totalLessons : 0;
    const weighted = (qRatio * 0.55 + lRatio * 0.25 + fcRatio * 0.2) * 100;
    fill.style.width = `${Math.max(2, Math.min(100, weighted)).toFixed(1)}%`;
  }
}

function markStateChanged(triggerSync = true) {
  app.state.updatedAt = Date.now();
  saveLocalState();
  updateTopStats();
  if (triggerSync && app.serverMode) {
    clearTimeout(app.syncTimer);
    app.syncTimer = setTimeout(() => {
      pushProgressToServer(false);
    }, 600);
  }
}

async function probeAndSyncInitial() {
  if (window.location.protocol === 'file:') {
    app.serverMode = false;
    app.syncStatus = 'offline';
    app.syncError = 'file:// 协议下仅使用本地浏览器存储';
    if (!app.deviceId) app.deviceId = 'local';
    updateSyncUI();
    return;
  }

  try {
    const infoResp = await fetch('./api/info', { cache: 'no-store' });
    if (!infoResp.ok) throw new Error(`HTTP ${infoResp.status}`);
    const info = await infoResp.json();
    if (!info || !info.ok) throw new Error('Invalid /api/info');

    app.serverMode = true;
    app.devices = Array.isArray(info.devices) ? info.devices : [];
    if (!app.deviceId) {
      app.deviceId = info.defaultDeviceId || 'pc';
      localStorage.setItem(STORAGE_DEVICE_KEY, app.deviceId);
    }

    const progResp = await fetch('./api/progress', { cache: 'no-store' });
    if (progResp.ok) {
      const prog = await progResp.json();
      if (prog && prog.ok && prog.merged) {
        app.state = mergeStates(app.state, prog.merged);
        saveLocalState();
        applyThemeAndFont();
        if (Array.isArray(prog.devices)) app.devices = prog.devices;
      }
    }

    app.syncStatus = 'online';
    app.syncError = '';
    updateTopStats();
    updateSyncUI();
  } catch (err) {
    app.serverMode = false;
    app.syncStatus = 'offline';
    app.syncError = err?.message || '未检测到本地 Python 同步服务';
    if (!app.deviceId) app.deviceId = 'local';
    updateSyncUI();
  }
}

async function pushProgressToServer(manual = false) {
  if (window.location.protocol === 'file:') {
    if (manual) showToast('file:// 协议不支持网络同步，请用 start_pc.bat 打开');
    return;
  }
  app.syncStatus = 'syncing';
  updateSyncUI();

  try {
    const deviceId = (app.deviceId || 'pc').replace(/[^A-Za-z0-9_-]/g, '') || 'pc';
    const resp = await fetch('./api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId,
        updatedAt: app.state.updatedAt || Date.now(),
        state: app.state,
      }),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (data && data.ok) {
      app.serverMode = true;
      app.syncStatus = 'online';
      app.syncError = '';
      if (data.merged) {
        app.state = mergeStates(app.state, data.merged);
        saveLocalState();
        applyThemeAndFont();
      }
      if (Array.isArray(data.devices)) app.devices = data.devices;
      updateTopStats();
      updateSyncUI();
      if (app.tab === 'sync') renderSync();
      if (manual) showToast(`同步完成 (${deviceId})`);
    }
  } catch (err) {
    app.syncStatus = 'offline';
    app.syncError = err?.message || '同步失败';
    updateSyncUI();
    if (manual) showToast('同步失败：未连接本地服务');
  }
}

/* ---------------- Data Fetching & Normalization ---------------- */
async function fetchJsonSafe(path) {
  const resp = await fetch(path, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`${path} -> HTTP ${resp.status}`);
  return resp.json();
}

function normalizePdfRefs(rawRefs) {
  if (!rawRefs) return [];
  if (Array.isArray(rawRefs)) return rawRefs.filter((r) => r && r.file);
  if (typeof rawRefs === 'object') {
    const list = [];
    for (const key of Object.keys(rawRefs)) {
      const val = rawRefs[key];
      if (Array.isArray(val)) {
        val.forEach((item) => { if (item && item.file) list.push(item); });
      } else if (val && typeof val === 'object' && val.file) {
        list.push(val);
      }
    }
    return list;
  }
  return [];
}

function renderPdfChip(ref, fallbackLabel = '') {
  if (!ref || !ref.file) return '';
  const page = Number(ref.page ?? ref.pdf_page ?? 1) || 1;
  const printed = ref.printed_page ?? '';
  const label = ref.label || fallbackLabel || `${ref.file.split('/').pop()} P.${page}`;
  return `<button type="button" class="pdf-chip"
    data-pdf-file="${escHtml(ref.file)}"
    data-pdf-page="${page}"
    data-pdf-printed-page="${escHtml(printed)}"
    data-pdf-label="${escHtml(label)}">${escHtml(label)}</button>`;
}

async function loadAllDatasets() {
  const banner = document.getElementById('bootBanner');
  const targets = [
    ['toc', './data/textbook_toc.json'],
    ['slides', './data/slides_index.json'],
    ['curriculum', './data/curriculum.json'],
    ['questions', './data/questions.json'],
    ['manuals', './data/manuals.json'],
    ['flashcards', './data/flashcards.json'],
    ['templates', './data/templates.json'],
  ];

  const results = await Promise.allSettled(targets.map(([, url]) => fetchJsonSafe(url)));
  const missing = [];

  results.forEach((res, idx) => {
    const [key, url] = targets[idx];
    if (res.status === 'fulfilled') {
      const val = res.value;
      app.data.loadedFlags[key] = true;
      if (key === 'toc') {
        app.data.toc = val;
      } else if (key === 'slides') {
        app.data.slides = val;
      } else if (key === 'curriculum') {
        app.data.curriculum = val;
      } else if (key === 'questions') {
        app.data.questions = Array.isArray(val) ? val : (val.questions || val.items || []);
        app.data.questionById = new Map(app.data.questions.map((q) => [q.id, q]));
      } else if (key === 'manuals') {
        app.data.manuals = Array.isArray(val) ? val : (val.manuals || val.items || []);
      } else if (key === 'flashcards') {
        app.data.flashcards = Array.isArray(val) ? val : (val.flashcards || val.items || val.cards || []);
      } else if (key === 'templates') {
        app.data.templates = Array.isArray(val) ? val : (val.items || val.templates || []);
      }
    } else {
      app.data.loadedFlags[key] = false;
      missing.push(`${url} (${res.reason?.message || '加载失败'})`);
    }
  });

  if (banner) {
    if (missing.length === 0) {
      banner.classList.add('hidden');
    } else if (window.location.protocol === 'file:') {
      banner.innerHTML = `<div class="boot-title">FILE:// PROTOCOL BLOCKED</div>
        <div class="boot-sub">当前通过 <code>file://</code> 直接打开，浏览器阻止读取 <code>data/*.json</code>。请双击 <code>start_pc.bat</code> 或 Termux 运行 <code>bash start_termux.sh</code> 打开。</div>`;
    } else {
      banner.innerHTML = `<div class="boot-title">部分数据文件尚未就绪 (${missing.length}/7)</div>
        <div class="boot-sub">${missing.map(escHtml).join('<br>')}</div>`;
    }
  }

  updateTopStats();
  renderCurrentTab();
}

/* ---------------- Tab Routing ---------------- */
function syncTabActiveClasses(tabName) {
  document.querySelectorAll('.nav-btn[data-tab], .bnav-btn[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `pane-${tabName}`);
  });
}

function switchTab(tabName, { recordHistory = true } = {}) {
  if (app.ui.appearanceOpen) setAppearanceOpen(false, { fromPopstate: true });
  if (app.ui.quizAdvOpen) setQuizAdvOpen(false, { fromPopstate: true });

  if (recordHistory && tabName !== app.tab) {
    pushViewHistory(captureCurrentViewSnapshot());
  }
  app.tab = tabName;
  syncTabActiveClasses(tabName);
  renderCurrentTab();
  updateTopbarChrome();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderCurrentTab() {
  if (app.tab === 'curriculum') renderCurriculum();
  else if (app.tab === 'visualizers') renderVisualizers();
  else if (app.tab === 'quiz') renderQuiz();
  else if (app.tab === 'library') renderLibrary();
  else if (app.tab === 'flashcards') renderFlashcards();
  else if (app.tab === 'sync') renderSync();
}

/* ---------------- 01 Curriculum (Compact Swiss Stage Rail + Partial Updates) ---------------- */
function renderLessonCardHtml(stage, les, lidx) {
  const rec = app.state.lessons[les.id] || {};
  const lUi = app.ui.lessonOpen[les.id] || { example: false, stepIdx: 0 };
  const we = les.worked_example || null;
  const steps = Array.isArray(we?.walkthrough_steps) ? we.walkthrough_steps : [];
  const stepIdx = Math.min(Math.max(0, lUi.stepIdx || 0), Math.max(0, steps.length - 1));
  const mc = les.mini_check || null;
  const userChoice = rec.miniChoice;

  const mcHtml = mc
    ? `<div class="lesson-step-block">
        <div class="lesson-step-label">03 // 1分钟热身小测</div>
        <div style="font-weight:700;margin-bottom:8px;">${renderInlineMd(mc.q || '')}</div>
        <div class="opt-list">
          ${(mc.choices || [])
            .map((c, ci) => {
              let cls = 'opt-btn';
              if (userChoice !== undefined && userChoice !== null) {
                if (ci === mc.correct) cls += userChoice === ci ? ' selected-ok' : ' reveal-ok';
                else if (ci === userChoice) cls += ' selected-bad';
              }
              const letter = String.fromCharCode(65 + ci);
              return `<button type="button" class="${cls}" data-mc-lesson="${escHtml(les.id)}" data-mc-choice="${ci}">
                <span class="opt-key">${letter}</span>
                <span>${renderInlineMd(c)}</span>
              </button>`;
            })
            .join('')}
        </div>
        ${
          userChoice !== undefined && userChoice !== null
            ? `<div class="disc-panel"><strong>${userChoice === mc.correct ? '回答正确' : '再对照一下'}：</strong>${renderInlineMd(mc.explain || '')}</div>`
            : ''
        }
      </div>`
    : '';

  const pitfallsHtml = Array.isArray(les.pitfalls) && les.pitfalls.length
    ? `<ul class="pitfall-list">${les.pitfalls.map((p) => `<li>${renderInlineMd(p)}</li>`).join('')}</ul>`
    : '';

  const exHtml = we
    ? `<div class="lesson-step-block">
        <div class="lesson-step-label">02 // 课本例题步进拆解</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          <button type="button" class="btn btn-sm ${lUi.example ? 'btn-primary' : ''}" data-toggle-example="${escHtml(les.id)}">
            ${lUi.example ? '收起例题拆解' : `点开课本例题：${escHtml(we.title || '步进拆解')}`}
          </button>
          ${we.source_ref ? renderPdfChip(we.source_ref) : ''}
        </div>
        ${
          lUi.example
            ? `<div class="walkthrough-box">
                <div style="font-weight:800;margin-bottom:6px;">${escHtml(we.title || '')}</div>
                ${we.code_html || (we.code_raw ? `<pre><code>${escHtml(we.code_raw)}</code></pre>` : '')}
                ${
                  steps.length
                    ? `<div class="walk-step-text">
                        <div class="tabular muted" style="font-size:0.78em;font-weight:800;margin-bottom:4px;">STEP ${stepIdx + 1} / ${steps.length}</div>
                        <div>${renderInlineMd(steps[stepIdx])}</div>
                      </div>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm" data-walk-lesson="${escHtml(les.id)}" data-walk-dir="-1" ${stepIdx === 0 ? 'disabled' : ''}>← 上一步</button>
                        <button type="button" class="btn btn-sm btn-primary" data-walk-lesson="${escHtml(les.id)}" data-walk-dir="1" ${stepIdx >= steps.length - 1 ? 'disabled' : ''}>下一步 →</button>
                      </div>`
                    : ''
                }
              </div>`
            : ''
        }
      </div>`
    : '';

  return `<article class="lesson-card" id="lesson-${escHtml(les.id)}" data-lesson-idx="${lidx}">
    <div class="lesson-head">
      <div style="min-width:0;">
        <span class="tag tag-dark tabular">L${escHtml(stage.code)}.${lidx + 1}</span>
        <strong style="margin-left:6px;">${escHtml(les.title || '')}</strong>
      </div>
      <button type="button" class="btn btn-sm ${rec.completed ? 'btn-ok' : ''}" data-complete-lesson="${escHtml(les.id)}">
        ${rec.completed ? '✓ 已通关' : '标记通关'}
      </button>
    </div>
    <div class="lesson-body">
      <div class="lesson-step-block">
        <div class="lesson-step-label">01 // 考纲与大白话核心</div>
        ${les.why_exam ? `<p style="margin:4px 0;"><strong>为什么必考：</strong>${renderInlineMd(les.why_exam)}</p>` : ''}
        ${les.core_idea ? `<p style="margin:4px 0;"><strong>大白话核心：</strong>${renderInlineMd(les.core_idea)}</p>` : ''}
        ${pitfallsHtml ? `<div style="margin-top:6px;"><strong>高频避坑：</strong>${pitfallsHtml}</div>` : ''}
      </div>
      ${exHtml}
      ${mcHtml}
    </div>
  </article>`;
}

function updateSingleLessonCard(lid) {
  const stages = app.data.curriculum?.stages || [];
  const activeIdx = Math.min(stages.length - 1, Math.max(0, app.ui.activeStageIdx));
  const stage = stages[activeIdx];
  if (!stage) return;
  const lessons = stage.lessons || [];
  const lidx = lessons.findIndex((l) => l.id === lid);
  if (lidx < 0) return;

  const existing = document.getElementById(`lesson-${lid}`);
  if (existing) {
    existing.outerHTML = renderLessonCardHtml(stage, lessons[lidx], lidx);
  }
  // Update active stage rail badge
  const done = lessons.filter((l) => app.state.lessons[l.id]?.completed).length;
  const pill = document.querySelector(`.stage-pill[data-stage-idx="${activeIdx}"] .stage-pill-prog`);
  if (pill) {
    pill.textContent = `${done}/${lessons.length}`;
    pill.classList.toggle('done', lessons.length > 0 && done === lessons.length);
  }
}

function renderCurriculum() {
  const pane = document.getElementById('pane-curriculum');
  if (!pane) return;

  const stages = app.data.curriculum?.stages || [];
  if (!stages.length) {
    pane.innerHTML = `<div class="card">课程数据 <code>data/curriculum.json</code> 暂未加载或为空。</div>`;
    return;
  }

  const activeIdx = Math.min(stages.length - 1, Math.max(0, app.ui.activeStageIdx));
  const stage = stages[activeIdx];
  const lessons = stage.lessons || [];

  const railHtml = stages
    .map((st, idx) => {
      const code = st.code || String(idx).padStart(2, '0');
      const shortName = STAGE_SHORT_NAMES[code] || String(st.title || '').split(/[：:]/)[0].slice(0, 5);
      const ls = st.lessons || [];
      const done = ls.filter((l) => app.state.lessons[l.id]?.completed).length;
      const allDone = ls.length > 0 && done === ls.length;
      return `<button type="button" class="stage-pill ${idx === activeIdx ? 'active' : ''}" data-stage-idx="${idx}">
        <span class="stage-pill-code tabular">${escHtml(code)}</span>
        <span class="stage-pill-name">${escHtml(shortName)}</span>
        <span class="stage-pill-prog tabular ${allDone ? 'done' : ''}">${done}/${ls.length}</span>
      </button>`;
    })
    .join('');

  const tbChips = (stage.textbook_refs || []).map((r) => renderPdfChip(r)).join('');
  const slideChips = (stage.slide_refs || []).map((r) => renderPdfChip(r)).join('');
  const vizBtns = (stage.visualizer_ids || [])
    .map((vid) => {
      const meta = VISUALIZERS.find((v) => v.id === vid);
      return `<button type="button" class="btn btn-sm" data-open-viz="${escHtml(vid)}">图解：${escHtml(meta ? meta.title.split('：')[0].slice(0, 12) : vid)}</button>`;
    })
    .join('');

  const linkedIds = stage.linked_question_ids || [];
  const lessonsHtml = lessons.map((les, lidx) => renderLessonCardHtml(stage, les, lidx)).join('');

  pane.innerHTML = `
    <div class="stage-rail" id="stageRail" role="tablist" aria-label="8关课程导航">${railHtml}</div>

    <div class="stage-summary-strip card card-strict">
      <div class="stage-summary-head">
        <div style="min-width:0;">
          <div class="tag-row" style="margin-bottom:4px;">
            <span class="tag tag-accent tabular">STAGE ${escHtml(stage.code)}</span>
            <span class="tag tabular">${escHtml(stage.exam_weight || '')}</span>
          </div>
          <h2 class="card-title">${escHtml(stage.title || '')}</h2>
        </div>
        <button type="button" class="btn btn-accent btn-sm" data-goto-stage-quiz="${activeIdx}" ${linkedIds.length ? '' : 'disabled'}>
          直通真题 (${linkedIds.length}题) →
        </button>
      </div>
      <p class="stage-goal">${renderInlineMd(stage.goal || '')}</p>
      <details class="stage-refs-details" ${window.innerWidth >= 900 ? 'open' : ''}>
        <summary class="stage-refs-summary">原书精读 · 对应课件 · 交互图解快捷入口</summary>
        <div class="stage-refs-body">
          ${tbChips ? `<div class="ref-line"><span class="ref-lbl">原书</span><div>${tbChips}</div></div>` : ''}
          ${slideChips ? `<div class="ref-line"><span class="ref-lbl">课件</span><div>${slideChips}</div></div>` : ''}
          ${vizBtns ? `<div class="ref-line"><span class="ref-lbl">实验</span><div style="display:flex;flex-wrap:wrap;gap:6px;">${vizBtns}</div></div>` : ''}
        </div>
      </details>
    </div>

    <div id="curriculumLessonsHost">${lessonsHtml}</div>

    <div class="card">
      <div class="card-hdr">
        <h3 class="card-title">04 // 本关直通真题 (${linkedIds.length} 道)</h3>
        <button type="button" class="btn btn-primary btn-sm" data-goto-stage-quiz="${activeIdx}" ${linkedIds.length ? '' : 'disabled'}>
          集中刷本关真题 →
        </button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${linkedIds.map((qid) => {
          const rec = app.state.questions[qid];
          let cls = 'btn btn-sm tabular';
          if (rec?.isRight === true) cls += ' btn-ok';
          else if (rec?.wrong) cls += ' btn-bad';
          return `<button type="button" class="${cls}" data-jump-qid="${escHtml(qid)}">${escHtml(qid)}</button>`;
        }).join('')}
      </div>
    </div>
  `;

  // Auto scroll active stage pill cleanly into horizontal rail
  const activePill = pane.querySelector('.stage-pill.active');
  if (activePill && typeof activePill.scrollIntoView === 'function') {
    activePill.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
  }
}

function bindCurriculumDelegation() {
  const pane = document.getElementById('pane-curriculum');
  if (!pane) return;

  pane.addEventListener('click', (e) => {
    const stageBtn = e.target.closest('[data-stage-idx]');
    if (stageBtn) {
      app.ui.activeStageIdx = Number(stageBtn.dataset.stageIdx) || 0;
      renderCurriculum();
      return;
    }

    const exBtn = e.target.closest('[data-toggle-example]');
    if (exBtn) {
      const lid = exBtn.dataset.toggleExample;
      const cur = app.ui.lessonOpen[lid] || { example: false, stepIdx: 0 };
      app.ui.lessonOpen[lid] = { ...cur, example: !cur.example };
      updateSingleLessonCard(lid);
      return;
    }

    const walkBtn = e.target.closest('[data-walk-lesson]');
    if (walkBtn) {
      const lid = walkBtn.dataset.walkLesson;
      const dir = Number(walkBtn.dataset.walkDir) || 0;
      const cur = app.ui.lessonOpen[lid] || { example: true, stepIdx: 0 };
      app.ui.lessonOpen[lid] = { ...cur, example: true, stepIdx: Math.max(0, (cur.stepIdx || 0) + dir) };
      updateSingleLessonCard(lid);
      return;
    }

    const mcBtn = e.target.closest('[data-mc-lesson]');
    if (mcBtn) {
      const lid = mcBtn.dataset.mcLesson;
      const ci = Number(mcBtn.dataset.mcChoice);
      const prev = app.state.lessons[lid] || {};
      app.state.lessons[lid] = { ...prev, miniChoice: ci, updatedAt: Date.now() };
      markStateChanged(true);
      updateSingleLessonCard(lid);
      return;
    }

    const doneBtn = e.target.closest('[data-complete-lesson]');
    if (doneBtn) {
      const lid = doneBtn.dataset.completeLesson;
      const prev = app.state.lessons[lid] || {};
      app.state.lessons[lid] = { ...prev, completed: !prev.completed, updatedAt: Date.now() };
      markStateChanged(true);
      updateSingleLessonCard(lid);
      return;
    }

    const vizBtn = e.target.closest('[data-open-viz]');
    if (vizBtn) {
      app.ui.activeVizId = vizBtn.dataset.openViz;
      switchTab('visualizers');
      return;
    }

    const stages = app.data.curriculum?.stages || [];
    const activeIdx = Math.min(stages.length - 1, Math.max(0, app.ui.activeStageIdx));
    const stage = stages[activeIdx];
    const linkedIds = stage?.linked_question_ids || [];

    const stageQuizBtn = e.target.closest('[data-goto-stage-quiz]');
    if (stageQuizBtn && linkedIds.length) {
      pushViewHistory(captureCurrentViewSnapshot());
      app.ui.quizFilter = {
        topic: 'all',
        era: 'all',
        qtype: 'all',
        exam: 'all',
        status: 'all',
        search: '',
        qids: linkedIds.slice(),
        stageLabel: `Stage ${stage.code} 关联真题`,
      };
      app.ui.quizMode = 'list';
      app.ui.quizPage = 1;
      app.ui.quizFocusIdx = 0;
      switchTab('quiz', { recordHistory: false });
      return;
    }

    const jumpBtn = e.target.closest('[data-jump-qid]');
    if (jumpBtn && linkedIds.length) {
      const qid = jumpBtn.dataset.jumpQid;
      pushViewHistory(captureCurrentViewSnapshot());
      app.ui.quizFilter = {
        topic: 'all',
        era: 'all',
        qtype: 'all',
        exam: 'all',
        status: 'all',
        search: '',
        qids: linkedIds.slice(),
        stageLabel: `Stage ${stage.code} 关联真题`,
      };
      const idx = linkedIds.indexOf(qid);
      app.ui.quizMode = 'focus';
      app.ui.quizFocusIdx = idx >= 0 ? idx : 0;
      switchTab('quiz', { recordHistory: false });
    }
  });
}

/* ---------------- 02 Visualizers ---------------- */
function renderVisualizers() {
  const pane = document.getElementById('pane-visualizers');
  if (!pane) return;

  const tabsHtml = VISUALIZERS
    .map((v, i) => `<button type="button" class="chip-btn ${v.id === app.ui.activeVizId ? 'active' : ''}" data-viz-select="${v.id}">
      <span class="tabular chip-num">0${i + 1}</span>${escHtml(v.title.split('：')[0])}
    </button>`)
    .join('');

  pane.innerHTML = `
    <div class="chip-rail" style="margin-bottom:12px;">${tabsHtml}</div>
    <div id="vizStageHost"></div>
  `;

  pane.querySelectorAll('[data-viz-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.ui.activeVizId = btn.dataset.vizSelect;
      renderVisualizers();
    });
  });

  mountVisualizer(document.getElementById('vizStageHost'), app.ui.activeVizId);
}

/* ---------------- 03 Quiz (Quick Chips + Stable Search + In-Place Card Update + Focus Thumb Bar) ---------------- */
function getFilteredQuestions() {
  const all = app.data.questions || [];
  const f = app.ui.quizFilter;
  const kw = (f.search || '').trim().toLowerCase();

  return all.filter((q) => {
    if (Array.isArray(f.qids) && f.qids.length > 0 && !f.qids.includes(q.id)) return false;
    if (f.topic !== 'all' && !(q.topics || []).includes(f.topic)) return false;
    if (f.era !== 'all' && q.era !== f.era) return false;
    if (f.qtype !== 'all' && q.question_type !== f.qtype) return false;
    if (f.exam !== 'all' && q.exam_id !== f.exam) return false;

    const rec = app.state.questions[q.id];
    if (f.status === 'todo' && rec?.done) return false;
    if (f.status === 'wrong' && !rec?.wrong) return false;
    if (f.status === 'starred' && !rec?.starred) return false;
    if (f.status === 'high_freq' && q.importance !== 'high' && (q.frequency_count?.total || 0) < 2) return false;

    if (kw) {
      const hay = `${q.id} ${q.stem || ''} ${q.stem_html || ''} ${q.cluster_label || ''} ${(q.topics || []).join(' ')} ${(q.subtopics || []).join(' ')}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

function getActiveQuickChip() {
  const f = app.ui.quizFilter;
  if (f.qids && f.qids.length) return 'stage';
  if (f.status === 'high_freq' && f.era === 'all') return 'high_freq';
  if (f.status === 'wrong' && f.era === 'all') return 'wrong';
  if (f.status === 'todo' && f.era === 'all') return 'todo';
  if (f.status === 'starred' && f.era === 'all') return 'starred';
  if (f.era === 'OOP_recent' && f.status === 'all') return 'oop_recent';
  if (f.era === 'all' && f.status === 'all' && f.topic === 'all' && f.qtype === 'all' && f.exam === 'all') return 'all';
  return 'custom';
}

function countAdvancedFilters() {
  const f = app.ui.quizFilter;
  let c = 0;
  if (f.topic !== 'all') c += 1;
  if (f.qtype !== 'all') c += 1;
  if (f.exam !== 'all') c += 1;
  if (f.era === 'CPP2_early') c += 1;
  return c;
}

function renderQuestionCard(q, indexNum) {
  const rec = app.state.questions[q.id] || {};
  const disc = app.ui.quizDisclosure[q.id] || {};
  const vizOpen = Boolean(app.ui.quizVizOpen[q.id]);
  const typeLbl = TYPE_LABELS[q.question_type] || q.question_type;
  const rawStem = q.stem_html || `<p>${escHtml(q.stem || '')}</p>`;
  const cleanStem = (q.question_type === 'true_false' || q.question_type === 'choice')
    ? stripSpoilerMarkers(rawStem)
    : rawStem;

  let interactiveHtml = '';
  if (q.question_type === 'true_false') {
    const ans = String(q.answer_key || q.answer || '').trim();
    const correctIsTrue = ans === '√' || ans === 'T' || ans === '对' || ans === '正确' || ans.toLowerCase() === 'true';
    const picked = rec.userAns;
    const tCls = picked === 'T' ? (correctIsTrue ? 'opt-btn selected-ok' : 'opt-btn selected-bad') : (picked ? (correctIsTrue ? 'opt-btn reveal-ok' : 'opt-btn') : 'opt-btn');
    const fCls = picked === 'F' ? (!correctIsTrue ? 'opt-btn selected-ok' : 'opt-btn selected-bad') : (picked ? (!correctIsTrue ? 'opt-btn reveal-ok' : 'opt-btn') : 'opt-btn');

    interactiveHtml = `<div class="tf-row">
      <button type="button" class="${tCls}" data-tf-qid="${escHtml(q.id)}" data-tf-val="T">
        <span class="opt-key">√</span><span>正确 (True)</span>
      </button>
      <button type="button" class="${fCls}" data-tf-qid="${escHtml(q.id)}" data-tf-val="F">
        <span class="opt-key">×</span><span>错误 (False)</span>
      </button>
    </div>`;
  } else if (q.question_type === 'choice' && Array.isArray(q.options) && q.options.length) {
    const correctKey = String(q.answer_key || q.answer || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
    const picked = rec.userAns;
    interactiveHtml = `<div class="opt-list">
      ${q.options
        .map((opt, idx) => {
          const key = typeof opt === 'object' ? String(opt.key || String.fromCharCode(65 + idx)).toUpperCase() : String.fromCharCode(65 + idx);
          const textHtml = typeof opt === 'object' ? (opt.html || escHtml(opt.text || opt.label || '')) : escHtml(String(opt));
          let cls = 'opt-btn';
          if (picked) {
            if (key === picked) cls += key === correctKey ? ' selected-ok' : ' selected-bad';
            else if (key === correctKey) cls += ' reveal-ok';
          }
          return `<button type="button" class="${cls}" data-ch-qid="${escHtml(q.id)}" data-ch-key="${escHtml(key)}">
            <span class="opt-key">${escHtml(key)}</span>
            <span>${textHtml}</span>
          </button>`;
        })
        .join('')}
    </div>`;
  } else {
    interactiveHtml = `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;">
      <button type="button" class="btn btn-sm ${rec.done && !rec.wrong ? 'btn-ok' : ''}" data-self-qid="${escHtml(q.id)}" data-self-ok="1">✓ 已掌握/做对</button>
      <button type="button" class="btn btn-sm ${rec.wrong ? 'btn-bad' : ''}" data-self-qid="${escHtml(q.id)}" data-self-ok="0">✗ 标记不会/入错题</button>
    </div>`;
  }

  const refs = normalizePdfRefs(q.refs);
  const refsHtml = refs.map((r) => renderPdfChip(r)).join('');

  const vizBtn = q.visualizer_id
    ? `<button type="button" class="btn btn-sm ${vizOpen ? 'btn-primary' : ''}" data-q-viz="${escHtml(q.id)}">${vizOpen ? '收起图解' : '呼出图解'}</button>`
    : '';

  const freqTotal = q.frequency_count?.total || 1;
  const statusTag = rec.isRight === true
    ? '<span class="tag tag-ok">已答对</span>'
    : (rec.wrong ? '<span class="tag tag-bad">错题本</span>' : '');

  const answerHtml = q.answer_html || (q.answer ? `<pre><code>${escHtml(q.answer)}</code></pre>` : '');
  const explHtml = q.explanation_html || (q.explanation ? `<p>${escHtml(q.explanation)}</p>` : '');
  const cppBlock = q.cpp_code
    ? `<div style="margin-top:8px;">
        <button type="button" class="btn btn-sm" data-disc-qid="${escHtml(q.id)}" data-disc-layer="cpp">${disc.cpp ? '收起 g++ 实测源码' : '展开可运行 g++ 实测源码'}</button>
        ${disc.cpp ? `<pre><code>${escHtml(q.cpp_code)}</code></pre>` : ''}
      </div>`
    : '';

  return `<article class="q-card" id="qcard-${escHtml(q.id)}" data-qid="${escHtml(q.id)}" data-qindex="${indexNum}">
    <div class="q-head">
      <div class="tag-row">
        <span class="tag tag-dark tabular">#${indexNum} · ${escHtml(q.id)}</span>
        <span class="tag tabular">${escHtml(q.exam_id || '')}</span>
        <span class="tag tag-accent">${escHtml(typeLbl)}</span>
        <span class="tag tabular">${q.points || 0} 分</span>
        ${freqTotal >= 2 ? `<span class="tag tag-accent tabular">高频 ×${freqTotal}</span>` : ''}
        ${statusTag}
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="btn btn-sm btn-star ${rec.starred ? 'active' : ''}" data-star-qid="${escHtml(q.id)}">
          ${rec.starred ? '★ 已收藏' : '☆ 收藏'}
        </button>
      </div>
    </div>

    ${q.cluster_label ? `<div class="muted" style="font-size:0.8em;margin-bottom:8px;">考向聚类：${escHtml(q.cluster_label)}</div>` : ''}

    <div class="q-stem">${cleanStem}</div>
    ${interactiveHtml}

    <div class="disc-bar">
      <button type="button" class="btn btn-sm disc-btn ${disc.h1 ? 'active' : ''}" data-disc-qid="${escHtml(q.id)}" data-disc-layer="h1">01 提示</button>
      <button type="button" class="btn btn-sm disc-btn ${disc.h2 ? 'active' : ''}" data-disc-qid="${escHtml(q.id)}" data-disc-layer="h2">02 避坑</button>
      <button type="button" class="btn btn-sm disc-btn ${disc.ans ? 'active' : ''}" data-disc-qid="${escHtml(q.id)}" data-disc-layer="ans">03 解析与实测</button>
    </div>

    ${disc.h1 ? `<div class="disc-panel"><strong>01 概念提示：</strong>${renderInlineMd(q.hint1 || (q.topics || []).join(' / ') || '结合本题涉及的类/内存规则分析。')}</div>` : ''}
    ${disc.h2 ? `<div class="disc-panel"><strong>02 思路与避坑：</strong>${renderInlineMd(q.hint2 || '先检查对象构造/析构时机、const 修饰与指针所有权。')}</div>` : ''}
    ${disc.ans ? `<div class="disc-panel">
      <div><strong>参考答案：</strong></div>
      ${answerHtml}
      ${explHtml ? `<div style="margin-top:8px;"><strong>详细解析：</strong>${explHtml}</div>` : ''}
      ${cppBlock}
    </div>` : ''}

    <div class="q-footer">
      <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
        ${refsHtml || '<span class="muted" style="font-size:0.8em;">暂无原书/原卷页码索引</span>'}
      </div>
      <div>${vizBtn}</div>
    </div>

    ${vizOpen && q.visualizer_id ? `<div class="q-inline-viz" data-viz-mount="${escHtml(q.id)}" data-viz-id="${escHtml(q.visualizer_id)}"></div>` : ''}
  </article>`;
}

function updateFocusThumbBarState(q) {
  const bar = document.getElementById('quizFocusThumbBar');
  if (!bar || !q) return;
  const disc = app.ui.quizDisclosure[q.id] || {};
  bar.querySelectorAll('[data-thumb-disc]').forEach((btn) => {
    const layer = btn.dataset.thumbDisc;
    btn.classList.toggle('active', Boolean(disc[layer]));
  });
}

function updateSingleQuestionCard(qid) {
  const q = app.data.questionById.get(qid);
  const existing = document.getElementById(`qcard-${qid}`);
  if (!q || !existing) return;

  const indexNum = Number(existing.dataset.qindex) || 1;
  const tpl = document.createElement('template');
  tpl.innerHTML = renderQuestionCard(q, indexNum).trim();
  const nextCard = tpl.content.firstElementChild;
  existing.replaceWith(nextCard);

  // Mount inline visualizer only inside this updated card if open
  if (app.ui.quizVizOpen[qid] && q.visualizer_id) {
    const host = nextCard.querySelector('[data-viz-mount]');
    if (host) mountVisualizer(host, q.visualizer_id);
  }

  // Sync focus thumb bar & jump dot status without touching page scroll
  if (app.ui.quizMode === 'focus') {
    updateFocusThumbBarState(q);
    const dot = document.querySelector(`.jump-dot[data-focus-qid="${CSS.escape(qid)}"]`);
    if (dot) {
      const rec = app.state.questions[qid];
      dot.classList.toggle('ok', rec?.isRight === true);
      dot.classList.toggle('bad', Boolean(rec?.wrong));
    }
  }
}

function renderQuizListOnly() {
  const host = document.getElementById('quizListHost');
  if (!host) return;

  const all = app.data.questions || [];
  const filtered = getFilteredQuestions();
  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  app.ui.quizPage = Math.min(totalPages, Math.max(1, app.ui.quizPage));
  app.ui.quizFocusIdx = Math.min(Math.max(0, filtered.length - 1), Math.max(0, app.ui.quizFocusIdx));

  const hitBadge = document.getElementById('qfHitCount');
  if (hitBadge) hitBadge.textContent = `${filtered.length}/${all.length} 题`;

  if (!filtered.length) {
    host.innerHTML = '<div class="card">当前筛选条件下没有匹配题目，请点击“重置筛选”或切换上方芯片。</div>';
    return;
  }

  if (app.ui.quizMode === 'focus') {
    const q = filtered[app.ui.quizFocusIdx];
    const disc = app.ui.quizDisclosure[q.id] || {};
    const dotsHtml = app.ui.quizJumpOpen
      ? `<div class="jump-grid">
          ${filtered
            .map((item, idx) => {
              const rec = app.state.questions[item.id];
              let cls = 'jump-dot';
              if (idx === app.ui.quizFocusIdx) cls += ' cur';
              else if (rec?.isRight === true) cls += ' ok';
              else if (rec?.wrong) cls += ' bad';
              return `<button type="button" class="${cls}" data-focus-idx="${idx}" data-focus-qid="${escHtml(item.id)}">${idx + 1}</button>`;
            })
            .join('')}
        </div>`
      : '';

    host.innerHTML = `
      <div class="focus-top-bar">
        <button type="button" class="btn btn-sm" id="btnFocusBackList">← 返回列表</button>
        <span class="tabular" style="font-weight:800;font-size:0.9em;">第 ${app.ui.quizFocusIdx + 1} / ${filtered.length} 题</span>
        <button type="button" class="btn btn-sm ${app.ui.quizJumpOpen ? 'btn-primary' : ''}" id="btnToggleJumpGrid">
          ${app.ui.quizJumpOpen ? '收起题号' : '题号速览'}
        </button>
      </div>
      ${dotsHtml}
      <div class="focus-card-swipe-wrap" id="focusSwipeWrap">
        ${renderQuestionCard(q, app.ui.quizFocusIdx + 1)}
      </div>
      <div class="focus-thumb-spacer"></div>
      <div class="focus-thumb-bar" id="quizFocusThumbBar" data-focus-qid="${escHtml(q.id)}">
        <button type="button" class="btn btn-sm focus-nav-btn" id="qFocusPrev" ${app.ui.quizFocusIdx <= 0 ? 'disabled' : ''}>← 上题</button>
        <div class="focus-disc-cluster">
          <button type="button" class="btn btn-sm disc-btn ${disc.h1 ? 'active' : ''}" data-thumb-disc="h1">01提示</button>
          <button type="button" class="btn btn-sm disc-btn ${disc.h2 ? 'active' : ''}" data-thumb-disc="h2">02避坑</button>
          <button type="button" class="btn btn-sm disc-btn ${disc.ans ? 'active' : ''}" data-thumb-disc="ans">03解析</button>
        </div>
        <button type="button" class="btn btn-sm btn-primary focus-nav-btn" id="qFocusNext" ${app.ui.quizFocusIdx >= filtered.length - 1 ? 'disabled' : ''}>下题 →</button>
      </div>
    `;
  } else {
    const start = (app.ui.quizPage - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);
    host.innerHTML = `
      ${slice.map((q, idx) => renderQuestionCard(q, start + idx + 1)).join('')}
      <div class="pager">
        <button type="button" class="btn btn-sm" id="qPagePrev" ${app.ui.quizPage <= 1 ? 'disabled' : ''}>← 上一页</button>
        <span class="tabular" style="font-weight:700;">第 ${app.ui.quizPage} / ${totalPages} 页 (共 ${filtered.length} 题)</span>
        <button type="button" class="btn btn-sm btn-primary" id="qPageNext" ${app.ui.quizPage >= totalPages ? 'disabled' : ''}>下一页 →</button>
      </div>
    `;
  }

  host.querySelectorAll('[data-viz-mount]').forEach((el) => {
    mountVisualizer(el, el.dataset.vizId);
  });
}

function syncQuizFilterControls() {
  const f = app.ui.quizFilter;
  const activeChip = getActiveQuickChip();
  document.querySelectorAll('[data-qchip]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.qchip === activeChip);
  });
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal('qfTopic', f.topic);
  setVal('qfEra', f.era);
  setVal('qfType', f.qtype);
  setVal('qfExam', f.exam);
  setVal('qfStatus', f.status);

  const advBtn = document.getElementById('btnToggleQuizAdv');
  if (advBtn) {
    const cnt = countAdvancedFilters();
    advBtn.textContent = cnt > 0 ? `筛选 (${cnt})` : '筛选';
  }
  document.querySelectorAll('[data-qmode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.qmode === app.ui.quizMode);
  });
}

function renderQuiz() {
  const pane = document.getElementById('pane-quiz');
  if (!pane) return;

  const all = app.data.questions || [];
  if (!all.length) {
    pane.innerHTML = `<div class="card">题库数据 <code>data/questions.json</code> 暂未加载或为空。</div>`;
    return;
  }

  const topicsSet = new Set();
  const examsSet = new Set();
  all.forEach((q) => {
    (q.topics || []).forEach((t) => topicsSet.add(t));
    if (q.exam_id) examsSet.add(q.exam_id);
  });
  const topics = Array.from(topicsSet).sort();
  const exams = Array.from(examsSet).sort().reverse();
  const f = app.ui.quizFilter;
  const activeChip = getActiveQuickChip();
  const advCnt = countAdvancedFilters();

  const stageBannerHtml = Array.isArray(f.qids) && f.qids.length
    ? `<div class="stage-quiz-banner">
        <button type="button" class="btn btn-sm" id="btnBackToCurriculum">← 返回课程</button>
        <span class="tabular" style="font-weight:800;font-size:0.86em;">${escHtml(f.stageLabel || '课程关联真题')} (${f.qids.length}题)</span>
        <button type="button" class="btn btn-sm" id="btnClearStageQids">查看全部题库</button>
      </div>`
    : '';

  pane.innerHTML = `
    ${stageBannerHtml}

    <div class="quiz-controls-shell">
      <div class="chip-rail" role="tablist" aria-label="快捷筛选">
        <button type="button" class="chip-btn ${activeChip === 'all' ? 'active' : ''}" data-qchip="all">全部 (${all.length})</button>
        <button type="button" class="chip-btn ${activeChip === 'oop_recent' ? 'active' : ''}" data-qchip="oop_recent">近10年OOP</button>
        <button type="button" class="chip-btn ${activeChip === 'high_freq' ? 'active' : ''}" data-qchip="high_freq">高频必考</button>
        <button type="button" class="chip-btn ${activeChip === 'wrong' ? 'active' : ''}" data-qchip="wrong">错题本</button>
        <button type="button" class="chip-btn ${activeChip === 'todo' ? 'active' : ''}" data-qchip="todo">未做</button>
        <button type="button" class="chip-btn ${activeChip === 'starred' ? 'active' : ''}" data-qchip="starred">收藏</button>
      </div>

      <div class="quiz-search-row">
        <input id="qfSearch" type="search" class="f-input quiz-search-input" placeholder="搜索题干 / 知识点 / 年份..." value="${escHtml(f.search)}">
        <button type="button" class="btn btn-sm ${app.ui.quizAdvOpen ? 'btn-primary' : ''}" id="btnToggleQuizAdv">
          ${advCnt > 0 ? `筛选 (${advCnt})` : '筛选'}
        </button>
        <div class="seg-group">
          <button type="button" class="seg-btn ${app.ui.quizMode === 'list' ? 'active' : ''}" data-qmode="list">列表</button>
          <button type="button" class="seg-btn ${app.ui.quizMode === 'focus' ? 'active' : ''}" data-qmode="focus">单题</button>
        </div>
        <span class="tag tag-dark tabular" id="qfHitCount">--</span>
      </div>

      <div class="quiz-adv-drawer ${app.ui.quizAdvOpen ? '' : 'hidden'}" id="qfAdvancedDrawer">
        <div class="filter-grid">
          <div>
            <label class="f-label" for="qfTopic">专题过滤</label>
            <select id="qfTopic" class="f-select">
              <option value="all">全部专题</option>
              ${topics.map((t) => `<option value="${escHtml(t)}" ${f.topic === t ? 'selected' : ''}>${escHtml(t)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="f-label" for="qfEra">试卷时代</label>
            <select id="qfEra" class="f-select">
              <option value="all" ${f.era === 'all' ? 'selected' : ''}>全部 16 套</option>
              <option value="OOP_recent" ${f.era === 'OOP_recent' ? 'selected' : ''}>近10年 OOP (2012-2022)</option>
              <option value="CPP2_early" ${f.era === 'CPP2_early' ? 'selected' : ''}>早期 CPP2 (2004-2011)</option>
            </select>
          </div>
          <div>
            <label class="f-label" for="qfType">题型</label>
            <select id="qfType" class="f-select">
              <option value="all">全部题型</option>
              ${Object.entries(TYPE_LABELS).map(([k, lbl]) => `<option value="${k}" ${f.qtype === k ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="f-label" for="qfExam">年份试卷</label>
            <select id="qfExam" class="f-select">
              <option value="all">全部年份</option>
              ${exams.map((ex) => `<option value="${escHtml(ex)}" ${f.exam === ex ? 'selected' : ''}>${escHtml(ex)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="f-label" for="qfStatus">做题状态</label>
            <select id="qfStatus" class="f-select">
              <option value="all" ${f.status === 'all' ? 'selected' : ''}>全部题目</option>
              <option value="todo" ${f.status === 'todo' ? 'selected' : ''}>仅未做</option>
              <option value="wrong" ${f.status === 'wrong' ? 'selected' : ''}>仅错题本</option>
              <option value="starred" ${f.status === 'starred' ? 'selected' : ''}>仅收藏</option>
              <option value="high_freq" ${f.status === 'high_freq' ? 'selected' : ''}>高频必考</option>
            </select>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
          <button type="button" class="btn btn-sm" id="qfReset">重置全部筛选</button>
          <button type="button" class="btn btn-sm btn-primary" id="qfCloseAdv">完成</button>
        </div>
      </div>
    </div>

    <div id="quizListHost"></div>
  `;

  // Bind search input ONCE on this shell — typing NEVER destroys #qfSearch!
  const searchEl = document.getElementById('qfSearch');
  if (searchEl) {
    let debounceTimer = null;
    searchEl.addEventListener('input', (e) => {
      clearTimeout(debounceTimer);
      const val = e.target.value;
      debounceTimer = setTimeout(() => {
        app.ui.quizFilter.search = val;
        app.ui.quizPage = 1;
        app.ui.quizFocusIdx = 0;
        renderQuizListOnly();
      }, 180);
    });
  }

  // Bind select filters (only re-render #quizListHost, never re-render shell)
  const bindSel = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('change', (e) => {
      app.ui.quizFilter[key] = e.target.value;
      app.ui.quizFilter.qids = null;
      app.ui.quizFilter.stageLabel = '';
      app.ui.quizPage = 1;
      app.ui.quizFocusIdx = 0;
      syncQuizFilterControls();
      renderQuizListOnly();
    });
  };
  bindSel('qfTopic', 'topic');
  bindSel('qfEra', 'era');
  bindSel('qfType', 'qtype');
  bindSel('qfExam', 'exam');
  bindSel('qfStatus', 'status');

  renderQuizListOnly();
  updateTopbarChrome();
}

function bindQuizDelegation() {
  const pane = document.getElementById('pane-quiz');
  if (!pane) return;

  pane.addEventListener('click', (e) => {
    // Stage quiz banner buttons
    if (e.target.closest('#btnBackToCurriculum')) {
      triggerInAppBack();
      return;
    }
    if (e.target.closest('#btnClearStageQids')) {
      app.ui.quizFilter.qids = null;
      app.ui.quizFilter.stageLabel = '';
      app.ui.quizPage = 1;
      app.ui.quizFocusIdx = 0;
      renderQuiz();
      return;
    }

    // Quick filter chips
    const qchip = e.target.closest('[data-qchip]');
    if (qchip) {
      const kind = qchip.dataset.qchip;
      const keepSearch = app.ui.quizFilter.search || '';
      app.ui.quizFilter = {
        topic: 'all',
        era: 'all',
        qtype: 'all',
        exam: 'all',
        status: 'all',
        search: keepSearch,
        qids: null,
        stageLabel: '',
      };
      if (kind === 'oop_recent') app.ui.quizFilter.era = 'OOP_recent';
      else if (kind === 'high_freq') app.ui.quizFilter.status = 'high_freq';
      else if (kind === 'wrong') app.ui.quizFilter.status = 'wrong';
      else if (kind === 'todo') app.ui.quizFilter.status = 'todo';
      else if (kind === 'starred') app.ui.quizFilter.status = 'starred';
      app.ui.quizPage = 1;
      app.ui.quizFocusIdx = 0;
      pane.querySelector('.stage-quiz-banner')?.remove();
      syncQuizFilterControls();
      renderQuizListOnly();
      updateTopbarChrome();
      return;
    }

    if (e.target.closest('#btnToggleQuizAdv')) {
      setQuizAdvOpen(!app.ui.quizAdvOpen);
      return;
    }
    if (e.target.closest('#qfCloseAdv')) {
      setQuizAdvOpen(false);
      return;
    }
    if (e.target.closest('#qfReset')) {
      app.ui.quizFilter = { topic: 'all', era: 'all', qtype: 'all', exam: 'all', status: 'all', search: '', qids: null, stageLabel: '' };
      app.ui.quizPage = 1;
      app.ui.quizFocusIdx = 0;
      const sEl = document.getElementById('qfSearch');
      if (sEl) sEl.value = '';
      syncQuizFilterControls();
      renderQuizListOnly();
      return;
    }

    // Mode toggle (list <-> focus)
    const modeBtn = e.target.closest('[data-qmode]');
    if (modeBtn) {
      const nextMode = modeBtn.dataset.qmode;
      if (nextMode !== app.ui.quizMode) {
        if (nextMode === 'focus') pushViewHistory(captureCurrentViewSnapshot());
        app.ui.quizMode = nextMode;
        syncQuizFilterControls();
        renderQuizListOnly();
        updateTopbarChrome();
      }
      return;
    }

    if (e.target.closest('#btnFocusBackList')) {
      triggerInAppBack();
      return;
    }
    if (e.target.closest('#btnToggleJumpGrid')) {
      app.ui.quizJumpOpen = !app.ui.quizJumpOpen;
      renderQuizListOnly();
      return;
    }

    // Focus jump dot
    const jumpDot = e.target.closest('[data-focus-idx]');
    if (jumpDot) {
      app.ui.quizFocusIdx = Number(jumpDot.dataset.focusIdx) || 0;
      renderQuizListOnly();
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    // Focus Prev / Next
    if (e.target.closest('#qFocusPrev')) {
      if (app.ui.quizFocusIdx > 0) {
        app.ui.quizFocusIdx -= 1;
        renderQuizListOnly();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }
    if (e.target.closest('#qFocusNext')) {
      const len = getFilteredQuestions().length;
      if (app.ui.quizFocusIdx < len - 1) {
        app.ui.quizFocusIdx += 1;
        renderQuizListOnly();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }

    // Focus Thumb Bar disclosure shortcuts
    const thumbDisc = e.target.closest('[data-thumb-disc]');
    if (thumbDisc) {
      const bar = document.getElementById('quizFocusThumbBar');
      const qid = bar?.dataset.focusQid;
      const layer = thumbDisc.dataset.thumbDisc;
      if (qid && layer) {
        const cur = app.ui.quizDisclosure[qid] || {};
        app.ui.quizDisclosure[qid] = { ...cur, [layer]: !cur[layer] };
        updateSingleQuestionCard(qid);
      }
      return;
    }

    // List pager
    if (e.target.closest('#qPagePrev')) {
      if (app.ui.quizPage > 1) {
        app.ui.quizPage -= 1;
        renderQuizListOnly();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }
    if (e.target.closest('#qPageNext')) {
      const totalPages = Math.max(1, Math.ceil(getFilteredQuestions().length / 12));
      if (app.ui.quizPage < totalPages) {
        app.ui.quizPage += 1;
        renderQuizListOnly();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }

    // In-place Question Card interactions (ZERO full-list re-render, ZERO scroll jump!)
    const tfBtn = e.target.closest('[data-tf-qid]');
    if (tfBtn) {
      const qid = tfBtn.dataset.tfQid;
      const val = tfBtn.dataset.tfVal;
      const q = app.data.questionById.get(qid);
      if (!q) return;
      const ans = String(q.answer_key || q.answer || '').trim();
      const correctIsTrue = ans === '√' || ans === 'T' || ans === '对' || ans === '正确' || ans.toLowerCase() === 'true';
      const isRight = (val === 'T') === correctIsTrue;
      const prev = app.state.questions[qid] || {};
      app.state.questions[qid] = { ...prev, done: true, userAns: val, isRight, wrong: !isRight, updatedAt: Date.now() };
      if (!isRight) app.ui.quizDisclosure[qid] = { ...(app.ui.quizDisclosure[qid] || {}), ans: true };
      markStateChanged(true);
      updateSingleQuestionCard(qid);
      return;
    }

    const chBtn = e.target.closest('[data-ch-qid]');
    if (chBtn) {
      const qid = chBtn.dataset.chQid;
      const key = chBtn.dataset.chKey;
      const q = app.data.questionById.get(qid);
      if (!q) return;
      const correctKey = String(q.answer_key || q.answer || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
      const isRight = key === correctKey;
      const prev = app.state.questions[qid] || {};
      app.state.questions[qid] = { ...prev, done: true, userAns: key, isRight, wrong: !isRight, updatedAt: Date.now() };
      if (!isRight) app.ui.quizDisclosure[qid] = { ...(app.ui.quizDisclosure[qid] || {}), ans: true };
      markStateChanged(true);
      updateSingleQuestionCard(qid);
      return;
    }

    const selfBtn = e.target.closest('[data-self-qid]');
    if (selfBtn) {
      const qid = selfBtn.dataset.selfQid;
      const isOk = selfBtn.dataset.selfOk === '1';
      const prev = app.state.questions[qid] || {};
      app.state.questions[qid] = { ...prev, done: true, isRight: isOk, wrong: !isOk, updatedAt: Date.now() };
      markStateChanged(true);
      updateSingleQuestionCard(qid);
      return;
    }

    const starBtn = e.target.closest('[data-star-qid]');
    if (starBtn) {
      const qid = starBtn.dataset.starQid;
      const prev = app.state.questions[qid] || {};
      app.state.questions[qid] = { ...prev, starred: !prev.starred, updatedAt: Date.now() };
      markStateChanged(true);
      updateSingleQuestionCard(qid);
      return;
    }

    const discBtn = e.target.closest('[data-disc-qid]');
    if (discBtn) {
      const qid = discBtn.dataset.discQid;
      const layer = discBtn.dataset.discLayer;
      const cur = app.ui.quizDisclosure[qid] || {};
      app.ui.quizDisclosure[qid] = { ...cur, [layer]: !cur[layer] };
      updateSingleQuestionCard(qid);
      return;
    }

    const vizBtn = e.target.closest('[data-q-viz]');
    if (vizBtn) {
      const qid = vizBtn.dataset.qViz;
      app.ui.quizVizOpen[qid] = !app.ui.quizVizOpen[qid];
      updateSingleQuestionCard(qid);
    }
  });

  // Touch Swipe Left/Right in Focus Mode to switch Prev/Next question
  let sx = 0;
  let sy = 0;
  let st = 0;
  let ignoreSwipe = false;

  pane.addEventListener('touchstart', (e) => {
    if (app.ui.quizMode !== 'focus' || e.touches.length !== 1) return;
    ignoreSwipe = Boolean(e.target.closest('pre, code, .viz-svg-wrap, .chip-rail, input, select'));
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = Date.now();
  }, { passive: true });

  pane.addEventListener('touchend', (e) => {
    if (app.ui.quizMode !== 'focus' || ignoreSwipe || !e.changedTouches.length) return;
    if (!e.target.closest('#focusSwipeWrap')) return;
    const dt = Date.now() - st;
    if (dt > 600) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      const len = getFilteredQuestions().length;
      if (dx < 0 && app.ui.quizFocusIdx < len - 1) {
        app.ui.quizFocusIdx += 1;
        renderQuizListOnly();
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else if (dx > 0 && app.ui.quizFocusIdx > 0) {
        app.ui.quizFocusIdx -= 1;
        renderQuizListOnly();
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
  }, { passive: true });
}

/* ---------------- 04 Library (Partial Search Results Update -> Zero Keyboard Drop) ---------------- */
function highlightSnippet(text, kw) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!kw) return escHtml(clean.slice(0, 180));
  const lower = clean.toLowerCase();
  const idx = lower.indexOf(kw.toLowerCase());
  const start = Math.max(0, idx - 45);
  const slice = clean.slice(start, start + 180);
  const safeKw = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${safeKw})`, 'gi');
  return (start > 0 ? '...' : '') + escHtml(slice).replace(re, '<mark>$1</mark>') + (start + 180 < clean.length ? '...' : '');
}

function renderSlideSearchResultsOnly() {
  const host = document.getElementById('libSlideResultsHost');
  if (!host) return;
  const slidesData = app.data.slides || { files: [], pages: [] };
  const kw = (app.ui.slideSearch || '').trim();
  if (!kw) {
    host.innerHTML = '';
    return;
  }
  const kwLower = kw.toLowerCase();
  const hits = [];
  for (const p of slidesData.pages || []) {
    const hay = `${p.title || ''} ${p.text || ''} ${p.name || ''}`.toLowerCase();
    if (hay.includes(kwLower)) {
      hits.push(p);
      if (hits.length >= 60) break;
    }
  }
  host.innerHTML = `
    <div style="margin:10px 0 8px;font-weight:800;" class="tabular">匹配结果：${hits.length}${hits.length >= 60 ? '+' : ''} 页（点击直跳 PDF 对应页）</div>
    ${hits.length ? hits.map((h) => `
      <div class="search-result-item pdf-chip-wrap"
        data-pdf-file="${escHtml(h.file)}"
        data-pdf-page="${Number(h.page) || 1}"
        data-pdf-label="${escHtml(`${h.name.replace('.pdf', '')} · P.${h.page}`)}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
          <strong style="font-size:0.92em;">${escHtml(h.name.replace('.pdf', ''))}</strong>
          <span class="tag tag-accent tabular">P.${Number(h.page) || 1}</span>
        </div>
        ${h.title ? `<div style="font-size:0.86em;font-weight:700;">${escHtml(h.title)}</div>` : ''}
        <div class="muted" style="font-size:0.84em;">${highlightSnippet(h.text, kw)}</div>
      </div>
    `).join('') : '<div class="card">未搜到匹配的课件内容，试试更换关键词（如 virtual / 深拷贝 / operator / template）。</div>'}
  `;
}

function renderTocListOnly() {
  const host = document.getElementById('libTocListHost');
  if (!host) return;
  const tocEntries = app.data.toc?.entries || app.data.toc?.toc || [];
  const tbFile = app.data.toc?.pdf_file || 'pdfs/textbook/C++程序设计基础教程_李青.pdf';
  const kw = (app.ui.tocSearch || '').trim().toLowerCase();
  const filteredToc = kw
    ? tocEntries.filter((it) => `${it.title || ''} ${it.printed_page ?? ''} ${it.pdf_page ?? ''}`.toLowerCase().includes(kw))
    : tocEntries;

  host.innerHTML = filteredToc.length
    ? filteredToc.map((it) => {
        const lvl = Math.min(3, Math.max(1, Number(it.level) || 1));
        const pdfP = Number(it.pdf_page ?? it.page ?? 1);
        const prP = it.printed_page ?? pdfP;
        return `<button type="button" class="toc-row lvl-${lvl}"
          data-pdf-file="${escHtml(tbFile)}"
          data-pdf-page="${pdfP}"
          data-pdf-printed-page="${prP}"
          data-pdf-label="${escHtml(`李青 P.${prP} · ${String(it.title || '').trim()}`)}">
          <span>${escHtml(it.title || '')}</span>
          <span class="toc-page tabular">P.${prP}</span>
        </button>`;
      }).join('')
    : '<div style="padding:14px;" class="muted">无匹配目录条目</div>';
}

function renderLibrary() {
  const pane = document.getElementById('pane-library');
  if (!pane) return;

  const sub = app.ui.libSubTab;
  const slidesData = app.data.slides || { files: [], pages: [] };
  const pageOffset = Number(app.data.toc?.page_offset || 0);

  let contentHtml = '';
  if (sub === 'slides') {
    const decksHtml = (slidesData.files || []).map((f) => `
      <div class="card" style="margin-bottom:0;padding:12px;">
        <div class="tag-row" style="margin-bottom:6px;">
          <span class="tag tag-dark tabular">STAGE ${escHtml(f.stage || '--')}</span>
          <span class="tag tabular">${f.pages || 0} 页</span>
        </div>
        <div style="font-weight:700;font-size:0.9em;margin-bottom:8px;">${escHtml(f.name.replace('.pdf', ''))}</div>
        <button type="button" class="btn btn-sm pdf-chip"
          data-pdf-file="${escHtml(f.file)}"
          data-pdf-page="1"
          data-pdf-label="${escHtml(f.name.replace('.pdf', ''))}">
          打开课件 P.1
        </button>
      </div>
    `).join('');

    contentHtml = `
      <div class="card">
        <label class="f-label" for="libSlideSearch">全库检索 38 份课件 · ${slidesData.total_pages || 937} 页全文</label>
        <input id="libSlideSearch" type="search" class="f-input" placeholder="输入关键词秒搜 937 页课件（如：虚函数、深拷贝、this指针、链表）..." value="${escHtml(app.ui.slideSearch)}">
        <div id="libSlideResultsHost"></div>
      </div>
      <div class="doc-grid">${decksHtml}</div>
    `;
  } else if (sub === 'toc') {
    const tbFile = app.data.toc?.pdf_file || 'pdfs/textbook/C++程序设计基础教程_李青.pdf';
    contentHtml = `
      <div class="card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <div>
            <strong>《C++程序设计基础教程》（李青编著）· 242 条书签目录</strong>
            <div class="muted" style="font-size:0.82em;">已校准 1:1 页码偏移 (page_offset=${pageOffset})，点选即开原书对应页</div>
          </div>
          <button type="button" class="btn btn-sm pdf-chip" data-pdf-file="${escHtml(tbFile)}" data-pdf-page="1" data-pdf-label="李青教材 · 第1页">打开第 1 页</button>
        </div>
        <input id="libTocSearch" type="search" class="f-input" placeholder="搜索章节或页码（如：第9章、指针、虚函数、244）..." value="${escHtml(app.ui.tocSearch)}">
      </div>
      <div class="card" style="padding:0;max-height:620px;overflow-y:auto;" id="libTocListHost"></div>
    `;
  } else {
    contentHtml = `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">16 份历年真题原卷 PDF（含 2020-2021 / 2021-2022 扫描原卷）</h3>
        <div class="doc-grid">
          ${EXAM_PDF_FILES.slice().reverse().map((yr) => `
            <button type="button" class="btn pdf-chip" style="justify-content:flex-start;"
              data-pdf-file="pdfs/exams/${yr}.pdf"
              data-pdf-page="1"
              data-pdf-label="原卷 ${yr}">
              ${yr} 历年原卷
            </button>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">7 份平板手写批注精排 PDF（593 页）</h3>
        <div class="doc-grid">
          ${HANDWRITING_PDFS.map((h) => `
            <button type="button" class="btn pdf-chip" style="justify-content:flex-start;"
              data-pdf-file="pdfs/handwriting/${h.name}"
              data-pdf-page="1"
              data-pdf-label="${escHtml(h.label)}">
              ${escHtml(h.label)}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  pane.innerHTML = `
    <div class="chip-rail" style="margin-bottom:12px;">
      <button type="button" class="chip-btn ${sub === 'slides' ? 'active' : ''}" data-lib-sub="slides">课件全文检索 (937页)</button>
      <button type="button" class="chip-btn ${sub === 'toc' ? 'active' : ''}" data-lib-sub="toc">李青教材目录 (242条)</button>
      <button type="button" class="chip-btn ${sub === 'exams' ? 'active' : ''}" data-lib-sub="exams">历年原卷 & 手写版 (23份)</button>
    </div>
    ${contentHtml}
  `;

  pane.querySelectorAll('[data-lib-sub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.libSub !== app.ui.libSubTab) {
        pushViewHistory(captureCurrentViewSnapshot());
        app.ui.libSubTab = btn.dataset.libSub;
        renderLibrary();
      }
    });
  });

  if (sub === 'slides') {
    renderSlideSearchResultsOnly();
    const slideInput = document.getElementById('libSlideSearch');
    if (slideInput) {
      let t = null;
      slideInput.addEventListener('input', (e) => {
        clearTimeout(t);
        const val = e.target.value;
        t = setTimeout(() => {
          app.ui.slideSearch = val;
          renderSlideSearchResultsOnly();
        }, 180);
      });
    }
  } else if (sub === 'toc') {
    renderTocListOnly();
    const tocInput = document.getElementById('libTocSearch');
    if (tocInput) {
      tocInput.addEventListener('input', (e) => {
        app.ui.tocSearch = e.target.value;
        renderTocListOnly();
      });
    }
  }
}

/* ---------------- 05 Flashcards (Deck Chips + Swipe) & Manuals Rail & Templates ---------------- */
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(() => showToast('源码已复制到剪贴板')).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('源码已复制到剪贴板');
  } catch {
    showToast('复制失败，请手动全选复制');
  }
  document.body.removeChild(ta);
}

function getFilteredFlashcards() {
  const fcs = app.data.flashcards || [];
  return fcs.filter((c) => {
    if (app.ui.fcDeck !== 'all' && c.deck !== app.ui.fcDeck) return false;
    const st = app.state.flashcards[c.id]?.status || 'new';
    if (app.ui.fcFilter === 'new') return st === 'new';
    if (app.ui.fcFilter === 'review') return st === 'hard' || st === 'fuzzy';
    if (app.ui.fcFilter === 'good') return st === 'good';
    return true;
  });
}

function renderFlashcards() {
  const pane = document.getElementById('pane-flashcards');
  if (!pane) return;

  const sub = app.ui.fcSubTab;
  const fcs = app.data.flashcards || [];
  const manuals = app.data.manuals || [];
  const tpls = app.data.templates || [];

  const conceptCount = fcs.filter((c) => c.deck === 'concepts').length;
  const tplCardCount = fcs.filter((c) => c.deck === 'templates').length;
  const uniTplCount = tpls.filter((t) => t.category === 'universal').length;
  const examTplCount = tpls.filter((t) => t.category === 'exam_solution').length;

  let bodyHtml = '';
  if (sub === 'cards') {
    if (!fcs.length) {
      bodyHtml = '<div class="card">闪卡数据 <code>data/flashcards.json</code> 暂未加载或为空。</div>';
    } else {
      const filtered = getFilteredFlashcards();
      app.ui.fcIdx = Math.min(Math.max(0, filtered.length - 1), Math.max(0, app.ui.fcIdx));
      const card = filtered[app.ui.fcIdx];
      const rec = card ? app.state.flashcards[card.id] : null;
      const stLabel = rec?.status === 'good' ? '已掌握' : (rec?.status === 'fuzzy' ? '模糊' : (rec?.status === 'hard' ? '不会' : '未学'));

      bodyHtml = `
        <div class="chip-rail" style="margin-bottom:8px;" aria-label="卡组筛选">
          <button type="button" class="chip-btn ${app.ui.fcDeck === 'all' ? 'active' : ''}" data-fc-deck="all">全部 (${fcs.length})</button>
          <button type="button" class="chip-btn ${app.ui.fcDeck === 'concepts' ? 'active' : ''}" data-fc-deck="concepts">概念判断坑 (${conceptCount})</button>
          <button type="button" class="chip-btn ${app.ui.fcDeck === 'templates' ? 'active' : ''}" data-fc-deck="templates">必背代码模板 (${tplCardCount})</button>
        </div>

        <div class="chip-rail chip-rail-subtle" style="margin-bottom:12px;" aria-label="掌握状态筛选">
          <button type="button" class="btn btn-sm ${app.ui.fcFilter === 'all' ? 'btn-primary' : ''}" data-fc-flt="all">全部状态</button>
          <button type="button" class="btn btn-sm ${app.ui.fcFilter === 'new' ? 'btn-primary' : ''}" data-fc-flt="new">未学</button>
          <button type="button" class="btn btn-sm ${app.ui.fcFilter === 'review' ? 'btn-primary' : ''}" data-fc-flt="review">不会/模糊</button>
          <button type="button" class="btn btn-sm ${app.ui.fcFilter === 'good' ? 'btn-primary' : ''}" data-fc-flt="good">已掌握</button>
        </div>

        ${card ? `
          <div class="fc-stage">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="tag tag-dark tabular">${app.ui.fcIdx + 1} / ${filtered.length}</span>
              <div class="tag-row">
                ${(card.deck_label || card.deck) ? `<span class="tag">${escHtml(card.deck_label || card.deck)}</span>` : ''}
                <span class="tag tag-accent">${stLabel}</span>
              </div>
            </div>

            <div class="fc-card ${app.ui.fcFlipped ? 'flipped' : ''}" id="fcFlipArea" tabindex="0">
              <div class="fc-face-tag">${app.ui.fcFlipped ? 'BACK // 答案与考点解析' : 'FRONT // 点击翻面 · 左右滑动切卡'}</div>
              <div class="fc-body">
                ${app.ui.fcFlipped
                  ? (card.back_html || card.back || '')
                  : (card.front_html || card.front || '')}
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="muted" style="font-size:0.8em;">点击翻面 · 左/右划切卡</span>
                <div style="display:flex;flex-wrap:wrap;gap:4px;">
                  ${card.ref ? renderPdfChip(card.ref) : ''}
                  ${card.slide_ref ? renderPdfChip(card.slide_ref) : ''}
                </div>
              </div>
            </div>

            <div class="fc-rate-row">
              <button type="button" class="btn btn-bad" data-fc-rate="hard">不会 (重看)</button>
              <button type="button" class="btn btn-warn" data-fc-rate="fuzzy">模糊 (巩固)</button>
              <button type="button" class="btn btn-ok" data-fc-rate="good">掌握 (下张)</button>
            </div>

            <div class="pager">
              <button type="button" class="btn btn-sm" id="fcPrev" ${app.ui.fcIdx <= 0 ? 'disabled' : ''}>← 上一张</button>
              <button type="button" class="btn btn-sm" id="fcNext" ${app.ui.fcIdx >= filtered.length - 1 ? 'disabled' : ''}>下一张 →</button>
            </div>
          </div>
        ` : '<div class="card">当前筛选条件下暂无闪卡。</div>'}
      `;
    }
  } else if (sub === 'manuals') {
    if (!manuals.length) {
      bodyHtml = '<div class="card">救命手册数据 <code>data/manuals.json</code> 暂未加载或为空。</div>';
    } else {
      const idx = Math.min(manuals.length - 1, Math.max(0, app.ui.manualIdx));
      const m = manuals[idx];
      const mRefs = [...(m.textbook_refs || []), ...(m.slide_refs || [])].map((r) => renderPdfChip(r)).join('');
      bodyHtml = `
        <div class="chip-rail manual-rail" style="margin-bottom:12px;">
          ${manuals.map((item, i) => `<button type="button" class="chip-btn ${i === idx ? 'active' : ''}" data-manual-idx="${i}">${escHtml(item.title || `手册 ${i + 1}`)}</button>`).join('')}
        </div>
        <article class="card md-body">
          ${(m.subtitle || mRefs) ? `<div style="padding-bottom:10px;margin-bottom:12px;border-bottom:1px solid var(--border);">
            ${m.subtitle ? `<div class="muted" style="font-size:0.88em;margin-bottom:6px;">${escHtml(m.subtitle)}</div>` : ''}
            ${mRefs ? `<div style="display:flex;flex-wrap:wrap;gap:4px;">${mRefs}</div>` : ''}
          </div>` : ''}
          ${m.html || '<p>暂无内容</p>'}
        </article>
      `;
    }
  } else {
    if (!tpls.length) {
      bodyHtml = '<div class="card">代码模板数据 <code>data/templates.json</code> 暂未加载或为空。</div>';
    } else {
      const filteredTpls = tpls.filter((t) => app.ui.tplCategory === 'all' || t.category === app.ui.tplCategory);
      bodyHtml = `
        <div class="chip-rail" style="margin-bottom:12px;">
          <button type="button" class="chip-btn ${app.ui.tplCategory === 'all' ? 'active' : ''}" data-tpl-cat="all">全部 (${tpls.length})</button>
          <button type="button" class="chip-btn ${app.ui.tplCategory === 'universal' ? 'active' : ''}" data-tpl-cat="universal">万能模板 (${uniTplCount || 6})</button>
          <button type="button" class="chip-btn ${app.ui.tplCategory === 'exam_solution' ? 'active' : ''}" data-tpl-cat="exam_solution">编程大题解答 (${examTplCount || 12})</button>
        </div>
        ${filteredTpls.map((t) => `
          <article class="card">
            <div class="card-hdr">
              <div>
                <span class="tag tag-accent">${escHtml(t.category_label || t.category || '')}</span>
                ${t.filename ? `<span class="tag tabular">${escHtml(t.filename)}</span>` : ''}
                <h3 class="card-title" style="margin-top:6px;">${escHtml(t.title || '')}</h3>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                ${t.ref ? renderPdfChip(t.ref) : ''}
                <button type="button" class="btn btn-sm btn-primary" data-copy-tpl="${escHtml(t.id)}">复制源码</button>
              </div>
            </div>
            ${t.summary ? `<div class="muted" style="font-size:0.86em;margin-bottom:8px;">${escHtml(t.summary)}</div>` : ''}
            ${t.code_html || `<pre><code>${escHtml(t.code_raw || '')}</code></pre>`}
          </article>
        `).join('')}
      `;
    }
  }

  pane.innerHTML = `
    <div class="chip-rail" style="margin-bottom:10px;">
      <button type="button" class="chip-btn ${sub === 'cards' ? 'active' : ''}" data-fc-sub="cards">记忆闪卡 (${fcs.length || 111})</button>
      <button type="button" class="chip-btn ${sub === 'manuals' ? 'active' : ''}" data-fc-sub="manuals">救命手册 (${manuals.length || 9})</button>
      <button type="button" class="chip-btn ${sub === 'templates' ? 'active' : ''}" data-fc-sub="templates">万能模板与大题 (${tpls.length || 18})</button>
    </div>
    ${bodyHtml}
  `;

  // Auto-scroll active manual pill into view
  const activeManualBtn = pane.querySelector('.manual-rail .chip-btn.active');
  if (activeManualBtn && typeof activeManualBtn.scrollIntoView === 'function') {
    activeManualBtn.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
  }
}

function bindFlashcardDelegation() {
  const pane = document.getElementById('pane-flashcards');
  if (!pane) return;

  pane.addEventListener('click', (e) => {
    const subBtn = e.target.closest('[data-fc-sub]');
    if (subBtn) {
      if (subBtn.dataset.fcSub !== app.ui.fcSubTab) {
        pushViewHistory(captureCurrentViewSnapshot());
        app.ui.fcSubTab = subBtn.dataset.fcSub;
        renderFlashcards();
      }
      return;
    }

    const deckBtn = e.target.closest('[data-fc-deck]');
    if (deckBtn) {
      app.ui.fcDeck = deckBtn.dataset.fcDeck;
      app.ui.fcIdx = 0;
      app.ui.fcFlipped = false;
      renderFlashcards();
      return;
    }

    const fltBtn = e.target.closest('[data-fc-flt]');
    if (fltBtn) {
      app.ui.fcFilter = fltBtn.dataset.fcFlt;
      app.ui.fcIdx = 0;
      app.ui.fcFlipped = false;
      renderFlashcards();
      return;
    }

    const flipArea = e.target.closest('#fcFlipArea');
    if (flipArea && !e.target.closest('.pdf-chip')) {
      app.ui.fcFlipped = !app.ui.fcFlipped;
      renderFlashcards();
      return;
    }

    const rateBtn = e.target.closest('[data-fc-rate]');
    if (rateBtn) {
      const filtered = getFilteredFlashcards();
      const card = filtered[app.ui.fcIdx];
      if (!card) return;
      const prev = app.state.flashcards[card.id] || { count: 0 };
      app.state.flashcards[card.id] = {
        status: rateBtn.dataset.fcRate,
        count: (prev.count || 0) + 1,
        updatedAt: Date.now(),
      };
      app.ui.fcFlipped = false;
      if (app.ui.fcIdx < filtered.length - 1) app.ui.fcIdx += 1;
      markStateChanged(true);
      renderFlashcards();
      return;
    }

    if (e.target.closest('#fcPrev')) {
      if (app.ui.fcIdx > 0) {
        app.ui.fcIdx -= 1;
        app.ui.fcFlipped = false;
        renderFlashcards();
      }
      return;
    }
    if (e.target.closest('#fcNext')) {
      const len = getFilteredFlashcards().length;
      if (app.ui.fcIdx < len - 1) {
        app.ui.fcIdx += 1;
        app.ui.fcFlipped = false;
        renderFlashcards();
      }
      return;
    }

    const manBtn = e.target.closest('[data-manual-idx]');
    if (manBtn) {
      app.ui.manualIdx = Number(manBtn.dataset.manualIdx) || 0;
      renderFlashcards();
      return;
    }

    const tplCatBtn = e.target.closest('[data-tpl-cat]');
    if (tplCatBtn) {
      app.ui.tplCategory = tplCatBtn.dataset.tplCat;
      renderFlashcards();
      return;
    }

    const copyBtn = e.target.closest('[data-copy-tpl]');
    if (copyBtn) {
      const item = (app.data.templates || []).find((t) => t.id === copyBtn.dataset.copyTpl);
      if (item) copyText(item.code_raw || '');
    }
  });

  // Touch Swipe Left/Right on Flashcard to switch Prev/Next card
  let sx = 0;
  let sy = 0;
  let st = 0;
  let ignoreSwipe = false;

  pane.addEventListener('touchstart', (e) => {
    if (app.ui.fcSubTab !== 'cards' || e.touches.length !== 1) return;
    if (!e.target.closest('#fcFlipArea')) return;
    ignoreSwipe = Boolean(e.target.closest('pre, code'));
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = Date.now();
  }, { passive: true });

  pane.addEventListener('touchend', (e) => {
    if (app.ui.fcSubTab !== 'cards' || ignoreSwipe || !e.changedTouches.length) return;
    if (!e.target.closest('#fcFlipArea')) return;
    const dt = Date.now() - st;
    if (dt > 600) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      const len = getFilteredFlashcards().length;
      if (dx < 0 && app.ui.fcIdx < len - 1) {
        app.ui.fcIdx += 1;
        app.ui.fcFlipped = false;
        renderFlashcards();
      } else if (dx > 0 && app.ui.fcIdx > 0) {
        app.ui.fcIdx -= 1;
        app.ui.fcFlipped = false;
        renderFlashcards();
      }
    }
  }, { passive: true });
}

/* ---------------- 06 Sync & Settings ---------------- */
function renderSync() {
  const pane = document.getElementById('pane-sync');
  if (!pane) return;

  const qs = app.data.questions || [];
  const totalQ = qs.length || 318;
  const doneQ = qs.filter((q) => app.state.questions[q.id]?.done).length;
  const wrongQ = qs.filter((q) => app.state.questions[q.id]?.wrong).length;
  const starQ = qs.filter((q) => app.state.questions[q.id]?.starred).length;
  const fcs = app.data.flashcards || [];
  const goodFc = fcs.filter((c) => app.state.flashcards[c.id]?.status === 'good').length;
  const doneChk = SPRINT_CHECKLIST.filter((c) => app.state.checklist[c.id]?.done).length;
  const noteText = app.state.notes?.general?.text || '';

  const devRows = app.devices.length
    ? app.devices.map((d) => `
      <tr>
        <td class="tabular"><strong>${escHtml(d.id)}</strong>${d.id === app.deviceId ? ' <span class="tag tag-accent">本机</span>' : ''}</td>
        <td class="tabular">${escHtml(formatTs(d.updatedAt))}</td>
      </tr>`).join('')
    : '<tr><td colspan="2" class="muted">暂无服务端设备记录（本地修改会自动同步到 sync/devices/&lt;deviceId&gt;.json）</td></tr>';

  pane.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">真题进度</div>
        <div class="kpi-val">${doneQ}/${totalQ}</div>
        <div class="kpi-sub">错题 ${wrongQ} · 收藏 ${starQ}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">闪卡掌握</div>
        <div class="kpi-val">${goodFc}/${fcs.length || 111}</div>
        <div class="kpi-sub">Anki 核心概念库</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">7日冲刺清单</div>
        <div class="kpi-val">${doneChk}/${SPRINT_CHECKLIST.length}</div>
        <div class="kpi-sub">考前高投入产出比</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">同步状态</div>
        <div class="kpi-val" style="font-size:1.15em;padding-top:6px;">${app.syncStatus === 'online' ? 'ONLINE' : 'LOCAL'}</div>
        <div class="kpi-sub tabular">${formatTs(app.state.updatedAt)}</div>
      </div>
    </div>

    <div class="card card-strict">
      <div class="card-hdr">
        <h3 class="card-title">设备标识与服务端双向同步</h3>
        <button type="button" class="btn btn-sm btn-accent" id="btnSyncNow">立即双向同步</button>
      </div>
      <p class="muted" style="font-size:0.86em;margin:0 0 10px;">
        状态：<strong>${app.serverMode ? '已连接本地同步服务 (/api/progress)' : '离线浏览器本地存储'}</strong>
        ${app.syncError ? `（${escHtml(app.syncError)}）` : ''}
      </p>

      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;">
        <span style="font-weight:700;font-size:0.88em;">当前设备 ID：</span>
        <button type="button" class="btn btn-sm ${app.deviceId === 'pc' ? 'btn-primary' : ''}" data-preset-dev="pc">pc</button>
        <button type="button" class="btn btn-sm ${app.deviceId === 'pad7' ? 'btn-primary' : ''}" data-preset-dev="pad7">pad7</button>
        <button type="button" class="btn btn-sm ${app.deviceId === 'phone17' ? 'btn-primary' : ''}" data-preset-dev="phone17">phone17</button>
        <input id="customDevInput" type="text" class="f-input" style="width:140px;" value="${escHtml(app.deviceId)}" placeholder="自定义 deviceId">
        <button type="button" class="btn btn-sm" id="btnSaveDev">应用</button>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>设备 ID</th><th>最近同步时间</th></tr></thead>
          <tbody>${devRows}</tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <h3 class="card-title" style="margin-bottom:10px;">7 日期末冲刺打卡（自动三端同步）</h3>
      ${SPRINT_CHECKLIST.map((item) => {
        const done = Boolean(app.state.checklist[item.id]?.done);
        return `<div class="chk-item ${done ? 'done' : ''}" data-chk-id="${item.id}">
          <div class="chk-box">${done ? '✓' : ''}</div>
          <div>
            <div style="font-size:0.76em;font-weight:800;color:var(--accent);">${escHtml(item.phase)}</div>
            <div class="chk-text">${escHtml(item.text)}</div>
          </div>
        </div>`;
      }).join('')}
    </div>

    <div class="card">
      <div class="card-hdr">
        <h3 class="card-title">个人考前错题/速记便签（自动同步）</h3>
        <button type="button" class="btn btn-sm" id="btnSaveNote">保存便签</button>
      </div>
      <textarea id="syncNoteInput" class="f-textarea" rows="4" placeholder="记录自己的薄弱点、考前必看公式或错题编号...">${escHtml(noteText)}</textarea>
    </div>

    <div class="card">
      <h3 class="card-title" style="margin-bottom:10px;">离线 JSON 备份与恢复兜底</h3>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        <button type="button" class="btn btn-sm" id="btnExportJson">导出进度 JSON</button>
        <label class="btn btn-sm" style="cursor:pointer;">
          导入进度 JSON
          <input id="importJsonFile" type="file" accept=".json,application/json" style="display:none;">
        </label>
        <button type="button" class="btn btn-sm btn-danger" id="btnResetState">清空本机进度</button>
      </div>
    </div>
  `;

  document.getElementById('btnSyncNow')?.addEventListener('click', () => pushProgressToServer(true));

  pane.querySelectorAll('[data-preset-dev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.deviceId = btn.dataset.presetDev;
      localStorage.setItem(STORAGE_DEVICE_KEY, app.deviceId);
      updateSyncUI();
      pushProgressToServer(true);
    });
  });

  document.getElementById('btnSaveDev')?.addEventListener('click', () => {
    const val = (document.getElementById('customDevInput')?.value || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (!val) { showToast('设备名仅允许字母、数字、下划线或连字符'); return; }
    app.deviceId = val;
    localStorage.setItem(STORAGE_DEVICE_KEY, val);
    updateSyncUI();
    pushProgressToServer(true);
  });

  pane.querySelectorAll('[data-chk-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const cid = el.dataset.chkId;
      const prev = app.state.checklist[cid]?.done;
      app.state.checklist[cid] = { done: !prev, updatedAt: Date.now() };
      markStateChanged(true);
      renderSync();
    });
  });

  const noteEl = document.getElementById('syncNoteInput');
  const saveNote = () => {
    if (!noteEl) return;
    app.state.notes.general = { text: noteEl.value, updatedAt: Date.now() };
    markStateChanged(true);
  };
  document.getElementById('btnSaveNote')?.addEventListener('click', () => {
    saveNote();
    showToast('便签已保存');
  });
  noteEl?.addEventListener('blur', saveNote);

  document.getElementById('btnExportJson')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ deviceId: app.deviceId, state: app.state }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shu_oop_progress_${app.deviceId || 'backup'}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById('importJsonFile')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const incoming = parsed.state || parsed;
        app.state = mergeStates(app.state, incoming);
        markStateChanged(true);
        applyThemeAndFont();
        renderSync();
        showToast('进度 JSON 导入合并成功');
      } catch {
        showToast('JSON 格式无效，导入失败');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btnResetState')?.addEventListener('click', () => {
    if (!window.confirm('确定清空本机刷题、闪卡和打卡进度吗？（建议先导出 JSON 备份）')) return;
    app.state = createEmptyState();
    markStateChanged(true);
    applyThemeAndFont();
    renderSync();
    showToast('已重置本机进度');
  });
}

/* ---------------- Shell Events & Boot ---------------- */
function bindShellEvents() {
  document.querySelectorAll('.nav-btn[data-tab], .bnav-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('topbarBackBtn')?.addEventListener('click', () => {
    triggerInAppBack();
  });

  document.getElementById('btnAppearance')?.addEventListener('click', () => {
    setAppearanceOpen(!app.ui.appearanceOpen);
  });
  document.getElementById('btnCloseAppearance')?.addEventListener('click', () => {
    setAppearanceOpen(false);
  });
  document.getElementById('appearanceBackdrop')?.addEventListener('click', () => {
    setAppearanceOpen(false);
  });

  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.state.theme = btn.dataset.themeSet;
      applyThemeAndFont();
      markStateChanged(true);
    });
  });

  document.querySelectorAll('[data-font-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.state.font = btn.dataset.fontSet;
      applyThemeAndFont();
      markStateChanged(true);
    });
  });

  document.getElementById('btnToggleLastPdf')?.addEventListener('click', () => {
    toggleLastPdf();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (app.ui.appearanceOpen) setAppearanceOpen(false);
      else if (app.ui.quizAdvOpen) setQuizAdvOpen(false);
    }
  });
}

async function boot() {
  loadLocalState();
  applyThemeAndFont();
  initHistoryGuard();
  bindShellEvents();
  bindCurriculumDelegation();
  bindQuizDelegation();
  bindFlashcardDelegation();

  initPdfDrawer({
    getTextbookToc: () => app.data.toc,
    onOpenChange: (isOpen, meta = {}) => {
      const btn = document.getElementById('btnToggleLastPdf');
      if (btn) btn.classList.toggle('btn-primary', isOpen);
      if (isOpen) {
        pushNavState('pdf');
      } else if (!meta.fromPopstate && window.history.state?.layer === 'pdf') {
        nav.suppressNextPop = true;
        window.history.back();
      }
    },
    onTocChange: (tocOpen) => {
      if (tocOpen) {
        pushNavState('pdf_toc');
      } else if (window.history.state?.layer === 'pdf_toc') {
        nav.suppressNextPop = true;
        window.history.back();
      }
    },
    onBackRequest: () => {
      triggerInAppBack();
    },
  });

  updateTopbarChrome();
  await Promise.all([loadAllDatasets(), probeAndSyncInitial()]);
  renderCurrentTab();
  updateTopbarChrome();
}

boot();
