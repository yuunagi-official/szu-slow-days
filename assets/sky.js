(function(){
  'use strict';
  const C = window.SZUSkyCore, host = document.getElementById('sky-card');
  if (!C || !host) return;
  const $ = id => document.getElementById(id);
  const key = 'szu-sky:v1', cache = new Map(), pending = new Set();
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch {}
  const state = {
    location: C.LOCATIONS.find(p => p.id === stored.location) || C.LOCATIONS[0],
    day: 0,
    mode: 'sunset',
    data: null,
    loading: false,
    error: '',
    stale: false,
    compareOpen: false,
    comparing: false
  };
  let request = 0, detailsOpen = false;

  const time = n => C.numeric(n) ? C.clock(n * 1000) : '—';
  const range = a => Array.isArray(a) && a.length === 2 && a.every(C.numeric) ? `${time(a[0])}–${time(a[1])}` : '—';
  const number = (n, suffix = '', digits = 0) => C.numeric(n) ? `${n.toFixed(digits)}${suffix}` : '—';
  const asRange = (n, a, b) => C.numeric(n) && n >= a && n <= b ? n : null;
  const clampPct = n => C.numeric(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;

  function save() {
    try { localStorage.setItem(key, JSON.stringify({ location: state.location.id, cache: Object.fromEntries(cache) })); } catch {}
  }

  function cached(location) {
    const data = cache.get(location.id) || stored.cache?.[location.id];
    if (['fresh', 'stale'].includes(C.cacheStatus(data, location))) {
      cache.set(location.id, data);
      return data;
    }
    return null;
  }

  function countdownLabel(targetSec, nowMs = Date.now()) {
    const diffMin = Math.round((targetSec * 1000 - nowMs) / 60000);
    if (diffMin <= 0) return null;
    if (diffMin < 60) return `${diffMin}分钟后`;
    const h = Math.floor(diffMin / 60), m = diffMin % 60;
    return m ? `${h}小时${m}分后` : `${h}小时后`;
  }

  function takeawaySummary(scoreObj, isEvening, ended) {
    if (ended) return { text: '今天这一场已过，可以切到明天看看', cls: 'is-calm' };
    if (scoreObj.risk) return { text: '有降雨或雷雨信号，更适合选室内去处', cls: 'is-risk' };
    if (!C.numeric(scoreObj.value)) return { text: '云层资料不足，建议临近再看一次', cls: 'is-calm' };
    if (scoreObj.value >= 65) return { text: isEvening ? '天色条件不错，值得提前去海边或湖岸等一场晚霞' : '清晨天色条件不错，早起看海值得考虑', cls: '' };
    if (scoreObj.value >= 40) return { text: isEvening ? '顺路散步时可以抬头留意天色变化' : '顺路晨跑可留意天空，不必专程远行', cls: '' };
    return { text: '霞色条件偏淡，把今天留给树荫散步或室内书房更舒服', cls: 'is-calm' };
  }

  function renderRegions() {
    const bar = $('sky-regions');
    if (!bar) return;
    const date = C.dateList()[state.day];
    bar.innerHTML = C.LOCATIONS.map(loc => {
      const data = cached(loc);
      const val = data?.days.find(d => d.date === date)?.[state.mode]?.score?.value;
      const active = loc.id === state.location.id;
      return `<button type="button" class="sky-region-pill" data-sky-region="${esc(loc.id)}" aria-pressed="${active}"><span>${esc(loc.name)}</span>${C.numeric(val) ? `<span class="sky-region-score">${val}分</span>` : ''}</button>`;
    }).join('');
  }

  function renderCompare() {
    const panel = $('sky-compare-panel'), btn = $('sky-compare-btn');
    if (!panel || !btn) return;
    panel.hidden = !state.compareOpen;
    btn.textContent = state.comparing ? '读取中…' : state.compareOpen ? '收起对比' : '对比5片区';
    if (!state.compareOpen) return;
    const date = C.dateList()[state.day];
    const dayLabel = ['今天', '明天', '后天'][state.day];
    const modeLabel = state.mode === 'sunset' ? '晚霞' : '朝霞';
    const rows = C.LOCATIONS.map(loc => {
      const data = cached(loc);
      const ev = data?.days.find(d => d.date === date)?.[state.mode];
      const val = C.numeric(ev?.score?.value) ? ev.score.value : null;
      return { loc, val };
    }).sort((a, b) => (b.val ?? -1) - (a.val ?? -1));
    const maxVal = rows.find(r => r.val !== null)?.val ?? null;

    const listHtml = rows.map(({ loc, val }) => {
      const isBest = maxVal !== null && maxVal >= 40 && val === maxVal;
      const shortName = loc.name.replace('公园', '').replace('湿地', '');
      return `<button type="button" class="sky-compare-row ${loc.id === state.location.id ? 'is-active' : ''}" data-sky-region="${esc(loc.id)}">
        <span class="sky-compare-name"><span>${esc(shortName)}</span>${isBest ? '<em class="sky-best-tag">较佳</em>' : ''}</span>
        <span class="sky-compare-track"><span class="sky-compare-bar" style="width:${clampPct(val ?? 0)}%"></span></span>
        <strong class="sky-compare-val">${val !== null ? val : '—'}</strong>
      </button>`;
    }).join('');
    panel.innerHTML = `<div class="sky-compare-head"><span>${dayLabel}（${date.slice(5).replace('-', '/')}）${modeLabel} · 5 片区参考排行</span><span>点击切换</span></div><div class="sky-compare-rows">${listHtml}</div>`;
  }

  function tabs() {
    $('sky-days').innerHTML = C.dateList().map((date, i) => {
      const day = state.data?.days.find(d => d.date === date), s = day?.[state.mode]?.score;
      return `<button type="button" role="tab" id="sky-day-${i}" data-sky-day="${i}" aria-controls="sky-content" aria-selected="${i === state.day}" tabindex="${i === state.day ? '0' : '-1'}"><strong>${['今天', '明天', '后天'][i]}</strong><span>${date.slice(5).replace('-', '/')}</span><small>${C.numeric(s?.value) ? s.value + '分' : '待更新'}</small></button>`;
    }).join('');
    for (const button of host.querySelectorAll('[data-sky-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.skyMode === state.mode));
    }
    $('sky-content').setAttribute('aria-labelledby', 'sky-day-' + state.day);
  }

  function buildTimeline(event, isEvening, nowMs) {
    const start = isEvening ? event.golden[0] : event.blue[0];
    const end = isEvening ? event.blue[1] : event.golden[1];
    const span = Math.max(60, end - start);
    const sunPct = clampPct(((event.time - start) / span) * 100);
    const nowSec = nowMs / 1000;
    const nowMarker = state.day === 0 && nowSec >= start && nowSec <= end
      ? `<span class="sky-timeline-now" style="left:${clampPct(((nowSec - start) / span) * 100)}%" title="当前时刻"></span>`
      : '';
    return `<div class="sky-timeline">
      <div class="sky-timeline-bar" data-mode="${isEvening ? 'sunset' : 'sunrise'}" aria-hidden="true">
        <span class="sky-timeline-pin" style="left:${sunPct}%"></span>
        ${nowMarker}
      </div>
      <div class="sky-time-grid">
        <div><span>金色时段 · 约</span><strong>${range(event.golden)}</strong></div>
        <div class="sky-sun-time"><span>${isEvening ? '日落' : '日出'} · 约</span><strong>${time(event.time)}</strong></div>
        <div><span>蓝调时段 · 约</span><strong>${range(event.blue)}</strong></div>
      </div>
    </div>`;
  }

  function render() {
    if (state.data && !['fresh', 'stale'].includes(C.cacheStatus(state.data, state.location))) {
      state.data = null;
      state.error = '预报已过期，刷新后再看。';
    }
    $('sky-place').value = state.location.id;
    renderRegions();
    renderCompare();
    tabs();
    $('sky-refresh').disabled = state.loading;
    $('sky-refresh').setAttribute('aria-label', state.loading ? '正在获取天气' : '刷新天气数据');
    $('sky-refresh').classList.toggle('is-loading', state.loading);
    $('sky-content').setAttribute('aria-busy', String(state.loading));
    $('sky-kind').textContent = state.mode === 'sunset' ? '晚霞参考' : '朝霞参考';

    const date = C.dateList()[state.day];
    const day = state.data?.days.find(d => d.date === date);
    const event = day?.[state.mode];
    const peek = $('sky-peek-text'), peekTitle = $('sky-peek-title'), peekBtn = $('sky-peek'), atmo = $('sky-atmosphere');
    if (peekTitle) peekTitle.textContent = state.location.name + '的天空';

    if (!event) {
      if (peekBtn) peekBtn.removeAttribute('data-grade');
      if (atmo) { atmo.dataset.grade = 'soft'; atmo.dataset.mode = state.mode; }
      if (peek) peek.textContent = state.loading ? '三天朝晚霞 · 正在更新' : '天气暂未更新 · 点击重试';
      $('sky-content').innerHTML = state.loading
        ? '<div class="sky-empty" role="status"><span class="sky-loading-line"></span><p>正在看看这三天的云…</p></div>'
        : `<div class="sky-empty" role="status"><strong>暂时没取到天气</strong><p>${esc(state.error || '稍后再试，散步路线照常可用。')}</p><button type="button" class="sky-retry" data-sky-retry>重新获取</button></div>`;
      $('sky-update').textContent = state.loading ? '连接免费天气数据…' : '天气未更新';
      $('sky-routes').hidden = true;
      return;
    }

    const nowMs = Date.now();
    const s = event.score, input = event.input, isEvening = state.mode === 'sunset';
    const ended = event.glow[1] * 1000 < nowMs;
    const updateTime = C.clock(state.data.fetchedAt);
    const isStale = state.stale || C.cacheStatus(state.data, state.location) === 'stale';
    const grade = s.risk ? 'risk' : s.value === null ? 'muted' : s.value >= 65 ? 'promising' : s.value >= 40 ? 'hopeful' : 'soft';

    if (peekBtn) peekBtn.dataset.grade = grade;
    if (atmo) { atmo.dataset.grade = grade; atmo.dataset.mode = state.mode; }

    const arriveCountdown = state.day === 0 && !ended ? countdownLabel(event.arrive, nowMs) : null;
    const sunCountdown = state.day === 0 && !ended ? countdownLabel(event.time, nowMs) : null;
    const cdText = arriveCountdown ? ` · 建议出发在 ${arriveCountdown}` : sunCountdown ? ` · 距${isEvening ? '日落' : '日出'} ${sunCountdown}` : '';

    if (peek) {
      peek.textContent = `${['今天', '明天', '后天'][state.day]}${isEvening ? '晚霞' : '朝霞'} ${C.numeric(s.value) ? s.value + '分' : '资料不足'} · ${ended ? '时段已过' : (isEvening ? '日落 ' : '日出 ') + time(event.time)}${cdText}${state.loading ? ' · 更新中' : isStale ? ' · 较早数据' : ''}${s.missing.length ? ' · 资料不全' : ''}`;
    }
    $('sky-update').textContent = `获取于 ${updateTime}${state.loading ? ' · 正在刷新' : isStale ? ' · 较早数据' : ''}${state.error ? ' · 刷新未成功' : ''}`;

    const status = ended
      ? '<span class="sky-status">本次时段已过</span>'
      : state.day === 2
        ? '<span class="sky-status">提前两天，变数较大</span>'
        : isStale
          ? '<span class="sky-status">旧预报参考</span>'
          : '';
    const hint = ended
      ? '看看明天，或把今天留给普通散步。'
      : s.risk
        ? '先确认预警和降雨变化，再决定是否出发。'
        : `${isEvening ? '建议' : '参考到达'} ${time(event.arrive)} 前到附近${arriveCountdown ? `（${arriveCountdown}）` : ''}${isEvening ? '，慢慢等天色。' : '，先确认开园与首班车。'}`;
    const val = C.numeric(s.value) ? s.value : '—';
    const takeaway = takeawaySummary(s, isEvening, ended);

    const hi = asRange(input.high, 0, 100), mi = asRange(input.mid, 0, 100), lo = asRange(input.low, 0, 100);
    const pLo = asRange(input.pathLow, 0, 100), pMi = asRange(input.pathMid, 0, 100);

    const cloudRow = (label, note, v, cls) => `<div class="cloud-row"><span>${label}<small>${note}</small></span><div class="cloud-track"><span class="cloud-fill ${cls}" style="width:${clampPct(v)}%"></span></div><strong>${number(v, '%')}</strong></div>`;
    const detailData = `
      <div class="sky-cloud-bars">
        ${cloudRow('高云', '映霞载体', hi, 'is-high')}
        ${cloudRow('中云', '层次过渡', mi, 'is-mid')}
        ${cloudRow('低云', '可能遮挡', lo, 'is-low')}
      </div>
      <div class="sky-path-box">
        <div class="sky-path-item"><span>太阳方向 60km 低云</span><strong>${number(pLo, '%')}</strong></div>
        <div class="sky-path-item"><span>太阳方向 60km 中云</span><strong>${number(pMi, '%')}</strong></div>
      </div>
      <div class="sky-data-row">
        <div><span>气溶胶 AOD</span><strong>${number(asRange(input.aod, 0, 10), '', 2)}</strong></div>
        <div><span>能见度</span><strong>${number(asRange(input.visibility, 0, 200000) === null ? null : input.visibility / 1000, ' km', 1)}</strong></div>
        <div><span>降雨概率</span><strong>${number(asRange(input.rainProbability, 0, 100), '%')}</strong></div>
      </div>
      <p class="sky-data-caption">取${isEvening ? '日落' : '日出'}附近预报；AOD 为 550 nm 整层气溶胶光学厚度，不是空气质量指数。</p>
      <div class="sky-window"><span>霞光参考时段</span><strong>${range(event.glow)}</strong></div>
      <p class="sky-limits">${esc(s.missing.length ? '缺少 ' + s.missing.join('、') + '，评分参考受限。' : '云量与能见度来自 GFS 网格，AOD 来自约 45 km 的 CAMS 全球网格。')} 无法分辨每一片云、楼宇或山体遮挡。</p>`;

    $('sky-content').innerHTML = `
      <div class="sky-takeaway ${takeaway.cls}">${esc(takeaway.text)}</div>
      <div class="sky-result grade-${grade}">
        <div class="sky-score"><div><strong>${val}</strong><span>/ 100</span></div><p>${esc(s.label)}</p></div>
        <div class="sky-readout">${status}<p>${esc(s.reason)}</p><small>${esc(hint)}</small></div>
      </div>
      <div class="sky-meter" role="meter" aria-label="${isEvening ? '晚霞' : '朝霞'}观赏参考指数" aria-valuemin="0" aria-valuemax="100" ${C.numeric(s.value) ? `aria-valuenow="${s.value}"` : 'aria-valuetext="数据不足"'}><span style="width:${C.numeric(s.value) ? s.value : 0}%"></span></div>
      ${buildTimeline(event, isEvening, nowMs)}
      ${s.risk ? '<a class="sky-weather-warning" href="https://weather.sz.gov.cn/" target="_blank" rel="noopener noreferrer">有降雨或雷雨信号，先看深圳气象预警 ↗</a>' : ''}
      <details class="sky-details" id="sky-details" ${detailsOpen ? 'open' : ''}><summary>云层、光路与空气${s.missing.length ? ' · 资料不全' : ''}<svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg></summary>${detailData}</details>
      <p class="sky-index-note">经验指数，非火烧云概率；临近${isEvening ? '日落' : '日出'}再看一次更有用。</p>`;

    const details = $('sky-details');
    details.addEventListener('toggle', () => { detailsOpen = details.open; });

    $('sky-routes').hidden = false;
    $('sky-routes').textContent = isEvening ? `挑一个 ${state.location.name.replace(' · ', ' / ')} 晚霞去处` : '看看海边去处';
    $('sky-routes').setAttribute('aria-label', `${state.location.name}，${date}，${isEvening ? '查看晚霞去处' : '查看海边去处，朝霞出行需确认朝向、开园与首班车'}`);
    $('sky-routes').dataset.skyRouteDate = date;
    $('sky-routes').dataset.skyRouteCategory = isEvening ? 'sunset' : 'sea';
    $('sky-routes').dataset.skyRouteEnded = String(ended);

    const todaySunset = state.data?.days.find(d => d.date === C.dateList()[0])?.sunset;
    if (todaySunset) {
      document.dispatchEvent(new CustomEvent('szu:sky-update', {
        detail: {
          mode: 'sunset',
          locationName: state.location.name,
          value: todaySunset.score.value,
          sunsetClock: time(todaySunset.time),
          ended: todaySunset.glow[1] * 1000 < nowMs
        }
      }));
    }
  }

  async function fetchJson(url, timeout, track = true) {
    const abort = new AbortController(), timer = setTimeout(() => abort.abort(), timeout);
    if (track) pending.add(abort);
    try {
      const r = await fetch(url, { signal: abort.signal, credentials: 'omit', cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
      if (track) pending.delete(abort);
    }
  }

  async function fetchRegionSilent(location) {
    if (C.cacheStatus(cached(location), location) === 'fresh') return;
    const links = C.urls(location, Date.now());
    const [weather, air] = await Promise.allSettled([fetchJson(links.weather, 9000, false), fetchJson(links.air, 6000, false)]);
    if (weather.status === 'fulfilled') {
      try {
        const data = C.build(weather.value, air.status === 'fulfilled' ? air.value : null, location);
        cache.set(location.id, data);
        save();
      } catch {}
    }
  }

  async function compareAllRegions() {
    state.compareOpen = !state.compareOpen;
    renderCompare();
    if (!state.compareOpen || state.comparing) return;
    const missing = C.LOCATIONS.filter(loc => C.cacheStatus(cached(loc), loc) !== 'fresh');
    if (!missing.length) return;
    state.comparing = true;
    renderCompare();
    await Promise.allSettled(missing.map(loc => fetchRegionSilent(loc)));
    state.comparing = false;
    renderRegions();
    renderCompare();
  }

  async function load(force = false, rollover = 0) {
    const location = state.location, ticket = ++request, startedAt = Date.now(), old = cached(location);
    for (const controller of pending) controller.abort();
    pending.clear();
    state.data = old;
    state.stale = !!old && C.cacheStatus(old, location) === 'stale';
    state.error = '';
    if (old && !force && !state.stale) { state.loading = false; render(); return; }
    state.loading = true;
    render();
    const links = C.urls(location, startedAt);
    const [weather, air] = await Promise.allSettled([fetchJson(links.weather, 10000), fetchJson(links.air, 7000)]);
    if (ticket !== request) return;
    if (C.dateKey(startedAt) !== C.dateKey() && rollover < 1) return load(true, rollover + 1);
    state.loading = false;
    if (weather.status === 'fulfilled') {
      try {
        const data = C.build(weather.value, air.status === 'fulfilled' ? air.value : null, location);
        cache.set(location.id, data);
        state.data = data;
        state.stale = false;
        state.error = '';
        save();
      } catch {
        state.error = '天气数据不完整，稍后再试。';
      }
    } else {
      state.error = '天气服务暂时连不上，稍后再试。';
    }
    if (state.data && !['fresh', 'stale'].includes(C.cacheStatus(state.data, location))) state.data = null;
    render();
  }

  function refresh() {
    if (state.loading) return;
    if (state.data && Date.now() - state.data.fetchedAt < 60000) {
      $('sky-update').textContent = '刚刚获取过，稍后再刷新即可';
      return;
    }
    return load(true);
  }

  function selectLocation(id) {
    const p = C.LOCATIONS.find(loc => loc.id === id);
    if (!p || p.id === state.location.id) return;
    state.location = p;
    state.day = 0;
    save();
    load();
  }

  $('sky-place').innerHTML = C.LOCATIONS.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  $('sky-place').addEventListener('change', e => selectLocation(e.target.value));
  $('sky-refresh').addEventListener('click', refresh);
  $('sky-compare-btn')?.addEventListener('click', compareAllRegions);

  host.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-sky-day')) {
      state.day = Number(button.dataset.skyDay);
      render();
      $('sky-day-' + state.day).focus({ preventScroll: true });
    } else if (button.dataset.skyMode) {
      state.mode = button.dataset.skyMode;
      render();
    } else if (button.dataset.skyRegion) {
      selectLocation(button.dataset.skyRegion);
    } else if (button.hasAttribute('data-sky-retry')) {
      refresh();
    }
  });

  $('sky-days').addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    state.day = e.key === 'Home' ? 0 : e.key === 'End' ? 2 : (state.day + (e.key === 'ArrowRight' ? 1 : 2)) % 3;
    render();
    $('sky-day-' + state.day).focus();
  });

  $('sky-routes').addEventListener('click', e => {
    render();
    if (e.currentTarget.hidden) return;
    document.dispatchEvent(new CustomEvent('szu:sky-routes', {
      detail: {
        date: e.currentTarget.dataset.skyRouteDate,
        category: e.currentTarget.dataset.skyRouteCategory,
        locationId: state.location.id,
        locationName: state.location.name,
        mode: state.mode,
        ended: e.currentTarget.dataset.skyRouteEnded === 'true'
      }
    }));
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const status = C.cacheStatus(state.data, state.location);
      if (status !== 'fresh' && !state.loading) load();
      else render();
    }
  });

  setInterval(() => {
    if (document.visibilityState === 'visible' && !state.loading) {
      if (C.cacheStatus(state.data, state.location) !== 'fresh') load();
      else render();
    }
  }, 10 * 60 * 1000);

  window.SZUSky = {
    get state() { return { location: state.location.id, day: state.day, mode: state.mode, loading: state.loading, date: C.dateList()[state.day] }; },
    refresh
  };
  load();
})();
