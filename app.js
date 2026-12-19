/* 深大出走 · Consumer-grade slow outing guide · browser-local data, no business API */
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? esc(u.href) : '#'; } catch { return '#'; } };
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  const localDate = (date = new Date()) => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const part = type => parts.find(p => p.type === type).value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  };
  const localHour = (date = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', hour12: false }).format(date)) % 24;

  let today = localDate();
  const types = { nature: '自然绿地', campus: '校园走走', market: '超市与市场', food: '街巷逛吃', culture: '文化生活' };
  const categories = { all: '全部', sunset: '看晚霞', indoor: '室内避雨', walk: '散步', run: '慢跑', sea: '海边', green: '绿地', food: '逛吃', culture: '文化', campus: '校园' };
  const districts = ['南山', '福田', '宝安', '龙华', '光明', '龙岗', '罗湖', '盐田', '坪山'];
  const skyRegions = { yuehai: '粤海·深圳湾', qianhai: '前海石', xiwan: '西湾红树林', lixin: '立新湖', shiyan: '石岩湖' };
  const hotQueries = ['学府路', '深圳湾', '树荫', '室内避雨', '书店', '看海', '湖边', '免费'];

  const COLLECTIONS = [
    {
      id: 'near30',
      title: '下课就能走 · 30分校边放空',
      subtitle: '不折腾交通，课间或傍晚随时出门',
      preferredPlace: 'lixiang-shade',
      patch: { category: 'all', commute: '30', budget: 'any', lowCommerce: true, readyOnly: true }
    },
    {
      id: 'sea-dusk',
      title: '看海吹风与晚霞清单',
      subtitle: '深圳湾、前海石与西湾海岸线',
      preferredPlace: 'bay-sunrise-short-stay',
      patch: { category: 'sea', commute: 'any', budget: 'any', lowCommerce: true }
    },
    {
      id: 'rainy-indoor',
      title: '下雨和烈日 · 室内书房与展馆',
      subtitle: '有空调有遮蔽，安静看展或读几页书',
      preferredPlace: 'hexiangning-one-gallery',
      patch: { category: 'indoor', commute: 'any', budget: 'any', lowCommerce: true }
    },
    {
      id: 'friendly-runs',
      title: '不卷配速 · 10 条友好慢跑绿道',
      subtitle: '公园环路与滨水碧道，随时折返',
      preferredPlace: 'jog-dashahe-lower',
      patch: { category: 'run', commute: 'any', budget: 'any', lowCommerce: true }
    },
    {
      id: 'under10',
      title: '十元以内 · 轻预算散心',
      subtitle: '免票公园、湖岸与免费公共空间',
      preferredPlace: 'talent-liuhua',
      patch: { category: 'all', commute: 'any', budget: '10', lowCommerce: true, readyOnly: true }
    },
    {
      id: 'local-eats',
      title: '避开网红店 · 老街与社区逛吃',
      subtitle: '学府路、蛇口老街、居民市场与家常小店',
      preferredPlace: 'xuefu-street-after-class',
      fallbackPhotoId: 'shuiwei-01',
      patch: { category: 'food', commute: 'any', budget: 'any', lowCommerce: true }
    }
  ];

  const defaults = {
    category: 'all', query: '', district: 'any', total: 'any', commute: 'any', budget: 'any',
    date: today, skyRegion: 'all', forecastMode: '', lowCommerce: true,
    untriedOnly: false, noReserve: false, readyOnly: false, sort: 'recommended', collection: ''
  };
  const preferenceKeys = ['commute', 'budget', 'district', 'lowCommerce', 'untriedOnly', 'noReserve', 'readyOnly'];
  const storageKey = 'szu-slow-days:v1';
  const recommendationKey = 'szu-slow-days:last-recommendation';
  const recentKey = 'szu-recent:v1';
  const historyKey = 'szu-flow-v3';

  // Preferences: Glass, Theme, Layout, Recent Searches
  let glassEnabled = true;
  try { glassEnabled = localStorage.getItem('szu-glass:v1') !== 'off'; } catch {}
  document.body.setAttribute('data-glass', glassEnabled ? 'on' : 'off');

  let themePref = 'auto';
  try {
    const savedTheme = localStorage.getItem('szu-theme:v1');
    if (savedTheme === 'light' || savedTheme === 'dark') themePref = savedTheme;
  } catch {}
  function applyTheme(next) {
    themePref = ['auto', 'light', 'dark'].includes(next) ? next : 'auto';
    if (themePref === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = themePref;
    try { localStorage.setItem('szu-theme:v1', themePref); } catch {}
    $$('[data-theme-set]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.themeSet === themePref)));
  }
  function effectiveDark() {
    if (themePref === 'dark') return true;
    if (themePref === 'light') return false;
    return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches || false;
  }

  let layoutMode = 'cards';
  try { if (localStorage.getItem('szu-layout:v1') === 'compact') layoutMode = 'compact'; } catch {}

  let recentQueries = [];
  try {
    const rq = JSON.parse(localStorage.getItem(recentKey) || '[]');
    if (Array.isArray(rq)) recentQueries = rq.filter(x => typeof x === 'string' && x.trim()).slice(0, 5);
  } catch {}
  function pushRecentQuery(q) {
    const clean = String(q || '').trim();
    if (clean.length < 2) return;
    recentQueries = [clean, ...recentQueries.filter(x => x !== clean)].slice(0, 5);
    try { localStorage.setItem(recentKey, JSON.stringify(recentQueries)); } catch {}
  }

  // User data (100% backward compatible with szu-slow-days:v1)
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; } catch {}
  const readSet = value => new Set(Array.isArray(value) ? value.filter(x => typeof x === 'string') : []);
  const bookmarks = readSet(stored.saved);
  const familiar = readSet(stored.familiar);
  const tried = readSet(stored.tried);
  const notes = new Map(
    stored.notes && typeof stored.notes === 'object' && !Array.isArray(stored.notes)
      ? Object.entries(stored.notes).filter(([k, v]) => typeof k === 'string' && typeof v === 'string' && v.trim())
      : []
  );

  function cleanFilters(value = {}) {
    return {
      category: Object.hasOwn(categories, value.category) ? value.category : 'all',
      skyRegion: value.category === 'sunset' && Object.hasOwn(skyRegions, value.skyRegion) ? value.skyRegion : 'all',
      forecastMode: ['sunrise', 'sunset'].includes(value.forecastMode) ? value.forecastMode : '',
      query: typeof value.query === 'string' ? value.query.slice(0, 80) : '',
      district: districts.includes(value.district) ? value.district : 'any',
      total: ['3', '4', '6'].includes(String(value.total)) ? String(value.total) : 'any',
      commute: ['any', '30', '45', '60', '90', '120'].includes(String(value.commute)) ? String(value.commute) : 'any',
      budget: ['any', '10', '30', '60', '120'].includes(String(value.budget)) ? String(value.budget) : 'any',
      date: /^\d{4}-\d{2}-\d{2}$/.test(value.date || '') && value.date >= today ? value.date : today,
      lowCommerce: value.lowCommerce !== false,
      untriedOnly: value.untriedOnly === true,
      noReserve: value.noReserve === true,
      readyOnly: value.readyOnly === true,
      sort: ['recommended', 'near', 'cheap', 'short', 'total'].includes(value.sort) ? value.sort : 'recommended',
      collection: COLLECTIONS.some(c => c.id === value.collection) ? value.collection : ''
    };
  }

  const state = {
    view: 'discover',
    explore: cleanFilters({ ...defaults, ...stored.explorePreferences }),
    limit: 12,
    savedTab: 'want',
    moment: 'any'
  };
  const viewScroll = { discover: 0, explore: 0, saved: 0 };
  const decideState = { time: 'any', vibe: 'any', currentId: null };
  let spotlightId = null;

  let places = [], photos = [], photoMap = new Map(), placeMap = new Map(), areaSiblings = new Map();
  let recommendationIds = [], eventsReady = false, initializing = false;
  let overlay = null, draft = null, pendingFilterApply = null, returnFocus = null, returnGuideId = null;
  let toastTimer, undoAction = null, isComposing = false, closingOverlay = false;

  function persist() {
    const explorePreferences = Object.fromEntries(preferenceKeys.map(k => [k, state.explore[k]]));
    const notesObj = Object.fromEntries([...notes.entries()].filter(([, v]) => v.trim()));
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        ...stored,
        explorePreferences,
        saved: [...bookmarks],
        familiar: [...familiar],
        tried: [...tried],
        notes: notesObj
      }));
    } catch {
      toast('浏览器未允许保存，本次仍可使用');
    }
  }

  function toast(message, undo = null) {
    const target = overlay ? $(`#${overlay}-dialog`) : document.body;
    if ($('#toast').parentNode !== target) target.appendChild($('#toast'));
    clearTimeout(toastTimer);
    $('#toast-text').textContent = message;
    $('#toast').hidden = false;
    undoAction = undo;
    $('#undo-save').hidden = !undo;
    toastTimer = setTimeout(() => { $('#toast').hidden = true; undoAction = null; }, undo ? 6000 : 2600);
  }

  // Format & Domain Helpers
  const nameOf = p => p.officialName || p.name;
  const isIndoor = p => /室内/.test(p.comfort?.shade || '');
  const isWater = p => (p.moods || []).some(m => m === 'sea' || m === 'lake' || m === 'water');
  const mins = n => n >= 60 && n % 60 === 0 ? `${n / 60}小时` : `${n}分钟`;
  const duration = range => range[0] === range[1] ? mins(range[0]) : range[1] > 120 && range.every(n => n % 30 === 0) ? `${range[0] / 60}–${range[1] / 60}小时` : `${range[0]}–${range[1]}分钟`;
  const compactDuration = range => duration(range).replaceAll('分钟', '分');
  const fare = range => range[0] === range[1] ? `¥${range[0]}` : `¥${range[0]}–${range[1]}`;
  const runDistance = p => p.runInfo ? `${p.runInfo.distanceKm[0]}${p.runInfo.distanceKm[0] === p.runInfo.distanceKm[1] ? '' : '–' + p.runInfo.distanceKm[1]} km` : '';
  const dateTime = value => value ? value.replace('T', ' ').replace(/:00(?:\+08:00|Z)?$/, '').replace(/\+08:00$/, '') : '';

  function shortIntro(p) {
    const text = String(p.lead || p.playTitle || '').trim();
    const first = text.match(/^[^。！？]+[。！？]?/)?.[0] || text;
    return first.length <= 54 ? first : first.slice(0, 53).replace(/[，、；：]$/, '') + '…';
  }

  function updateGreeting() {
    const hour = localHour();
    const eyebrow = $('#discover-eyebrow'), title = $('#discover-title'), sub = $('#discover-subtitle');
    if (!eyebrow || !title || !sub) return;
    eyebrow.textContent = hour < 5 || hour >= 19 ? '晚上好，计划下一次出走' : hour < 11 ? '早上好，出门透透气' : hour < 15 ? '中午好，给自己放个小假' : '下午好，去吹吹海风';
    title.textContent = '今天，去哪儿走走？';
    sub.textContent = '从深大粤海出发，探索深圳的 ' + places.length + ' 种玩法';
  }

  function dayStatus(p, date = today) {
    const s = p.schedule || {};
    const from = new Date(`${date}T00:00:00+08:00`);
    const until = new Date(`${date}T23:59:59+08:00`);
    const end = s.end ? new Date(s.end) : s.start ? new Date(`${s.start.slice(0, 10)}T23:59:59+08:00`) : null;
    const start = s.start ? new Date(s.start) : null;
    if (end && end < (date === today ? new Date() : from)) return { code: 'expired', label: '活动已结束', actionable: false };
    if (start && !s.end && date === today && start <= new Date()) return { code: 'started', label: '已开场 · 入场看主办方安排', actionable: false };
    if (s.deadline && new Date(s.deadline) < new Date()) return { code: 'deadline', label: '报名已截止', actionable: false };
    if (start && start > until) return { code: 'future', label: `${s.start.slice(5, 10).replace('-', '/')} 场次`, actionable: false };
    const dow = new Date(`${date}T12:00:00+08:00`).getUTCDay();
    if ((s.closedDays || []).includes(dow) || (s.weekendsOnly && ![0, 6].includes(dow))) return { code: 'closed', label: '所选日期不开放', actionable: false };
    if ((s.verifyWeekdays || []).includes(dow)) return { code: 'calendar', label: '先查当日预约日历', actionable: false };
    if (p.availability === 'verify') return { code: 'verify', label: '参与条件待核实', actionable: false };
    if (p.access.kind === 'event' && !start) return { code: 'calendar', label: '查看本期排期', actionable: false };
    if (p.access.kind === 'member') return { code: 'member', label: '须邀请或特定条件', actionable: false };
    if (p.access.kind === 'event') return { code: 'event', label: '当日活动 · 先查名额', actionable: true };
    if (p.access.kind === 'reserve') return { code: 'reserve', label: '需预约或登记', actionable: true };
    return { code: 'open', label: '常规可去', actionable: true };
  }

  const tripMinutes = p => 2 * p.travel[1] + p.stay[1];
  const tripLabel = p => {
    const n = tripMinutes(p);
    return Math.floor(n / 60) + '小时' + (n % 60 ? n % 60 + '分' : '');
  };

  function match(p, filters = state.explore) {
    const c = filters.category;
    if (c === 'sunset' && !p.sunset) return false;
    if (c === 'sunset' && filters.skyRegion && filters.skyRegion !== 'all' && p.sunset?.region !== filters.skyRegion) return false;
    if (c === 'indoor' && !isIndoor(p)) return false;
    if (filters.lowCommerce && p.curation?.commerce === 'high') return false;
    if (filters.untriedOnly && tried.has(p.id)) return false;
    if (filters.district && filters.district !== 'any' && p.district !== filters.district) return false;
    if (c === 'run' && p.activity !== 'run') return false;
    if (c === 'walk' && p.activity === 'run') return false;
    if (c === 'sea' && !(p.moods || []).includes('sea')) return false;
    if (c === 'green' && !['nature', 'campus'].includes(p.type)) return false;
    if (c === 'food' && !['food', 'market'].includes(p.type)) return false;
    if (c === 'culture' && p.type !== 'culture') return false;
    if (c === 'campus' && p.type !== 'campus') return false;
    if (filters.total && filters.total !== 'any' && tripMinutes(p) > +filters.total * 60) return false;
    if (filters.commute !== 'any' && p.travel[1] > +filters.commute) return false;
    if (filters.budget !== 'any' && (p.costPending || p.cost[1] > +filters.budget)) return false;
    if (filters.noReserve && p.access.kind !== 'open') return false;
    if (filters.readyOnly && !dayStatus(p, filters.date).actionable) return false;

    const words = filters.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      const terms = [
        nameOf(p), p.name, p.playTitle, p.district, types[p.type], p.lead, p.description,
        p.entrance, p.transport, p.comfort?.shade, p.comfort?.terrain, p.comfort?.crowd,
        ...(p.spots || []).map(s => `${s.name} ${s.text || ''}`),
        ...(p.nearby || []).map(n => `${n.name} ${n.text || ''}`),
        ...(p.tips || []),
        p.runInfo ? `${p.runInfo.startEnd || ''} ${p.runInfo.surface || ''} 慢跑 跑步 绿道` : '散步',
        p.sunset ? '晚霞 黄昏 夕照 余晖' : '',
        p.sunset?.kind === 'sunset' ? '日落 夕阳' : '',
        isIndoor(p) ? '室内 避雨 雨天 下雨 空调 躲雨' : '',
        !p.costPending && p.cost[1] <= 10 ? '免费 零元 低预算 十元' : '',
        (p.moods || []).includes('sea') ? '海边 看海 海风' : '',
        (p.moods || []).includes('lake') || (p.moods || []).includes('water') ? '湖边 湖畔 河岸 水边' : '',
        p.type === 'campus' ? '学校 大学 校园' : '',
        p.type === 'food' ? '美食 小吃 逛吃' : ''
      ].join(' ').toLocaleLowerCase();
      if (!words.every(w => terms.includes(w))) return false;
    }
    return true;
  }

  function score(p) {
    return (p.type === 'nature' ? 70 : p.type === 'campus' ? 55 : 35)
      - p.travel[1] * 0.35
      + ((p.moods || []).includes('green') ? 8 : 0)
      + ((p.photoIds || []).length ? 3 : 0)
      - (p.activity === 'run' ? 8 : 0)
      - (p.curation?.commerce === 'high' ? 35 : p.curation?.commerce === 'mixed' ? 6 : 0);
  }

  function ordered(items, filters = state.explore) {
    return [...items].sort((a, b) => {
      const availability = +dayStatus(b, filters.date).actionable - +dayStatus(a, filters.date).actionable;
      if (availability) return availability;
      if (filters.sort === 'total') return tripMinutes(a) - tripMinutes(b);
      if (filters.sort === 'near') return a.travel[1] - b.travel[1] || a.cost[1] - b.cost[1];
      if (filters.sort === 'cheap') return a.cost[1] - b.cost[1] || a.travel[1] - b.travel[1];
      if (filters.sort === 'short') return a.stay[0] - b.stay[0] || a.travel[1] - b.travel[1];
      return score(b) - score(a) || nameOf(a).localeCompare(nameOf(b), 'zh-CN');
    });
  }

  function shuffled(items) {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      let j;
      if (globalThis.crypto?.getRandomValues) {
        const limit = Math.floor(4294967296 / (i + 1)) * (i + 1), value = new Uint32Array(1);
        do { crypto.getRandomValues(value); } while (value[0] >= limit);
        j = value[0] % (i + 1);
      } else j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function discoveryPool(moment = state.moment) {
    return places.filter(p => {
      if (!dayStatus(p, today).actionable || p.curation?.discovery === false || p.curation?.commerce === 'high') return false;
      if (moment === 'near') return p.travel[1] <= 30;
      if (moment === 'water') return isWater(p);
      if (moment === 'indoor') return isIndoor(p);
      if (moment === 'budget') return !p.costPending && p.cost[1] <= 10;
      if (moment === 'untried') return !tried.has(p.id);
      return true;
    });
  }

  function recommendations(force = false) {
    const group = p => p.discoveryGroup || p.areaId;
    const pool = discoveryPool(state.moment);
    const n = Math.min(3, new Set(pool.map(group)).size);
    if (!n) { recommendationIds = []; return []; }
    if (!force && recommendationIds.length === n && recommendationIds.every(id => pool.some(p => p.id === id))) {
      return recommendationIds.map(id => placeMap.get(id));
    }
    let previous = recommendationIds;
    if (!previous.length && state.moment === 'any') {
      try {
        const value = JSON.parse(localStorage.getItem(recommendationKey) || '[]');
        if (Array.isArray(value)) previous = value;
      } catch {}
    }
    const old = new Set(previous), fresh = pool.filter(p => !old.has(p.id));
    const candidates = shuffled(new Set(fresh.map(group)).size >= n ? fresh : pool);
    const out = [], areas = new Set();
    const add = p => { if (p && !areas.has(group(p)) && out.length < n) { out.push(p); areas.add(group(p)); } };
    if (state.moment === 'any' && !force) {
      const photos = candidates.filter(p => p.photoIds?.length);
      add(photos.find(isWater));
      add(photos.find(p => p.type === 'nature' && !isWater(p) && !areas.has(group(p))));
      add(photos.find(p => p.type !== 'nature' && !areas.has(group(p))));
      photos.forEach(add);
    }
    candidates.forEach(add);
    recommendationIds = shuffled(out).map(p => p.id);
    if (state.moment === 'any') {
      try { localStorage.setItem(recommendationKey, JSON.stringify(recommendationIds)); } catch {}
    }
    return recommendationIds.map(id => placeMap.get(id));
  }

  // Horizontal 16:10 Bookplate Covers
  function bookplateTone(p) {
    if (p.sunset) return 'sunset';
    if (p.activity === 'run') return 'run';
    if ((p.moods || []).includes('sea')) return 'sea';
    if ((p.moods || []).includes('lake') || (p.moods || []).includes('water')) return 'lake';
    return p.type || 'nature';
  }
  function bookplateSvg(tone) {
    if (tone === 'sea') return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-10 92q30-14 60 0t60 0 60 0 60 0 60 0M-10 112q30-14 60 0t60 0 60 0 60 0 60 0M-10 132q30-14 60 0t60 0 60 0 60 0 60 0" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="196" cy="40" r="22" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
    if (tone === 'lake') return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><ellipse cx="182" cy="112" rx="72" ry="24" fill="none" stroke="currentColor" stroke-width="1.1"/><ellipse cx="182" cy="112" rx="44" ry="14" fill="none" stroke="currentColor" stroke-width="1"/><path d="M16 94h208" stroke="currentColor" stroke-width=".9" stroke-dasharray="4 5"/></svg>';
    if (tone === 'sunset') return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="182" cy="88" r="36" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M0 98h240M28 114h184M62 128h116" stroke="currentColor" stroke-width="1"/></svg>';
    if (tone === 'run') return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M-10 132C46 112 72 78 134 72s74-24 114-58" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="6 4"/><path d="M-10 144C52 124 80 90 142 84s74-24 114-58" fill="none" stroke="currentColor" stroke-width=".9"/></svg>';
    if (tone === 'culture') return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M132 150V74a44 44 0 0 1 88 0v76" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M150 150V82a26 26 0 0 1 52 0v68" fill="none" stroke="currentColor" stroke-width=".9"/></svg>';
    if (tone === 'food' || tone === 'market') return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="192" cy="96" r="46" fill="none" stroke="currentColor" stroke-width="1.1"/><circle cx="192" cy="96" r="28" fill="none" stroke="currentColor" stroke-width=".9" stroke-dasharray="3 4"/></svg>';
    return '<svg class="bookplate-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M240 42c-66 10-108 42-128 108M240 76c-46 10-76 34-90 74" fill="none" stroke="currentColor" stroke-width="1.1"/><circle cx="194" cy="118" r="54" fill="none" stroke="currentColor" stroke-width=".9"/></svg>';
  }
  function bookplateIcon(tone) {
    const map = { sea: 'sea', lake: 'sea', sunset: 'sunset', run: 'run', culture: 'book', food: 'food', market: 'food', campus: 'pin', nature: 'leaf' };
    return icon(map[tone] || 'leaf');
  }

  function selectedPhotos(p) { return (p.photoIds || []).map(id => photoMap.get(id)).filter(Boolean); }
  function photoInfo(p) {
    const ph = selectedPhotos(p)[0];
    return { photo: ph || null, reference: !!ph && !!p.photoReference, caption: p.photoNote || ph?.caption || '实景待补' };
  }

  function responsivePhotoImg(photo, caption, eager = false, extraAttr = '') {
    const variants = (photo.variants || []).slice();
    const srcsetParts = [...variants.map(v => `${esc(v.file)} ${v.width}w`), `${esc(photo.file)} ${photo.width}w`];
    const fallbackSrc = variants.find(v => v.width >= 640)?.file || photo.file;
    return `<img src="${esc(fallbackSrc)}" srcset="${srcsetParts.join(', ')}" sizes="(max-width: 760px) calc(100vw - 30px), (max-width: 1080px) 46vw, 380px"${extraAttr} width="${photo.width}" height="${photo.height}" alt="${esc(caption)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`;
  }

  function media(p, guide = false, eager = false, failed = false) {
    const { photo, reference, caption } = photoInfo(p);
    if (failed || !photo) {
      const label = failed ? '图片暂不可用' : '实景待补';
      const tone = bookplateTone(p);
      const shortName = nameOf(p).replace(/（.*?）/g, '');
      return `<div class="bookplate tone-${esc(tone)}" role="img" aria-label="${esc(nameOf(p))}，${label}">${bookplateSvg(tone)}<div class="bookplate-center">${esc(shortName)}</div><span class="bookplate-foot"><span>${esc(p.district)} · ${label}</span>${bookplateIcon(tone)}</span></div>`;
    }
    if (guide) {
      const extraAttr = ` id="guide-hero-img" data-lightbox-src="${esc(photo.file)}" data-lightbox-caption="${esc(caption)}"`;
      return `<img src="${esc(photo.file)}"${extraAttr} width="${photo.width}" height="${photo.height}" alt="${esc(caption)}" loading="eager" decoding="async"><span class="guide-photo-caption" id="guide-hero-caption">${esc(caption)}</span>`;
    }
    return `${responsivePhotoImg(photo, caption, eager)}${reference ? '<span class="photo-reference">同片区参考图</span>' : ''}`;
  }

  function amapLinks(p, platform) {
    if (!platform) {
      const ua = navigator.userAgent || '';
      platform = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/i.test(ua) ? 'android' : 'web';
    }
    const raw = String(p.mapKeyword || p.entrance || nameOf(p)).trim();
    const destination = /深圳/.test(raw) ? raw : '深圳 ' + raw;
    const source = encodeURIComponent('深大出走');
    const name = encodeURIComponent(destination);
    const web = 'https://uri.amap.com/search?keyword=' + name + '&city=' + encodeURIComponent('深圳') + '&view=map&callnative=0';
    return {
      destination, web, native: platform !== 'web',
      primary: platform === 'ios' ? 'iosamap://path?sourceApplication=' + source + '&dname=' + name + '&dev=0&t=1&m=0'
        : platform === 'android' ? 'androidamap://poi?sourceApplication=' + source + '&keywords=' + name + '&dev=0'
        : web
    };
  }

  function coverSaveButton(p) {
    const yes = bookmarks.has(p.id);
    return `<button type="button" class="cover-save-btn" data-save="${esc(p.id)}" aria-label="${yes ? '取消想去：' : '收藏想去：'}${esc(nameOf(p))}" aria-pressed="${yes}">${icon('heart')}</button>`;
  }
  function saveButton(p) {
    const yes = bookmarks.has(p.id);
    return `<button type="button" class="save-button" data-save="${esc(p.id)}" aria-label="${yes ? '取消想去：' : '收藏想去：'}${esc(nameOf(p))}" aria-pressed="${yes}">${icon('heart')}<span>${yes ? '已想去' : '想去'}</span></button>`;
  }
  function triedButton(p) {
    const yes = tried.has(p.id);
    return `<button type="button" class="tried-button" data-tried-toggle="${esc(p.id)}" aria-label="${yes ? '取消去过标记：' : '标记去过：'}${esc(nameOf(p))}" aria-pressed="${yes}">${icon('check')}<span>${yes ? '已去过' : '去过'}</span></button>`;
  }
  function mapAction(p, guide = false) {
    if (p.navigation?.kind === 'verify') {
      return `<a class="${guide ? 'primary-button' : 'map-link'}" href="${safeUrl(p.navigation.url || p.access.url)}" target="_blank" rel="noopener noreferrer">${esc(p.navigation.label || '先确认集合点')} ↗</a>`;
    }
    return `<a class="${guide ? 'primary-button' : 'map-link'}" data-map href="${esc(amapLinks(p).primary)}" aria-label="高德导航到${esc(p.entrance)}">${icon('nav')}${guide ? '打开高德导航' : '导航'}</a>`;
  }
  function entryLinks(p) {
    const inviteBtn = `<button type="button" class="invite-copy-btn" data-copy-invite="${esc(p.id)}">${icon('share')}<span>复制行程发朋友</span></button>`;
    if (p.navigation?.kind === 'verify') {
      return `<div class="guide-entry-links"><a href="${safeUrl(p.navigation.url || p.access.url)}" target="_blank" rel="noopener noreferrer">${esc(p.navigation.label)} ↗</a>${inviteBtn}</div>`;
    }
    const alts = (p.mapAlternatives || []).length
      ? `<div class="map-alternatives"><span>也可以选</span>${p.mapAlternatives.map(a => `<a data-map href="${esc(amapLinks({ ...p, mapKeyword: a.keyword, entrance: a.name }).primary)}">${esc(a.name)} ${icon('nav')}</a>`).join('')}</div>`
      : '';
    return `<div class="guide-entry-links"><a href="${safeUrl(amapLinks(p).web)}" target="_blank" rel="noopener noreferrer">高德网页版 ↗</a>${inviteBtn}</div>${alts}`;
  }

  function cardTitle(title) {
    const chars = [...String(title || '')];
    if (chars.length <= 1) return `${esc(title)}<span class="card-title-arrow" aria-hidden="true">→</span>`;
    return `${esc(chars.slice(0, -1).join(''))}<span class="card-title-tail">${esc(chars[chars.length - 1])}<span class="card-title-arrow" aria-hidden="true">→</span></span>`;
  }

  function card(p, index = 0, date = today, showNote = false) {
    const status = dayStatus(p, date);
    const kindLabel = p.activity === 'run' ? `慢跑 ${runDistance(p)}` : types[p.type];
    const badges = [
      p.sunset ? '<span class="badge badge-sunset">可看晚霞</span>' : '',
      isIndoor(p) ? '<span class="badge badge-indoor">室内避雨</span>' : '',
      tried.has(p.id) ? '<span class="badge badge-tried">已去过</span>' : '',
      status.code !== 'open' ? `<span class="badge badge-status">${esc(status.label)}</span>` : ''
    ].filter(Boolean).join('');
    const noteText = showNote ? (notes.get(p.id) || '').trim() : '';
    return `<article class="place-card" data-place="${esc(p.id)}">
      <div class="card-cover-wrap">
        <a class="card-cover-link" href="#place=${encodeURIComponent(p.id)}" data-guide="${esc(p.id)}" tabindex="-1" aria-hidden="true">${media(p, false, index < 3)}</a>
        <span class="card-cover-pill">${esc(p.district)} · ${esc(kindLabel)}</span>
        ${coverSaveButton(p)}
      </div>
      <a class="card-body" href="#place=${encodeURIComponent(p.id)}" data-guide="${esc(p.id)}">
        <h3>${cardTitle(nameOf(p))}</h3>
        ${badges ? `<div class="card-badges">${badges}</div>` : ''}
        <p class="card-lead">${esc(shortIntro(p))}</p>
        ${noteText ? `<p class="card-user-note">笔记：${esc(noteText)}</p>` : ''}
        <span class="card-stay-line">往返含游玩 · 建议预留 ${tripLabel(p)}</span>
      </a>
      <div class="card-footer">
        <div class="card-meta"><span>单程 ${compactDuration(p.travel)}</span><span>·</span><span class="fare">${p.costPending ? '费用待核' : fare(p.cost)}</span></div>
        ${mapAction(p)}
      </div>
    </article>`;
  }

  // Desktop Hero Spotlight Postcard
  function pickSpotlight(force = false) {
    const photoPool = places.filter(p =>
      dayStatus(p, today).actionable && p.curation?.commerce !== 'high' && p.curation?.discovery !== false &&
      selectedPhotos(p).length > 0 && !p.photoReference
    );
    if (!photoPool.length) return null;
    if (!force && spotlightId && photoPool.some(p => p.id === spotlightId)) return placeMap.get(spotlightId);
    const others = photoPool.filter(p => p.id !== spotlightId);
    const picked = shuffled(others.length ? others : photoPool)[0];
    spotlightId = picked.id;
    return picked;
  }

  function renderSpotlight(force = false) {
    const box = $('#hero-spotlight');
    if (!box) return;
    const p = pickSpotlight(force);
    if (!p) { box.hidden = true; return; }
    box.hidden = false;
    const { photo, caption } = photoInfo(p);
    box.innerHTML = `<button type="button" class="spotlight-refresh" data-refresh-spotlight aria-label="换一张实景明信片" title="换一张">${icon('refresh')}</button>
      <a class="spotlight-link" href="#place=${encodeURIComponent(p.id)}" data-guide="${esc(p.id)}">
        <img src="${esc(photo.file)}" alt="${esc(caption)}" loading="eager" decoding="async">
        <div class="spotlight-scrim" aria-hidden="true"></div>
        <span class="spotlight-top-tag">今日深圳实景 · ${esc(p.district)}</span>
        <div class="spotlight-content">
          <div class="spotlight-meta"><span>${esc(types[p.type])}</span><span>·</span><span>单程约 ${compactDuration(p.travel)}</span><span>·</span><span>${p.costPending ? '费用待核' : fare(p.cost)}</span></div>
          <h3>${esc(nameOf(p))}</h3>
          <p>${esc(shortIntro(p))}</p>
          <div class="spotlight-foot"><span>${esc(p.playTitle || '慢慢待一会儿')}</span><span class="spotlight-cta">看详情 →</span></div>
        </div>
      </a>`;
  }

  function renderCollections() {
    const grid = $('#collections-grid');
    if (!grid || !places.length) return;
    grid.innerHTML = COLLECTIONS.map(col => {
      const matched = places.filter(p => match(p, cleanFilters({ ...defaults, ...col.patch })));
      const pref = placeMap.get(col.preferredPlace);
      const coverPlace = (pref && selectedPhotos(pref).length ? pref : null) || matched.find(p => selectedPhotos(p).length && !p.photoReference) || matched.find(p => selectedPhotos(p).length);
      const photo = (coverPlace ? selectedPhotos(coverPlace)[0] : null) || (col.fallbackPhotoId ? photoMap.get(col.fallbackPhotoId) : null);
      const imgSrc = photo ? (photo.variants?.find(v => v.width >= 640)?.file || photo.file) : '';
      return `<button type="button" class="collection-card" data-collection="${esc(col.id)}">
        ${imgSrc ? `<img src="${esc(imgSrc)}" alt="" loading="lazy" decoding="async">` : ''}
        <div class="collection-scrim" aria-hidden="true"></div>
        <span class="collection-count">${matched.length} 处</span>
        <strong>${esc(col.title)}</strong>
        <small>${esc(col.subtitle)}</small>
      </button>`;
    }).join('');
  }

  function renderCommuteRings() {
    const grid = $('#commute-rings-grid');
    if (!grid || !places.length) return;
    const rings = [
      { max: '30', title: '30分内', label: '校边日常', sub: '下课后随时能走' },
      { max: '45', title: '45分内', label: '轻轻松松', sub: '半个下午刚刚好' },
      { max: '60', title: '60分内', label: '换个片区', sub: '海边、湖畔与老街' },
      { max: '90', title: '90分内', label: '半天出走', sub: '留出余量慢慢逛' }
    ];
    grid.innerHTML = rings.map(r => {
      const count = places.filter(p => match(p, { ...defaults, lowCommerce: state.explore.lowCommerce, commute: r.max })).length;
      return `<button type="button" class="ring-card" data-commute-ring="${r.max}"><div class="ring-top"><span class="ring-time">${r.title}</span><span class="ring-count">${count}处</span></div><span class="ring-label">${r.label}</span><span class="ring-sub">${r.sub}</span></button>`;
    }).join('');
  }

  function appliedFilters(filters = state.explore) {
    return [
      filters.skyRegion && filters.skyRegion !== 'all' && ['skyRegion', skyRegions[filters.skyRegion] + '附近'],
      filters.district && filters.district !== 'any' && ['district', filters.district + '区'],
      filters.lowCommerce && ['lowCommerce', '避开强商业'],
      filters.untriedOnly && ['untriedOnly', '还没去过'],
      filters.total !== 'any' && ['total', `往返含游玩${filters.total}小时内`],
      filters.commute !== 'any' && ['commute', `单程${filters.commute}分内`],
      filters.budget !== 'any' && ['budget', `¥${filters.budget}以内`],
      filters.date !== today && ['date', `${filters.date.slice(5).replace('-', '/')}出发`],
      filters.noReserve && ['noReserve', '无需预约'],
      filters.readyOnly && ['readyOnly', '今天可去']
    ].filter(Boolean);
  }

  function syncNav() {
    $$('[data-nav]').forEach(el => {
      if (el.dataset.nav === state.view) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
    const savedCount = places.filter(p => bookmarks.has(p.id)).length;
    $$('[data-saved-count]').forEach(el => { el.textContent = savedCount; el.hidden = savedCount === 0; });
    $('#library-count').textContent = places.length;
    if ($('#library-count-cta')) $('#library-count-cta').textContent = places.length;
    $('#explore-library-count').textContent = `${places.length}项收录`;
    for (const view of ['discover', 'explore', 'saved']) $(`#${view}-view`).hidden = state.view !== view;
  }

  function renderDiscover() {
    updateGreeting();
    renderSpotlight(false);
    $$('[data-moment]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.moment === state.moment)));
    const recs = recommendations();
    if (recs.length) {
      $('#recommend-grid').innerHTML = recs.map((p, i) => card(p, i, today)).join('');
    } else {
      $('#recommend-grid').innerHTML = `<div class="empty-state"><svg class="icon"><use href="#i-leaf"/></svg><h2>这一项下暂时没有新去处</h2><p>换个状态试试，或去探索页慢慢挑。</p></div>`;
    }
    const poolSize = discoveryPool(state.moment).length;
    $('#shuffle').disabled = poolSize <= recs.length;
    renderCollections();
    renderCommuteRings();
  }

  function renderSearchHints() {
    const box = $('#search-hints');
    if (!box) return;
    if (state.explore.query.trim()) { box.hidden = true; return; }
    box.hidden = false;
    const recentHtml = recentQueries.length
      ? `<span class="hints-label">最近</span>${recentQueries.map(q => `<button type="button" class="hint-chip" data-quick-query="${esc(q)}">${esc(q)}</button>`).join('')}<button type="button" class="hint-clear" id="clear-recent">清空</button>`
      : `<span class="hints-label">常搜</span>${hotQueries.map(q => `<button type="button" class="hint-chip" data-quick-query="${esc(q)}">${esc(q)}</button>`).join('')}`;
    box.innerHTML = recentHtml;
  }

  function renderExplore() {
    const f = state.explore;
    const matches = ordered(places.filter(p => match(p, f)), f);
    const active = appliedFilters(f);
    if ($('#search').value !== f.query) $('#search').value = f.query;
    $('#clear-search').hidden = !f.query;
    $('#sort').value = f.sort;
    $('#quick-ready').setAttribute('aria-pressed', String(f.readyOnly));
    $$('[data-category]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.category === f.category)));
    $$('[data-layout]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.layout === layoutMode)));
    $('#explore-grid').classList.toggle('is-compact', layoutMode === 'compact');

    const activeCol = f.collection ? COLLECTIONS.find(c => c.id === f.collection) : null;
    const colBanner = $('#collection-banner');
    if (activeCol) {
      colBanner.hidden = false;
      colBanner.innerHTML = `<div><strong>专辑 · ${esc(activeCol.title)}</strong><p>${esc(activeCol.subtitle)}</p></div><button type="button" data-exit-collection>退出专辑</button>`;
    } else colBanner.hidden = true;

    renderSearchHints();
    $('#filter-count').textContent = active.length;
    $('#filter-count').hidden = !active.length;
    $('#result-count').textContent = `${matches.length} 处`;
    $('#active-filters').hidden = !active.length;
    $('#active-filters').innerHTML = active.map(([key, label]) => `<button type="button" class="active-filter" data-remove-filter="${key}" aria-label="移除筛选：${esc(label)}">${esc(label)}${icon('close')}</button>`).join('');
    const sunsetNote = f.category === 'sunset' ? '<span>选开阔的天色，不保证每天有霞。建议日落前 30–45 分钟到，按当季日落时间安排。</span>' : '';
    const indoorNote = f.category === 'indoor' ? '<span>室内为主或含室内延伸的去处，雨天和烈日正午更从容；接驳步行仍请带伞。</span>' : '';
    $('#search-summary').hidden = !f.query.trim() && !sunsetNote && !indoorNote;
    $('#search-summary').innerHTML = (f.query.trim() ? `“<strong>${esc(f.query.trim())}</strong>”的搜索结果` : '') + sunsetNote + indoorNote;
    $('#sunset-context').hidden = f.category !== 'sunset' && f.forecastMode !== 'sunrise';
    $('#sunset-context-text').textContent = f.forecastMode === 'sunrise'
      ? '早场请先核对开园与首班车'
      : f.skyRegion !== 'all' ? `${skyRegions[f.skyRegion]}附近 · 片区评分仅供参考` : '先看看这三天的晚霞评分';
    $('#explore-grid').innerHTML = matches.slice(0, state.limit).map((p, i) => card(p, i, f.date)).join('');
    $('#explore-empty').hidden = matches.length > 0;
    $('#load-more').hidden = matches.length <= state.limit;
    $('#load-more').textContent = `再看看更多 · 还有 ${Math.max(0, matches.length - state.limit)} 处`;
  }

  function renderSaved() {
    const wantList = [...bookmarks].reverse().map(id => placeMap.get(id)).filter(Boolean);
    const triedList = [...tried].reverse().map(id => placeMap.get(id)).filter(Boolean);
    $('#tab-want-count').textContent = wantList.length;
    $('#tab-tried-count').textContent = triedList.length;
    $$('[data-saved-tab]').forEach(el => el.setAttribute('aria-selected', String(el.dataset.savedTab === state.savedTab)));

    const progress = $('#saved-progress');
    if (triedList.length > 0) {
      const coveredDistricts = [...new Set(triedList.map(p => p.district))];
      const pct = Math.min(100, Math.round((triedList.length / Math.max(1, places.length)) * 100));
      progress.hidden = false;
      progress.innerHTML = `<div class="progress-top"><strong>已走过 ${triedList.length} / ${places.length} 处</strong><span>覆盖 ${coveredDistricts.length} / ${districts.length} 个区 · ${pct}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><div class="progress-districts">${coveredDistricts.map(d => `<span>${esc(d)}</span>`).join('')}</div>`;
    } else progress.hidden = true;

    const list = state.savedTab === 'tried' ? triedList : wantList;
    $('#saved-total').textContent = `想去 ${wantList.length} · 去过 ${triedList.length}`;
    $('#saved-note').textContent = state.savedTab === 'tried'
      ? '你标记为“去过”的足迹与笔记，仅保存在当前浏览器。'
      : '最近收藏的在前面，仅保存在当前浏览器。';
    $('#saved-empty').hidden = list.length > 0;
    $('#saved-empty-title').textContent = state.savedTab === 'tried' ? '还没有标记去过的去处' : '把想去的地方，先存起来';
    $('#saved-empty-desc').textContent = state.savedTab === 'tried' ? '在路线详情里点一下“去过”，慢慢攒下自己的深圳地图。' : '看到喜欢的去处，点一下卡片右上角红心就好。';
    $('#saved-grid').innerHTML = list.map((p, i) => card(p, i, today, true)).join('');
  }

  function render() {
    syncNav();
    if (state.view === 'discover') renderDiscover();
    else if (state.view === 'explore') renderExplore();
    else renderSaved();
  }

  // Decision Helper ("留白一签")
  function decidePool() {
    return places.filter(p => {
      if (!dayStatus(p, today).actionable || p.curation?.commerce === 'high' || p.curation?.discovery === false) return false;
      if (decideState.time !== 'any' && p.travel[1] > +decideState.time) return false;
      if (decideState.vibe === 'green') return ['nature', 'campus'].includes(p.type);
      if (decideState.vibe === 'water') return isWater(p);
      if (decideState.vibe === 'indoor') return isIndoor(p);
      if (decideState.vibe === 'food') return ['food', 'market', 'culture'].includes(p.type);
      return true;
    });
  }

  function rollDecide(avoidCurrent = true) {
    const pool = decidePool();
    const resultEl = $('#decide-result'), goBtn = $('#decide-go');
    $$('[data-decide-time]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.decideTime === decideState.time)));
    $$('[data-decide-vibe]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.decideVibe === decideState.vibe)));
    if (!pool.length) {
      decideState.currentId = null;
      goBtn.disabled = true;
      resultEl.innerHTML = '<div class="decide-empty">这个组合下暂时没有今天可安排的去处，放宽一点时间或氛围试试。</div>';
      return;
    }
    const candidates = avoidCurrent && pool.length > 1 ? pool.filter(p => p.id !== decideState.currentId) : pool;
    const picked = shuffled(candidates)[0];
    decideState.currentId = picked.id;
    goBtn.disabled = false;
    const reasonParts = [
      picked.travel[1] <= 30 ? '离校很近' : `单程约 ${compactDuration(picked.travel)}`,
      isIndoor(picked) ? '可室内避雨' : picked.sunset ? '适合看晚霞' : types[picked.type],
      !picked.costPending && picked.cost[1] <= 10 ? '几乎零成本' : picked.costPending ? '' : `约 ${fare(picked.cost)}`
    ].filter(Boolean);
    resultEl.innerHTML = `<div class="decide-card">
      <div class="decide-card-media">${media(picked, false, true)}</div>
      <div class="decide-card-info">
        <span class="decide-reason">${esc(reasonParts.join(' · '))}</span>
        <h3>${esc(nameOf(picked))}</h3>
        <p>${esc(picked.description || shortIntro(picked))}</p>
        <div class="decide-facts"><span>${esc(picked.district)}</span><span>建议停留 ${duration(picked.stay)}</span><span>${picked.access.kind === 'open' ? '无需预约' : '需预约或查名额'}</span></div>
      </div>
    </div>`;
  }

  function openDecide(push = true) {
    if (overlay) return;
    if (push) {
      recordCurrent();
      returnFocus = document.activeElement;
      returnGuideId = null;
      history.pushState(snapshot({ overlay: { type: 'decide' } }), '', viewUrl(state.view));
    }
    rollDecide(false);
    showOverlay('decide');
  }

  // Routing & History
  function snapshot(override = {}) {
    return { marker: historyKey, view: state.view, explore: { ...state.explore }, limit: state.limit, scrollY: window.scrollY || 0, overlay: null, ...override };
  }
  const baseUrl = () => location.href.split('#')[0];
  const viewUrl = view => `${baseUrl()}#${view}`;
  function recordCurrent() {
    if (history.state?.marker === historyKey) {
      const y = overlay ? history.state.scrollY : window.scrollY || 0;
      viewScroll[state.view] = y;
      history.replaceState(snapshot({ overlay: history.state.overlay, scrollY: y }), '', location.href);
    }
  }
  function replaceRoute() { history.replaceState(snapshot(), '', viewUrl(state.view)); }
  function restorePosition(y = 0) { requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'instant' })); }

  function hideOverlays() {
    document.body.appendChild($('#toast'));
    for (const id of ['lightbox-dialog', 'guide-dialog', 'filter-dialog', 'decide-dialog', 'about-dialog']) {
      if ($(`#${id}`)?.open) $(`#${id}`).close();
    }
    overlay = null;
    draft = null;
    document.body.classList.remove('modal-open');
  }

  function focusReturn() {
    if (returnFocus?.isConnected) { returnFocus.focus({ preventScroll: true }); return; }
    const cardLink = returnGuideId && $$('[data-guide]', $(`#${state.view}-view`)).find(el => el.dataset.guide === returnGuideId);
    if (cardLink) { cardLink.focus({ preventScroll: true }); return; }
    $(`#${state.view === 'saved' ? 'saved' : state.view === 'explore' ? 'explore' : 'discover'}-title`).focus({ preventScroll: true });
  }

  function showOverlay(type) {
    overlay = type;
    document.body.classList.add('modal-open');
    $(`#${type}-dialog`).appendChild($('#toast'));
    $(`#${type}-dialog`).showModal();
    $(`#${type}-dialog`).scrollTop = 0;
  }

  function restoreRoute(entry) {
    closingOverlay = false;
    const previousOverlay = overlay;
    hideOverlays();
    if (entry?.marker === historyKey) {
      state.view = ['discover', 'explore', 'saved'].includes(entry.view) ? entry.view : 'discover';
      state.explore = cleanFilters(entry.explore);
      state.limit = Math.max(12, Number(entry.limit) || 12);
    } else {
      state.view = location.hash === '#saved' ? 'saved' : ['#explore', '#running'].includes(location.hash) || location.hash.startsWith('#collection=') ? 'explore' : 'discover';
      if (location.hash === '#running') state.explore = { ...defaults, category: 'run' };
    }
    if (pendingFilterApply) {
      state.explore = cleanFilters({ ...state.explore, ...pendingFilterApply });
      state.limit = 12;
      pendingFilterApply = null;
      replaceRoute();
      persist();
    }
    viewScroll[state.view] = entry?.scrollY || 0;
    render();
    restorePosition(entry?.scrollY || 0);
    if (entry?.overlay?.type === 'guide' && placeMap.has(entry.overlay.id)) showGuide(entry.overlay.id, entry.overlay.date || today);
    else if (entry?.overlay?.type === 'filter') prepareFilters(false);
    else if (entry?.overlay?.type === 'decide') openDecide(false);
    else if (entry?.overlay?.type === 'about') showAbout(false);
    else if (previousOverlay) focusReturn();
  }

  function navigate(view, { reset = false, initial = {}, preset = null, commute = null, collection = null, focusSearch = false } = {}) {
    if (!['discover', 'explore', 'saved'].includes(view)) return;
    recordCurrent();
    hideOverlays();
    if (reset) {
      state.explore = cleanFilters({ ...defaults, lowCommerce: state.explore.lowCommerce, ...initial });
      state.limit = 12;
    }
    if (preset) {
      state.explore = { ...defaults, lowCommerce: state.explore.lowCommerce, category: preset === 'near' ? 'all' : preset, commute: preset === 'near' ? '45' : 'any' };
      state.limit = 12;
    }
    if (commute) {
      state.explore = { ...defaults, lowCommerce: state.explore.lowCommerce, commute };
      state.limit = 12;
    }
    if (collection) {
      const col = COLLECTIONS.find(c => c.id === collection);
      if (col) { state.explore = cleanFilters({ ...defaults, ...col.patch, collection: col.id }); state.limit = 12; }
    }
    const changed = state.view !== view || reset || preset || commute || collection;
    const y = reset || preset || commute || collection || state.view === view ? 0 : viewScroll[view] || 0;
    state.view = view;
    render();
    const targetUrl = collection ? `${baseUrl()}#collection=${encodeURIComponent(collection)}` : viewUrl(view);
    if (changed) history.pushState(snapshot({ scrollY: y }), '', targetUrl);
    else replaceRoute();
    window.scrollTo({ top: y, behavior: 'instant' });
    persist();
    if (focusSearch) $('#search').focus({ preventScroll: true });
    else $(`#${view === 'discover' ? 'discover' : view === 'saved' ? 'saved' : 'explore'}-title`).focus({ preventScroll: true });
  }

  function editExplore(patch) {
    if (patch.category && patch.category !== state.explore.category) patch = { skyRegion: 'all', forecastMode: '', collection: '', ...patch };
    state.explore = cleanFilters({ ...state.explore, ...patch });
    state.limit = 12;
    renderExplore();
    replaceRoute();
    persist();
  }

  function resetExplore() { editExplore({ ...defaults }); $('#search').focus({ preventScroll: true }); }

  // Filter Draft Sheet with Live District Counts
  function updateDistrictLabels() {
    for (const d of districts) {
      const el = $(`[data-district-label="${d}"]`);
      if (!el) continue;
      const cnt = places.filter(p => p.district === d && (!draft?.lowCommerce || p.curation?.commerce !== 'high')).length;
      el.innerHTML = `${esc(d)}<small class="district-count">${cnt}</small>`;
    }
  }
  function syncDraftInputs() {
    for (const el of $$('[data-draft]')) {
      const key = el.dataset.draft;
      if (el.type === 'radio') el.checked = el.value === draft[key];
      else if (el.type === 'checkbox') el.checked = draft[key];
      else el.value = draft[key];
    }
  }
  function prepareFilters(push = true) {
    if (overlay) return;
    if (push) {
      recordCurrent();
      returnFocus = document.activeElement;
      returnGuideId = null;
      history.pushState(snapshot({ overlay: { type: 'filter' } }), '', viewUrl(state.view));
    }
    draft = { ...state.explore };
    syncDraftInputs();
    updateDistrictLabels();
    $('#trip-date').min = today;
    updateDraftCount();
    showOverlay('filter');
  }
  function updateDraftCount() { if (draft) $('#apply-filters').textContent = `查看 ${places.filter(p => match(p, draft)).length} 处`; }
  function closeOverlay(apply = false) {
    if (!overlay || closingOverlay) return;
    if (apply && overlay === 'filter') pendingFilterApply = { ...draft };
    if (history.state?.marker === historyKey && history.state.overlay) { closingOverlay = true; history.back(); }
    else {
      const next = pendingFilterApply;
      pendingFilterApply = null;
      hideOverlays();
      if (next) { state.explore = cleanFilters(next); state.limit = 12; render(); persist(); }
      replaceRoute();
      focusReturn();
    }
  }

  // Guide Modal with Sticky Scroll Bar
  function openGuide(id) {
    if (!placeMap.has(id)) return;
    if (overlay === 'decide') {
      hideOverlays();
      const date = today;
      returnGuideId = id;
      history.replaceState(snapshot({ overlay: { type: 'guide', id, date } }), '', `${baseUrl()}#place=${encodeURIComponent(id)}`);
      showGuide(id, date);
      return;
    }
    if (overlay) return;
    recordCurrent();
    returnFocus = document.activeElement;
    returnGuideId = id;
    const date = state.view === 'explore' ? state.explore.date : today;
    history.pushState(snapshot({ overlay: { type: 'guide', id, date } }), '', `${baseUrl()}#place=${encodeURIComponent(id)}`);
    showGuide(id, date);
  }

  function switchGuide(id) {
    if (!placeMap.has(id)) return;
    const date = state.view === 'explore' ? state.explore.date : today;
    returnGuideId = id;
    history.replaceState(snapshot({ overlay: { type: 'guide', id, date } }), '', `${baseUrl()}#place=${encodeURIComponent(id)}`);
    $('#guide-content').innerHTML = guide(placeMap.get(id), date);
    $('#guide-dialog').scrollTop = 0;
  }

  function runGuide(p) {
    const r = p.runInfo;
    if (!r) return '';
    const specs = [
      ['路面', r.surface], ['坡度', r.grade], ['遮阴', r.shade],
      ['路口', r.crossings], ['人流', r.crowd], ['时段', r.bestTime], ['补水与厕所', r.support]
    ].filter(([, val]) => val);
    return `<section class="run-guide"><div class="run-heading"><h3>这段怎么跑</h3><strong>${runDistance(p)}</strong></div><p>${esc(r.startEnd)}</p><small>${esc(r.routeType)} · 建议累计跑量，可随时折返</small></section><section class="comfort-grid"><span class="guide-section-label">跑道与现场条件</span><div class="comfort-cards">${specs.map(([label, val]) => `<div class="comfort-card"><strong>${label}</strong><p>${esc(val)}</p></div>`).join('')}</div></section>`;
  }

  function sunsetGuide(p) {
    if (!p.sunset) return '';
    const s = p.sunset;
    return `<section class="sunset-guide"><div>${icon('sunset')}<h3>看晚霞</h3><span>${s.kind === 'sunset' ? '夕照与晚霞' : '天色与余晖'}</span></div><strong>${esc(s.spot)}</strong><p>${esc(s.note)}</p></section>`;
  }

  function comfortGrid(p) {
    if (p.runInfo || !p.comfort) return '';
    const items = [['遮阴', p.comfort.shade], ['可坐', p.comfort.seats], ['人流', p.comfort.crowd], ['坡度', p.comfort.terrain]].filter(([, v]) => v);
    if (!items.length) return '';
    return `<section class="comfort-grid"><span class="guide-section-label">现场体感</span><div class="comfort-cards">${items.map(([k, v]) => `<div class="comfort-card"><strong>${k}</strong><p>${esc(v)}</p></div>`).join('')}</div></section>`;
  }

  function relatedSection(p) {
    const siblings = (areaSiblings.get(p.areaId) || []).filter(other => other.id !== p.id);
    const nearList = p.nearby || [];
    if (!nearList.length && !siblings.length) return '';
    return `<section class="guide-related">${nearList.length ? `<span class="guide-section-label">顺路逛逛</span><div class="nearby-list">${nearList.map(n => `<div class="nearby-item"><strong>${esc(n.name)}</strong>${n.text ? `<p>${esc(n.text)}</p>` : ''}</div>`).join('')}</div>` : ''}${siblings.length ? `<span class="guide-section-label" style="${nearList.length ? 'margin-top:16px' : ''}">同片区还有其他玩法</span><div class="sibling-links">${siblings.map(s => `<button type="button" class="sibling-link" data-switch-guide="${esc(s.id)}">${s.activity === 'run' ? icon('run') : icon('leaf')}<span>${esc(s.playTitle || nameOf(s))}</span></button>`).join('')}</div>` : ''}</section>`;
  }

  function guide(p, date = today) {
    const status = dayStatus(p, date), r = p.runInfo;
    const allPhotos = selectedPhotos(p);
    const hasDistinctPlayTitle = p.playTitle && p.playTitle !== nameOf(p) && p.playTitle !== p.lead;
    const hasDistinctStory = p.description && p.description.trim() !== String(p.lead || '').trim();
    const galleryThumbs = allPhotos.length > 1
      ? `<div class="guide-gallery-thumbs" role="group" aria-label="切换照片">${allPhotos.map((ph, idx) => `<button type="button" class="guide-thumb-btn" data-gallery-src="${esc(ph.file)}" data-gallery-caption="${esc(idx === 0 && p.photoNote ? p.photoNote : ph.caption)}" aria-label="查看第 ${idx + 1} 张照片" aria-pressed="${idx === 0}"><img src="${esc((ph.variants?.[0]?.file) || ph.file)}" alt=""></button>`).join('')}</div>`
      : '';
    const badges = [
      isIndoor(p) ? '<span class="badge badge-indoor">室内避雨</span>' : '',
      p.sunset ? '<span class="badge badge-sunset">可看晚霞</span>' : ''
    ].filter(Boolean).join('');
    const currentNote = notes.get(p.id) || '';

    return `<div class="guide-sticky-bar" id="guide-sticky-bar">
      <button type="button" class="icon-button" data-close-overlay aria-label="返回列表">${icon('back')}</button>
      <span class="guide-sticky-title">${esc(nameOf(p))}</span>
      <button type="button" class="share-button" data-share="${esc(p.id)}">${icon('share')}<span>分享</span></button>
    </div>
    <div class="guide-top">${media(p, true, true)}${galleryThumbs}</div>
    <div class="guide-main">
      <div class="guide-kicker"><span>${esc(p.district)} · ${p.activity === 'run' ? '轻松慢跑 · ' + runDistance(p) : esc(types[p.type])}</span>${badges}</div>
      <h2 id="guide-title">${esc(nameOf(p))}</h2>
      ${hasDistinctPlayTitle ? `<p class="guide-play-title">${esc(p.playTitle)}</p>` : ''}
      <p class="guide-lead">${esc(shortIntro(p))}</p>
      ${hasDistinctStory ? `<p class="guide-story">${esc(p.description)}</p>` : ''}
      <div class="guide-summary">
        <div><small>单程 · 约</small><strong>${duration(p.travel)}</strong></div>
        <div><small>建议停留</small><strong>${duration(p.stay)}</strong></div>
        <div><small>人均 · 约</small><strong>${p.costPending ? '费用待核' : fare(p.cost)}</strong></div>
      </div>
      <p class="small-note">往返含游玩，建议预留 ${tripLabel(p)}。按两程交通和停留时间的上限估算，另留排队时间。</p>
      ${status.code !== 'open' ? `<div class="guide-prerequisite"><strong>${esc(status.label)}</strong><span>${esc(status.code === 'expired' ? '本场已结束，留作下次灵感' : status.code === 'future' ? '留意具体场次与报名名额' : p.type === 'campus' ? '先确认入校、图书馆与餐饮权限' : '出发前确认当天开放与参与条件')}</span>${p.access.url ? `<br><a href="${safeUrl(p.access.url)}" target="_blank" rel="noopener noreferrer">查看官方信息 ↗</a>` : ''}</div>` : ''}
      <div class="guide-entry">
        <span class="guide-section-label">${r ? '起跑接入点' : '从这里开始'}</span>
        <div class="guide-entry-row">
          <strong>${esc(p.entrance)}</strong>
          <button type="button" class="copy-btn" data-copy-entrance="${esc(p.entrance)}" aria-label="复制入口名称">${icon('copy')}<span>复制</span></button>
        </div>
        ${entryLinks(p)}
      </div>
      ${sunsetGuide(p)}
      ${r ? runGuide(p) : `<div class="guide-stops"><span class="guide-section-label">值得停一停</span><div class="stops-list">${p.spots.slice(0, 3).map((s, idx) => `<div class="stop-item"><span class="stop-num">0${idx + 1}</span><div class="stop-body"><strong>${esc(s.name)}</strong><p>${esc(s.text || '')}</p></div></div>`).join('')}</div></div>${comfortGrid(p)}`}
      ${relatedSection(p)}
      <section class="guide-personal">
        <span class="guide-section-label">我的足迹与笔记（仅存本机）</span>
        <div class="personal-toggles">
          <label class="toggle-chip"><input type="checkbox" data-tried="${esc(p.id)}" ${tried.has(p.id) ? 'checked' : ''}><span>去过这里</span></label>
          <label class="toggle-chip"><input type="checkbox" data-familiar="${esc(p.areaId)}" ${familiar.has(p.areaId) ? 'checked' : ''}><span>熟悉这片区</span></label>
        </div>
        <div class="personal-note-box">
          <label for="place-note-input">${icon('note')}<span>写一句留给自己的小提醒</span></label>
          <textarea id="place-note-input" data-note="${esc(p.id)}" maxlength="280" placeholder="例如：哪个出口更顺、哪张长椅吹风最舒服、下次想带一本书…">${esc(currentNote)}</textarea>
        </div>
      </section>
      <details class="practical-details">
        <summary>交通、费用与开放详情</summary>
        ${p.curation ? `<p><strong>体验取向</strong>${esc(p.curation.note)}</p>` : ''}
        ${p.sunset ? `<p><strong>晚霞返程</strong>${esc(p.sunset.leave)}</p><p>晚霞资料核对：${esc(p.sunset.checked)}。按当季日落时间提前30–45分钟到场，不保证每天有霞。</p>` : ''}
        <p><strong>交通</strong>${esc(p.transport)}</p>
        <p><strong>费用</strong>${esc(p.costNote)}</p>
        <p><strong>开放</strong>${esc(p.access.text)}</p>
        ${p.schedule.start ? `<p><strong>场次</strong>${esc(dateTime(p.schedule.start))}${p.schedule.end ? ' — ' + esc(dateTime(p.schedule.end)) : ''}</p>` : ''}
        ${p.schedule.deadline ? `<p><strong>报名截止</strong>${esc(dateTime(p.schedule.deadline))}</p>` : ''}
        ${p.schedule.note ? `<p>${esc(p.schedule.note)}</p>` : ''}
        ${r ? `<p><strong>跑法</strong>${r.turnPoints.map(t => esc(typeof t === 'string' ? t : t.name)).join(' → ')}</p><p>${esc(r.distanceNote)}</p><p>${esc(r.evidenceLimits)}</p>` : ''}
        ${p.tips.length ? `<p><strong>留意</strong>${p.tips.map(esc).join(' ')}</p>` : ''}
      </details>
      <details class="source-details">
        <summary>资料与照片来源 · ${esc(p.checked)}</summary>
        ${p.sources.map(s => `<div class="source-item"><a href="${safeUrl(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)} ↗</a>${s.evidence ? `<p>${esc(s.evidence)}</p>` : ''}</div>`).join('')}
        <p>${esc(p.sourceEvidence)}交通和费用为估算，以当天实际信息为准。</p>
        ${allPhotos.map(ph => `<p>照片：${esc(ph.caption)} · ${esc(ph.author)} · <a href="${safeUrl(ph.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(ph.license)}</a> · <a href="${safeUrl(ph.sourceUrl)}" target="_blank" rel="noopener noreferrer">原图</a>。${esc(ph.changes || '缩放与裁切')}</p>`).join('')}
        ${!allPhotos.length ? '<p>尚未取得对应点位的可用实景，封面为文字版式。</p>' : ''}
      </details>
    </div>
    <div class="guide-footer">${saveButton(p)}${triedButton(p)}${mapAction(p, true)}</div>`;
  }

  function showGuide(id, date) {
    $('#guide-content').innerHTML = guide(placeMap.get(id), date);
    showOverlay('guide');
  }

  function showAbout(push = true) {
    if (overlay) return;
    if (push) {
      recordCurrent();
      returnFocus = document.activeElement;
      returnGuideId = null;
      history.pushState(snapshot({ overlay: { type: 'about' } }), '', viewUrl(state.view));
    }
    applyTheme(themePref);
    $('#photo-credits').innerHTML = photos.map(ph => `<div class="credit-row"><img src="${esc((ph.variants?.[0]?.file) || ph.file)}" alt="${esc(ph.caption)}" loading="lazy"><div><strong>${esc(ph.caption)}</strong><p>${esc(ph.author)} · <a href="${safeUrl(ph.licenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(ph.license)}</a> · <a href="${safeUrl(ph.sourceUrl)}" target="_blank" rel="noopener noreferrer">原图</a></p><p>${esc(ph.changes || '缩放与版式裁切')}</p></div></div>`).join('');
    showOverlay('about');
  }

  function openLightbox(src, caption) {
    const dlg = $('#lightbox-dialog');
    if (!dlg) return;
    $('#lightbox-img').src = src;
    $('#lightbox-img').alt = caption || '';
    $('#lightbox-caption').textContent = caption || '';
    dlg.showModal();
  }

  // Bookmarks, Footprints & Backup
  function updateSavedButtons(id) {
    const p = placeMap.get(id), yes = bookmarks.has(id);
    const activeSave = !overlay && state.view === 'saved' && document.activeElement?.dataset.save;
    const oldIndex = activeSave ? $$('[data-save]', $('#saved-grid')).findIndex(el => el.dataset.save === activeSave) : -1;
    for (const el of $$('[data-save]')) {
      if (el.dataset.save === id) {
        el.setAttribute('aria-pressed', String(yes));
        el.setAttribute('aria-label', `${yes ? '取消想去：' : '收藏想去：'}${nameOf(p)}`);
        if (el.classList.contains('cover-save-btn')) el.innerHTML = icon('heart');
        else el.innerHTML = icon('heart') + `<span>${yes ? '已想去' : '想去'}</span>`;
      }
    }
    syncNav();
    if (state.view === 'saved') {
      renderSaved();
      if (activeSave) {
        const buttons = $$('[data-save]', $('#saved-grid'));
        const next = buttons.find(el => el.dataset.save === activeSave) || buttons[Math.min(Math.max(0, oldIndex), buttons.length - 1)];
        (next || $('#saved-title')).focus({ preventScroll: true });
      }
    }
  }

  function save(id) {
    if (!placeMap.has(id)) return;
    if (bookmarks.has(id)) {
      const order = [...bookmarks];
      bookmarks.delete(id);
      persist();
      updateSavedButtons(id);
      toast('已移出想去', () => {
        bookmarks.clear();
        for (const item of order) bookmarks.add(item);
        persist();
        updateSavedButtons(id);
        toast('已恢复到想去');
      });
    } else {
      bookmarks.add(id);
      persist();
      updateSavedButtons(id);
      toast('已加入想去');
    }
  }

  function toggleTried(id, explicit = null) {
    if (!placeMap.has(id)) return;
    const next = explicit === null ? !tried.has(id) : !!explicit;
    if (next) tried.add(id);
    else tried.delete(id);
    persist();
    for (const el of $$('[data-tried-toggle]')) {
      if (el.dataset.triedToggle === id) {
        el.setAttribute('aria-pressed', String(next));
        el.innerHTML = icon('check') + `<span>${next ? '已去过' : '去过'}</span>`;
      }
    }
    for (const el of $$(`input[data-tried="${CSS.escape(id)}"]`)) el.checked = next;
    render();
    toast(next ? '已记入足迹' : '已取消去过标记');
  }

  function exportBackup() {
    const payload = { app: 'szu-slow-days', exportedAt: new Date().toISOString(), saved: [...bookmarks], tried: [...tried], familiar: [...familiar], notes: Object.fromEntries(notes.entries()) };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `szu-slow-days-backup-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('已导出本地备份文件');
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
      let added = 0;
      for (const id of Array.isArray(parsed.saved) ? parsed.saved : []) {
        if (placeMap.has(id) && !bookmarks.has(id)) { bookmarks.add(id); added++; }
      }
      for (const id of Array.isArray(parsed.tried) ? parsed.tried : []) {
        if (placeMap.has(id) && !tried.has(id)) { tried.add(id); added++; }
      }
      for (const id of Array.isArray(parsed.familiar) ? parsed.familiar : []) {
        if (typeof id === 'string') familiar.add(id);
      }
      if (parsed.notes && typeof parsed.notes === 'object' && !Array.isArray(parsed.notes)) {
        for (const [id, text] of Object.entries(parsed.notes)) {
          if (placeMap.has(id) && typeof text === 'string' && text.trim()) notes.set(id, text.slice(0, 280));
        }
      }
      persist();
      render();
      toast(added ? `已合并导入 ${added} 条记录` : '备份已读取并同步');
    } catch {
      toast('导入失败，请确认是深大出走的 JSON 备份文件');
    }
  }

  async function share(id) {
    const p = placeMap.get(id);
    if (!p) return;
    const url = `${baseUrl()}#place=${encodeURIComponent(id)}`;
    const title = `深大出走 · ${nameOf(p)}`;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); toast('路线链接已复制'); }
    } catch (error) {
      if (error.name !== 'AbortError') toast('可复制浏览器地址栏中的链接');
    }
  }

  async function copyInvite(id) {
    const p = placeMap.get(id);
    if (!p) return;
    const url = `${baseUrl()}#place=${encodeURIComponent(id)}`;
    const text = `【深大出走】${nameOf(p)}${p.playTitle ? `（${p.playTitle}）` : ''}\n往返含游玩建议预留 ${tripLabel(p)}\n单程约 ${duration(p.travel)} · 建议停留 ${duration(p.stay)} · 人均 ${p.costPending ? '待核' : fare(p.cost)}\n入口：${p.entrance}\n路线详情：${url}`;
    await copyText(text, '行程摘要已复制，可直接粘贴给朋友');
  }

  async function copyText(text, successMsg) {
    try { await navigator.clipboard.writeText(text); toast(successMsg); }
    catch { toast('未能自动复制，可长按文字选取'); }
  }

  function scrollToSky() {
    const sky = $('#sky-card');
    if (!sky) return;
    $('#sky-title').focus({ preventScroll: true });
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const headerH = $('.app-header')?.getBoundingClientRect().height || 68;
    const top = Math.max(0, sky.getBoundingClientRect().top + window.scrollY - headerH - 12);
    window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' });
  }

  function initEvents() {
    if (eventsReady) return;
    eventsReady = true;
    document.addEventListener('error', e => {
      if (!(e.target instanceof HTMLImageElement)) return;
      const cover = e.target.closest('.card-cover-link');
      const place = cover && placeMap.get(cover.dataset.guide);
      if (place) cover.innerHTML = media(place, false, false, true);
    }, true);
    $('#home-search').addEventListener('submit', e => {
      e.preventDefault();
      const query = $('#home-query').value.trim();
      if (query) pushRecentQuery(query);
      navigate('explore', { reset: true, initial: { query }, focusSearch: !query });
    });
    $$('[data-hours]').forEach(button => button.addEventListener('click', () => {
      navigate('explore', { reset: true, initial: { total: button.dataset.hours, sort: 'total' } });
    }));
    applyTheme(themePref);
    $('#glass-effect').checked = glassEnabled;
    $('#glass-effect').addEventListener('change', e => {
      glassEnabled = e.target.checked;
      document.body.setAttribute('data-glass', glassEnabled ? 'on' : 'off');
      try { localStorage.setItem('szu-glass:v1', glassEnabled ? 'on' : 'off'); } catch {}
    });
    $('#theme-toggle').addEventListener('click', () => {
      const next = effectiveDark() ? 'light' : 'dark';
      applyTheme(next);
      toast(next === 'dark' ? '已切换至夜纸深色' : '已切换至日间浅色');
    });
    $('#search-form').addEventListener('submit', e => {
      e.preventDefault();
      pushRecentQuery($('#search').value);
      $('#search').blur();
    });
    $('#search').addEventListener('compositionstart', () => { isComposing = true; });
    $('#search').addEventListener('compositionend', e => { isComposing = false; editExplore({ query: e.target.value, collection: '' }); });
    $('#search').addEventListener('input', e => { if (!isComposing) editExplore({ query: e.target.value, collection: '' }); });
    $('#search').addEventListener('blur', e => pushRecentQuery(e.target.value));
    $('#clear-search').addEventListener('click', () => { editExplore({ query: '' }); $('#search').focus({ preventScroll: true }); });
    $('#sort').addEventListener('change', e => editExplore({ sort: e.target.value }));
    $('#quick-ready').addEventListener('click', () => editExplore({ readyOnly: !state.explore.readyOnly }));
    $('#open-filters').addEventListener('click', () => prepareFilters());
    $('#filter-form').addEventListener('change', e => {
      const el = e.target;
      if (!draft || !el.dataset.draft) return;
      if (el.type === 'date' && (!el.value || !el.validity.valid)) return;
      draft[el.dataset.draft] = el.type === 'checkbox' ? el.checked : el.value;
      if (el.dataset.draft === 'lowCommerce') updateDistrictLabels();
      updateDraftCount();
    });
    $('#filter-form').addEventListener('submit', e => { e.preventDefault(); closeOverlay(true); });
    $('#reset-filter-draft').addEventListener('click', () => {
      if (!draft) return;
      const { category, query, sort } = draft;
      draft = { ...defaults, category, query, sort };
      syncDraftInputs();
      updateDistrictLabels();
      updateDraftCount();
    });
    $('#reset-explore').addEventListener('click', resetExplore);
    $('#load-more').addEventListener('click', () => {
      const y = window.scrollY;
      state.limit += 12;
      renderExplore();
      replaceRoute();
      window.scrollTo({ top: y, behavior: 'instant' });
    });
    $('#shuffle').addEventListener('click', () => { recommendations(true); renderDiscover(); toast('换了一组，慢慢挑'); });
    $('#decide-reroll').addEventListener('click', () => rollDecide(true));
    $('#decide-go').addEventListener('click', () => { if (decideState.currentId) openGuide(decideState.currentId); });
    $('#undo-save').addEventListener('click', () => { const undo = undoAction; undoAction = null; if (undo) undo(); });
    $('#export-data').addEventListener('click', exportBackup);
    $('#import-data-input').addEventListener('change', e => { importBackup(e.target.files?.[0]); e.target.value = ''; });
    $('#lightbox-close').addEventListener('click', () => $('#lightbox-dialog').close());
    $('#lightbox-dialog').addEventListener('click', e => { if (e.target === $('#lightbox-dialog')) $('#lightbox-dialog').close(); });
    $('#back-to-top').addEventListener('click', () => {
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    });

    // Guide scroll listener for frosted sticky header transition
    $('#guide-dialog').addEventListener('scroll', () => {
      const bar = $('#guide-sticky-bar');
      if (bar) bar.classList.toggle('is-scrolled', $('#guide-dialog').scrollTop > 165);
    }, { passive: true });

    // Back-to-top button visibility
    window.addEventListener('scroll', () => {
      $('#back-to-top').hidden = (window.scrollY || 0) < 560;
    }, { passive: true });

    document.addEventListener('click', e => {
      const heroImg = e.target.closest('#guide-hero-img');
      if (heroImg && heroImg.dataset.lightboxSrc) { openLightbox(heroImg.dataset.lightboxSrc, heroImg.dataset.lightboxCaption); return; }
      const el = e.target.closest('a,button');
      if (!el) return;
      const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      if (el.classList.contains('skip-link')) { e.preventDefault(); $('#main').focus(); return; }
      if (el.id === 'clear-recent') { recentQueries = []; try { localStorage.removeItem(recentKey); } catch {} renderSearchHints(); return; }
      if (el.dataset.themeSet) { applyTheme(el.dataset.themeSet); return; }
      if (el.dataset.layout) {
        layoutMode = el.dataset.layout === 'compact' ? 'compact' : 'cards';
        try { localStorage.setItem('szu-layout:v1', layoutMode); } catch {}
        renderExplore();
        return;
      }
      if (el.dataset.save) { save(el.dataset.save); return; }
      if (el.dataset.triedToggle) { toggleTried(el.dataset.triedToggle); return; }
      if (el.dataset.guide) { if (modified) return; e.preventDefault(); openGuide(el.dataset.guide); return; }
      if (el.dataset.switchGuide) { switchGuide(el.dataset.switchGuide); return; }
      if (el.dataset.copyEntrance) { copyText(el.dataset.copyEntrance, '入口名称已复制'); return; }
      if (el.dataset.copyInvite) { copyInvite(el.dataset.copyInvite); return; }
      if (el.hasAttribute('data-refresh-spotlight')) { renderSpotlight(true); return; }
      if (el.hasAttribute('data-open-decide')) { openDecide(); return; }
      if (el.dataset.decideTime) { decideState.time = el.dataset.decideTime; rollDecide(false); return; }
      if (el.dataset.decideVibe) { decideState.vibe = el.dataset.decideVibe; rollDecide(false); return; }
      if (el.dataset.collection) { navigate('explore', { collection: el.dataset.collection }); return; }
      if (el.hasAttribute('data-exit-collection')) { editExplore({ ...defaults, lowCommerce: state.explore.lowCommerce }); return; }
      if (el.dataset.gallerySrc) {
        const img = $('#guide-hero-img'), cap = $('#guide-hero-caption');
        if (img) {
          img.src = el.dataset.gallerySrc;
          img.dataset.lightboxSrc = el.dataset.gallerySrc;
          img.dataset.lightboxCaption = el.dataset.galleryCaption || '';
          img.alt = el.dataset.galleryCaption || '';
        }
        if (cap) cap.textContent = el.dataset.galleryCaption || '';
        $$('.guide-thumb-btn', $('#guide-dialog')).forEach(b => b.setAttribute('aria-pressed', String(b === el)));
        return;
      }
      if (el.hasAttribute('data-close-overlay')) { closeOverlay(); return; }
      if (el.hasAttribute('data-start-search')) { navigate('explore', { reset: true, focusSearch: true }); return; }
      if (el.hasAttribute('data-retry-data')) { init(); return; }
      if (el.hasAttribute('data-home-top')) {
        const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (state.view !== 'discover') navigate('discover');
        else window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
        return;
      }
      if (el.hasAttribute('data-sky-open')) { e.preventDefault(); navigate('discover'); scrollToSky(); return; }
      if (el.dataset.preset) { navigate('explore', { preset: el.dataset.preset }); return; }
      if (el.dataset.commuteRing) { navigate('explore', { commute: el.dataset.commuteRing }); return; }
      if (el.dataset.moment) { state.moment = el.dataset.moment; recommendations(true); renderDiscover(); return; }
      if (el.dataset.savedTab) { state.savedTab = el.dataset.savedTab; renderSaved(); return; }
      if (el.dataset.quickQuery) { pushRecentQuery(el.dataset.quickQuery); editExplore({ ...defaults, query: el.dataset.quickQuery }); return; }
      if (el.dataset.category) { editExplore({ category: el.dataset.category }); return; }
      if (el.dataset.removeFilter) {
        const key = el.dataset.removeFilter;
        editExplore({ [key]: key === 'lowCommerce' ? false : defaults[key], collection: '' });
        return;
      }
      if (el.hasAttribute('data-about')) { showAbout(); return; }
      if (el.dataset.share) { share(el.dataset.share); return; }
      if (el.dataset.nav) {
        if (modified) return;
        e.preventDefault();
        navigate(el.dataset.nav, { reset: el.hasAttribute('data-browse-all') });
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === '/' && !overlay && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        if (state.view !== 'explore') navigate('explore', { focusSearch: true });
        else $('#search').focus();
      }
    });

    $('#guide-dialog').addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.familiar) { el.checked ? familiar.add(el.dataset.familiar) : familiar.delete(el.dataset.familiar); persist(); }
      if (el.dataset.tried) { toggleTried(el.dataset.tried, el.checked); }
    });
    let noteSaveTimer;
    $('#guide-dialog').addEventListener('input', e => {
      const el = e.target;
      if (!el.dataset.note) return;
      const id = el.dataset.note, val = el.value.slice(0, 280);
      if (val.trim()) notes.set(id, val);
      else notes.delete(id);
      clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(() => { persist(); if (state.view === 'saved') renderSaved(); }, 300);
    });

    for (const id of ['guide-dialog', 'filter-dialog', 'decide-dialog', 'about-dialog']) {
      const dialog = $(`#${id}`);
      dialog.addEventListener('cancel', e => { e.preventDefault(); closeOverlay(); });
      dialog.addEventListener('click', e => {
        if (e.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeOverlay();
      });
    }

    window.addEventListener('popstate', e => restoreRoute(e.state));
    window.addEventListener('pagehide', recordCurrent);

    const refreshDay = () => {
      if (document.visibilityState === 'hidden' || !places.length) return;
      const next = localDate();
      if (next === today) { updateGreeting(); return; }
      const previous = today;
      today = next;
      defaults.date = next;
      if (state.explore.date === previous || state.explore.date < next) state.explore.date = next;
      recommendationIds = [];
      render();
      replaceRoute();
      persist();
    };
    document.addEventListener('visibilitychange', refreshDay);
    window.addEventListener('pageshow', refreshDay);

    document.addEventListener('szu:sky-routes', e => {
      const category = e.detail?.category === 'sea' ? 'sea' : 'sunset';
      const date = cleanFilters({ date: e.detail?.date }).date;
      navigate('explore', { preset: category });
      editExplore({
        date,
        skyRegion: category === 'sunset' && Object.hasOwn(skyRegions, e.detail?.locationId) ? e.detail.locationId : 'all',
        forecastMode: e.detail?.mode || ''
      });
    });


  }

  async function init() {
    if (initializing) return;
    initializing = true;
    initEvents();
    let loadTimer;
    $('#data-status').hidden = true;
    try {
      const fetchJson = async path => {
        const r = await fetch(path, { cache: 'no-cache' });
        if (!r.ok) throw new Error(`HTTP ${r.status}: ${path}`);
        return r.json();
      };
      const [areas, experiences, images] = await Promise.race([
        Promise.all([fetchJson('data/areas.json'), fetchJson('data/experiences.json'), fetchJson('data/photos.json')]),
        new Promise((_, reject) => { loadTimer = setTimeout(() => reject(new Error('路线资料加载超时')), 12000); })
      ]);
      const areaMap = new Map(areas.map(a => [a.id, a]));
      photos = images;
      photoMap = new Map(photos.map(p => [p.id, p]));
      places = experiences.map(e => ({ ...areaMap.get(e.areaId), activity: 'walk', ...e, ...(e.placeOverrides || {}) }));
      placeMap = new Map(places.map(p => [p.id, p]));
      areaSiblings = new Map();
      for (const p of places) {
        const list = areaSiblings.get(p.areaId) || [];
        list.push(p);
        areaSiblings.set(p.areaId, list);
      }

      try { history.scrollRestoration = 'manual'; } catch {}
      if (history.state?.marker === historyKey) {
        restoreRoute(history.state);
      } else {
        const hash = location.hash;
        let directId = null, goSky = false;
        if (hash.startsWith('#place=')) { try { directId = decodeURIComponent(hash.slice(7)); } catch {} }
        else if (hash.startsWith('#collection=')) {
          const cid = decodeURIComponent(hash.slice(12));
          const col = COLLECTIONS.find(c => c.id === cid);
          if (col) { state.view = 'explore'; state.explore = cleanFilters({ ...defaults, ...col.patch, collection: col.id }); }
        }
        else if (hash === '#sky') { state.view = 'discover'; goSky = true; }
        else if (hash === '#saved') state.view = 'saved';
        else if (['#running', '#explore'].includes(hash)) {
          state.view = 'explore';
          if (hash === '#running') state.explore = { ...defaults, category: 'run' };
        }
        history.replaceState(snapshot({ scrollY: 0 }), '', viewUrl(state.view));
        render();
        if (directId && placeMap.has(directId)) openGuide(directId);
        else if (directId) toast('这条分享路线已找不到，先看看其他去处');
        else if (goSky) requestAnimationFrame(scrollToSky);
      }
      persist();
      window.SZU = {
        get places() { return places; },
        get state() { return { view: state.view, explore: { ...state.explore }, limit: state.limit, savedTab: state.savedTab, moment: state.moment, layoutMode }; },
        dayStatus, match, photoInfo, isIndoor, COLLECTIONS
      };
    } catch (error) {
      console.error(error);
      $('#data-status').hidden = false;
      $('#data-status').innerHTML = '<span>路线资料暂时没加载好，已存的想去清单仍在本机。</span><button type="button" data-retry-data>重新加载</button>';
      $('#recommend-grid').innerHTML = '';
    } finally {
      clearTimeout(loadTimer);
      initializing = false;
    }
  }

  init();
})();
