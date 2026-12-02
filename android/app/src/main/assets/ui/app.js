/* ==========================================================
   MyDash — منطق الواجهة
   - Android : الأدوات اللي يعطيها التطبيق (شوف Bridge.kt)
   - لو فتحت الملف في متصفح الكمبيوتر، يشتغل "وضع معاينة" بأدوات وهمية
   - إضافاتك الخاصة حطها في custom.js (تقدر تستخدم window.MyDash)
   ========================================================== */
(function () {
  'use strict';

  const IS_DEVICE = typeof window.Android !== 'undefined';
  const A = IS_DEVICE ? window.Android : createMock();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // ---------------- أحداث بسيطة (للإضافات) ----------------
  const listeners = {};
  const on = (ev, fn) => (listeners[ev] = listeners[ev] || []).push(fn);
  const emit = (ev, data) => (listeners[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } });

  // ---------------- الإعدادات ----------------
  const THEMES = [
    { id: 'emerald', color: '#2ee6a6', name: 'زمردي' },
    { id: 'ocean',   color: '#4cc3ff', name: 'أزرق' },
    { id: 'amber',   color: '#ffbf47', name: 'كهرماني' },
    { id: 'ruby',    color: '#ff5d73', name: 'أحمر' },
    { id: 'violet',  color: '#b28cff', name: 'بنفسجي' },
    { id: 'silver',  color: '#e6ebf0', name: 'فضي' },
  ];
  const URL_PRESETS = [
    { name: 'خرائط قوقل', url: 'https://www.google.com/maps' },
    { name: 'يوتيوب', url: 'https://m.youtube.com' },
    { name: 'Waze', url: 'https://www.waze.com/live-map/' },
    { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org' },
  ];
  const CITIES = [
    { id: 'auto', name: 'تلقائي (من GPS)' },
    { id: 'riyadh', name: 'الرياض', lat: 24.7136, lon: 46.6753 },
    { id: 'jeddah', name: 'جدة', lat: 21.4858, lon: 39.1925 },
    { id: 'makkah', name: 'مكة المكرمة', lat: 21.3891, lon: 39.8579 },
    { id: 'madinah', name: 'المدينة المنورة', lat: 24.5247, lon: 39.5692 },
    { id: 'dammam', name: 'الدمام', lat: 26.4207, lon: 50.0888 },
    { id: 'qassim', name: 'بريدة', lat: 26.3260, lon: 43.9750 },
    { id: 'abha', name: 'أبها', lat: 18.2164, lon: 42.5053 },
    { id: 'tabuk', name: 'تبوك', lat: 28.3838, lon: 36.5550 },
    { id: 'hail', name: 'حائل', lat: 27.5114, lon: 41.7208 },
    { id: 'jazan', name: 'جازان', lat: 16.8892, lon: 42.5511 },
    { id: 'taif', name: 'الطائف', lat: 21.2703, lon: 40.4158 },
  ];
  const CARDS = [
    { id: 'clock', name: 'الساعة' },
    { id: 'weather', name: 'الطقس' },
    { id: 'prayer', name: 'الصلاة' },
  ];
  const DEFAULTS = {
    theme: 'emerald',
    view: 'speed',
    panelType: 'web',
    panelUrl: URL_PRESETS[0].url,
    panelDesktop: false,
    panelApp: '',
    panelLabel: '',
    dock: [],
    cards: { clock: true, weather: true, prayer: true },
    speedMax: 200,
    clock: '12',
    immersive: true,
    city: 'auto',
    prayerMethod: 4,
  };

  function loadSettings() {
    let raw = '';
    try { raw = A.storeGet('settings') || localStorage.getItem('mydash.settings') || ''; } catch (e) {}
    let s = {};
    try { s = raw ? JSON.parse(raw) : {}; } catch (e) {}
    const out = Object.assign({}, DEFAULTS, s);
    out.cards = Object.assign({}, DEFAULTS.cards, s.cards || {});
    if (!IS_DEVICE && !raw) out.dock = ['com.google.android.apps.maps', 'com.waze', 'com.google.android.youtube', 'com.spotify.music', 'com.android.dialer', 'com.whatsapp'];
    return out;
  }
  const S = loadSettings();
  function save() {
    const raw = JSON.stringify(S);
    try { A.storeSet('settings', raw); } catch (e) {}
    try { localStorage.setItem('mydash.settings', raw); } catch (e) {}
    emit('settings', S);
  }

  function info() {
    try { return JSON.parse(A.getInfo()); } catch (e) { return {}; }
  }

  // ---------------- رسالة صغيرة ----------------
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), ms);
  }

  // ==========================================================
  //  الثيم والبطاقات
  // ==========================================================
  function applyLook() {
    document.documentElement.dataset.theme = S.theme;
    $$('[data-card]').forEach(el => (el.hidden = !S.cards[el.dataset.card]));
    const anyCard = $$('#side > [data-card]').some(el => !el.hidden) || $('#side').children.length > 3;
    $('#dash').classList.toggle('no-side', !anyCard);
  }

  // ==========================================================
  //  العداد
  // ==========================================================
  const G = { cx: 150, cy: 150, r: 122, start: 135, sweep: 270 };
  const pt = (deg, r) => {
    const a = (deg * Math.PI) / 180;
    return [G.cx + r * Math.cos(a), G.cy + r * Math.sin(a)];
  };
  function arcPath(r) {
    const [x1, y1] = pt(G.start, r);
    const [x2, y2] = pt(G.start + G.sweep, r);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 1 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }
  function buildGauge() {
    const NS = 'http://www.w3.org/2000/svg';
    const d = arcPath(G.r);
    for (const id of ['arcBg', 'arcVal']) {
      const p = document.getElementById(id);
      p.setAttribute('d', d);
      p.setAttribute('pathLength', '100');
    }
    const val = $('#arcVal');
    val.style.strokeDasharray = '100 100';
    val.style.strokeDashoffset = '100';

    const ticks = $('#ticks'), labels = $('#tickLabels');
    ticks.innerHTML = ''; labels.innerHTML = '';
    const max = +S.speedMax;
    const minor = 10, major = max > 200 ? 40 : 20;
    for (let v = 0; v <= max; v += minor) {
      const deg = G.start + (v / max) * G.sweep;
      const isMajor = v % major === 0;
      const [x1, y1] = pt(deg, isMajor ? 96 : 101);
      const [x2, y2] = pt(deg, 107);
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1);
      l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      l.setAttribute('class', 'tick' + (isMajor ? ' major' : ''));
      ticks.appendChild(l);
      if (isMajor) {
        const [tx, ty] = pt(deg, 82);
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('x', tx); t.setAttribute('y', ty);
        t.setAttribute('class', 'tick-label');
        t.textContent = v;
        labels.appendChild(t);
      }
    }
    setSpeed(lastSpeed);
  }

  let lastSpeed = 0, lastFix = 0;
  function setSpeed(kmh) {
    lastSpeed = Math.max(0, kmh);
    const shown = Math.round(lastSpeed < 1.5 ? 0 : lastSpeed);
    $('#speedNum').textContent = shown;
    const frac = Math.min(1, lastSpeed / S.speedMax);
    $('#arcVal').style.strokeDashoffset = String(100 - frac * 100);
    emit('speed', shown);
  }
  setInterval(() => {
    const st = $('#gpsStatus');
    if (Date.now() - lastFix > 6000) {
      st.textContent = 'لا توجد إشارة GPS';
      st.classList.remove('ok');
      if (lastSpeed) setSpeed(0);
    }
  }, 2000);

  // ==========================================================
  //  الموقع (يجي من التطبيق)
  // ==========================================================
  let gpsLoc = null;
  try { const l = A.getLastLocation(); if (l) gpsLoc = JSON.parse(l); } catch (e) {}

  window.onLocation = function (loc) {
    if (!loc) return;
    const firstLoc = !gpsLoc;
    gpsLoc = loc;
    if (loc.provider === 'gps' && loc.speed >= 0) {
      lastFix = Date.now();
      setSpeed(loc.speed);
      const st = $('#gpsStatus');
      st.textContent = 'GPS متصل';
      st.classList.add('ok');
    }
    emit('location', loc);
    if (firstLoc && S.city === 'auto') refreshPlace();
  };

  function place() {
    if (S.city !== 'auto') {
      const c = CITIES.find(c => c.id === S.city);
      if (c) return { lat: c.lat, lon: c.lon, name: c.name };
    }
    if (gpsLoc) return { lat: gpsLoc.lat, lon: gpsLoc.lon, name: 'موقعك الحالي' };
    return { lat: CITIES[1].lat, lon: CITIES[1].lon, name: CITIES[1].name + ' (افتراضي)' };
  }

  // ==========================================================
  //  الساعة والتاريخ
  // ==========================================================
  const fmt = (opts, cal) => {
    try { return new Intl.DateTimeFormat(`ar-SA-u-ca-${cal}-nu-latn`, opts); }
    catch (e) { return new Intl.DateTimeFormat('ar', opts); }
  };
  const fG = fmt({ weekday: 'long', day: 'numeric', month: 'long' }, 'gregory');
  const fH = fmt({ day: 'numeric', month: 'long', year: 'numeric' }, 'islamic-umalqura');

  function hhmm(d, withAmPm = true) {
    let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0');
    if (S.clock === '24') return `${String(h).padStart(2, '0')}:${m}`;
    const ap = h < 12 ? 'ص' : 'م';
    h = h % 12 || 12;
    return withAmPm ? `${h}:${m} ${ap}` : `${h}:${m}`;
  }
  function tick() {
    const now = new Date();
    const ap = S.clock === '24' ? '' : `<small>${now.getHours() < 12 ? 'ص' : 'م'}</small>`;
    $('#time').innerHTML = hhmm(now, false) + ap;
    $('#dateG').textContent = fG.format(now);
    $('#dateH').textContent = fH.format(now).replace(/\s?هـ$/, '') + ' هـ';
    updatePrayerNext(now);
    emit('tick', now);
  }

  // ==========================================================
  //  الطقس (open-meteo، مجاني وبدون مفتاح)
  // ==========================================================
  const WMO = {
    0: ['☀️', 'صحو'], 1: ['🌤️', 'غائم جزئياً'], 2: ['⛅', 'غائم جزئياً'], 3: ['☁️', 'غائم'],
    45: ['🌫️', 'ضباب'], 48: ['🌫️', 'ضباب'],
    51: ['🌦️', 'رذاذ'], 53: ['🌦️', 'رذاذ'], 55: ['🌦️', 'رذاذ'],
    61: ['🌧️', 'مطر خفيف'], 63: ['🌧️', 'مطر'], 65: ['🌧️', 'مطر غزير'],
    71: ['🌨️', 'ثلج'], 73: ['🌨️', 'ثلج'], 75: ['🌨️', 'ثلج'],
    80: ['🌦️', 'زخات'], 81: ['🌧️', 'زخات'], 82: ['⛈️', 'زخات قوية'],
    95: ['⛈️', 'عواصف رعدية'], 96: ['⛈️', 'عواصف رعدية'], 99: ['⛈️', 'عواصف رعدية'],
  };
  async function loadWeather() {
    const p = place();
    $('#wCity').textContent = p.name;
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}&current=temperature_2m,weather_code,is_day&timezone=auto`;
      const j = await (await fetch(u)).json();
      const c = j.current;
      let [ico, desc] = WMO[c.weather_code] || ['🌡️', ''];
      if (!c.is_day && c.weather_code <= 1) ico = '🌙';
      $('#wIcon').textContent = ico;
      $('#wTemp').textContent = Math.round(c.temperature_2m) + '°';
      $('#wDesc').textContent = desc;
      emit('weather', c);
    } catch (e) {
      $('#wDesc').textContent = 'تعذر جلب الطقس';
    }
  }

  // ==========================================================
  //  مواقيت الصلاة (aladhan.com)
  // ==========================================================
  const PRAYERS = [
    ['Fajr', 'الفجر'], ['Sunrise', 'الشروق'], ['Dhuhr', 'الظهر'],
    ['Asr', 'العصر'], ['Maghrib', 'المغرب'], ['Isha', 'العشاء'],
  ];
  let prayerTimes = null; // {Fajr: Date, ...}

  async function loadPrayer() {
    const p = place();
    const d = new Date();
    const ds = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    const key = `mydash.prayer.${ds}.${p.lat.toFixed(2)},${p.lon.toFixed(2)}.${S.prayerMethod}`;
    let t = null;
    try { t = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    if (!t) {
      try {
        const u = `https://api.aladhan.com/v1/timings/${ds}?latitude=${p.lat}&longitude=${p.lon}&method=${S.prayerMethod}`;
        const j = await (await fetch(u)).json();
        t = j.data.timings;
        try { localStorage.setItem(key, JSON.stringify(t)); } catch (e) {}
      } catch (e) {
        $('#pName').textContent = 'غير متاح';
        return;
      }
    }
    prayerTimes = {};
    for (const [k] of PRAYERS) {
      const [h, m] = String(t[k]).slice(0, 5).split(':').map(Number);
      const dt = new Date(); dt.setHours(h, m, 0, 0);
      prayerTimes[k] = dt;
    }
    renderPrayerList();
    updatePrayerNext(new Date());
  }
  function renderPrayerList() {
    if (!prayerTimes) return;
    $('#pList').innerHTML = PRAYERS.map(([k, n]) =>
      `<li data-p="${k}"><span>${n}</span><b>${hhmm(prayerTimes[k])}</b></li>`).join('');
  }
  function updatePrayerNext(now) {
    if (!prayerTimes) return;
    if (prayerTimes.Fajr.toDateString() !== now.toDateString()) { loadPrayer(); return; }
    let next = PRAYERS.find(([k]) => k !== 'Sunrise' && prayerTimes[k] > now);
    let when;
    if (next) when = prayerTimes[next[0]];
    else { next = PRAYERS[0]; when = new Date(prayerTimes.Fajr.getTime() + 86400000); }
    $('#pName').textContent = next[1];
    $('#pTime').textContent = hhmm(when);
    const mins = Math.max(0, Math.round((when - now) / 60000));
    const h = Math.floor(mins / 60), m = mins % 60;
    $('#pLeft').textContent = 'بعد ' + (h ? `${h} س ` : '') + `${m} د`;
    $$('#pList li').forEach(li => li.classList.toggle('next', li.dataset.p === next[0]));
  }

  function refreshPlace() { loadWeather(); loadPrayer(); }

  // ==========================================================
  //  التطبيقات
  // ==========================================================
  let appsCache = null;
  const iconCache = {};
  function getApps(force) {
    if (!appsCache || force) {
      try { appsCache = JSON.parse(A.getApps()); } catch (e) { appsCache = []; }
    }
    return appsCache;
  }
  const appName = pkg => (getApps().find(a => a.pkg === pkg) || {}).name || pkg;
  function icon(pkg) {
    if (!(pkg in iconCache)) { try { iconCache[pkg] = A.getAppIcon(pkg) || ''; } catch (e) { iconCache[pkg] = ''; } }
    return iconCache[pkg];
  }
  function iconHtml(pkg, name) {
    const src = icon(pkg);
    return src ? `<img src="${src}" alt="">` : `<div class="ph">${(name || pkg).trim().charAt(0)}</div>`;
  }
  /** يرسم شبكة تطبيقات (الأيقونات تنحمّل على دفعات عشان ما تعلق الواجهة) */
  function renderGrid(el, apps, opts = {}) {
    el.innerHTML = apps.map(a => {
      const sel = opts.selected ? opts.selected.indexOf(a.pkg) : -1;
      return `<button class="app${sel >= 0 ? ' selected' : ''}" data-pkg="${a.pkg}">
        ${a.pkg in iconCache ? iconHtml(a.pkg, a.name) : `<div class="ph">${a.name.trim().charAt(0)}</div>`}
        <span>${escapeHtml(a.name)}</span>
        ${opts.numbered && sel >= 0 ? `<i class="badge">${sel + 1}</i>` : ''}
      </button>`;
    }).join('');
    const btns = $$('.app', el);
    let i = 0;
    (function batch() {
      const end = Math.min(i + 12, btns.length);
      for (; i < end; i++) {
        const b = btns[i]; const pkg = b.dataset.pkg;
        const ph = b.querySelector('.ph');
        if (ph && icon(pkg)) ph.outerHTML = `<img src="${icon(pkg)}" alt="">`;
      }
      if (i < btns.length) setTimeout(batch, 16);
    })();
  }
  const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- الشريط السفلي ----------
  function renderDock() {
    const el = $('#dockApps');
    if (!S.dock.length) {
      el.innerHTML = `<div class="dock-empty">اضغط ⚙ ثم «الشريط السفلي» لاختيار تطبيقاتك</div>`;
      return;
    }
    el.innerHTML = S.dock.map(pkg => `<button class="dock-btn" data-pkg="${pkg}" title="${escapeHtml(appName(pkg))}">${iconHtml(pkg, appName(pkg))}</button>`).join('');
  }
  $('#dockApps').addEventListener('click', e => {
    const b = e.target.closest('[data-pkg]');
    if (b) A.launchApp(b.dataset.pkg);
  });

  // ---------- كل التطبيقات ----------
  function openApps() {
    openSheet('#appsSheet');
    $('#appSearch').value = '';
    renderGrid($('#appsGrid'), getApps(true));
  }
  $('#btnApps').addEventListener('click', openApps);
  $('#appSearch').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    renderGrid($('#appsGrid'), getApps().filter(a => a.name.toLowerCase().includes(q) || a.pkg.includes(q)));
  });
  $('#appsGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-pkg]');
    if (b) { closeSheets(); A.launchApp(b.dataset.pkg); }
  });

  // ---------- اختيار تطبيق ----------
  let pick = null; // {multi, selected:[], done(fn)}
  function openPicker(title, multi, selected, done) {
    pick = { multi, selected: selected.slice(), done };
    $('#pickTitle').textContent = title;
    $('#pickSearch').value = '';
    $('#settingsSheet').hidden = true;
    openSheet('#pickSheet');
    drawPicker();
  }
  function drawPicker() {
    const q = $('#pickSearch').value.trim().toLowerCase();
    const apps = getApps().filter(a => !q || a.name.toLowerCase().includes(q) || a.pkg.includes(q));
    renderGrid($('#pickGrid'), apps, { selected: pick.selected, numbered: pick.multi });
  }
  $('#pickSearch').addEventListener('input', drawPicker);
  $('#pickGrid').addEventListener('click', e => {
    const b = e.target.closest('[data-pkg]'); if (!b) return;
    const pkg = b.dataset.pkg;
    if (pick.multi) {
      const i = pick.selected.indexOf(pkg);
      i >= 0 ? pick.selected.splice(i, 1) : pick.selected.push(pkg);
      drawPicker();
    } else {
      pick.selected = [pkg];
      finishPick();
    }
  });
  $('#pickDone').addEventListener('click', finishPick);
  function finishPick() {
    const p = pick; pick = null;
    $('#pickSheet').hidden = true;
    p.done(p.selected);
    openSheet('#settingsSheet');
  }

  // ==========================================================
  //  المربع الكبير: العداد ⇄ الخريطة/التطبيق
  // ==========================================================
  function panelLabel() {
    if (S.panelLabel) return S.panelLabel;
    if (S.panelType === 'app') return S.panelApp ? appName(S.panelApp) : 'تطبيق';
    const pr = URL_PRESETS.find(p => p.url === S.panelUrl);
    return pr ? pr.name : 'الخريطة';
  }
  function anySheetOpen() { return $$('.sheet').some(s => !s.hidden); }

  function setView(v, fromUser) {
    S.view = v; save();
    $('#tabSpeed').classList.toggle('active', v === 'speed');
    $('#tabPanel').classList.toggle('active', v === 'panel');
    $('#tabPanel').textContent = panelLabel();
    $('#speedView').hidden = v !== 'speed';
    $('#panelView').hidden = v !== 'panel';
    $('#panelTools').hidden = v !== 'panel';
    $('#pBack').hidden = $('#pHome').hidden = S.panelType !== 'web';
    if (v !== 'panel' && $('#dash').classList.contains('focus')) {
      $('#dash').classList.remove('focus');
      applyFocus();
      return;
    }
    refreshPanel(fromUser);
  }

  /** يعرض/يخفي المتصفح الصغير ويحطه بالضبط فوق مكان المربع */
  function refreshPanel(launch) {
    if (S.view !== 'panel' || anySheetOpen()) { A.hideWebPanel(); return; }
    const host = $('#panelHost');
    const ph = $('#panelPlaceholder');
    const r = host.getBoundingClientRect();
    if (S.panelType === 'web') {
      ph.innerHTML = `<div>جارٍ تحميل ${escapeHtml(panelLabel())}…</div>`;
      A.showWebPanel(S.panelUrl, r.left, r.top, r.width, r.height, !!S.panelDesktop);
    } else {
      A.hideWebPanel();
      if (!S.panelApp) {
        ph.innerHTML = `<div class="panel-app"><div>ما اخترت تطبيق للمربع</div>
          <button class="btn" id="phPick">اختر تطبيق</button></div>`;
        $('#phPick').onclick = () => { openSettings(); $('#pickPanelApp').click(); };
        return;
      }
      ph.innerHTML = `<div class="panel-app">
          ${iconHtml(S.panelApp, appName(S.panelApp))}
          <div class="name">${escapeHtml(appName(S.panelApp))}</div>
          <button class="btn" id="phOpen">افتح هنا</button>
          <div class="hint">إذا شاشتك تدعم النوافذ العائمة أو تقسيم الشاشة، يفتح التطبيق في مكان هذا المربع</div>
        </div>`;
      $('#phOpen').onclick = launchPanelApp;
      if (launch) launchPanelApp();
    }
  }
  function launchPanelApp() {
    const r = $('#panelHost').getBoundingClientRect();
    A.launchAppInArea(S.panelApp, r.left, r.top, r.width, r.height);
  }

  $('#tabSpeed').addEventListener('click', () => setView('speed', true));
  $('#tabPanel').addEventListener('click', () => setView('panel', true));
  $('#pBack').addEventListener('click', () => A.webPanelBack());
  $('#pHome').addEventListener('click', () => A.webPanelHome());
  $('#pFull').addEventListener('click', () => {
    if (S.panelType === 'app' && S.panelApp) { A.launchApp(S.panelApp); return; }
    $('#dash').classList.toggle('focus');
    applyFocus();
  });
  function applyFocus() {
    const f = $('#dash').classList.contains('focus');
    $('#side').style.display = f ? 'none' : '';
    $('#dock').style.display = f ? 'none' : '';
    $('#dash').style.gridTemplateColumns = f ? '1fr' : '';
    $('#dash').style.gridTemplateRows = f ? '1fr' : '';
    $('#dash').style.gridTemplateAreas = f ? '"hero"' : '';
    requestAnimationFrame(() => refreshPanel(false));
  }

  // ==========================================================
  //  النوافذ
  // ==========================================================
  function openSheet(sel) { $(sel).hidden = false; A.hideWebPanel(); }
  function closeSheets() {
    $$('.sheet').forEach(s => (s.hidden = true));
    pick = null;
    requestAnimationFrame(() => refreshPanel(false));
  }
  $$('[data-close]').forEach(b => b.addEventListener('click', closeSheets));

  window.onAndroidBack = function () {
    if ($('#pickSheet').hidden === false && pick) { finishPick(); return; }
    if (anySheetOpen()) { closeSheets(); return; }
    if ($('#dash').classList.contains('focus')) { $('#dash').classList.remove('focus'); applyFocus(); }
  };
  window.onAndroidResume = function () {
    appsCache = null;
    renderDock();
    if (!$('#settingsSheet').hidden) fillSystemInfo();
    requestAnimationFrame(() => refreshPanel(false));
  };
  window.addEventListener('resize', () => requestAnimationFrame(() => refreshPanel(false)));

  // ==========================================================
  //  الإعدادات
  // ==========================================================
  function openSettings() {
    openSheet('#settingsSheet');
    fillSettings();
  }
  $('#btnSettings').addEventListener('click', openSettings);

  function chips(el, items, isActive, onPick) {
    el.innerHTML = items.map((it, i) => `<button class="chip${isActive(it) ? ' active' : ''}" data-i="${i}">${escapeHtml(it.name)}</button>`).join('');
    el.onclick = e => {
      const b = e.target.closest('[data-i]'); if (!b) return;
      onPick(items[+b.dataset.i]);
      chips(el, items, isActive, onPick);
    };
  }

  function fillSettings() {
    // الألوان
    const sw = $('#themeSwatches');
    sw.innerHTML = THEMES.map(t => `<button class="swatch${t.id === S.theme ? ' active' : ''}" data-t="${t.id}" title="${t.name}" style="background:${t.color}"></button>`).join('');
    sw.onclick = e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      S.theme = b.dataset.t; save(); applyLook(); fillSettings();
    };
    chips($('#cardChips'), CARDS, c => S.cards[c.id], c => { S.cards[c.id] = !S.cards[c.id]; save(); applyLook(); });

    $('#speedMax').value = String(S.speedMax);
    $('#clockFmt').value = S.clock;
    $('#immersive').checked = !!S.immersive;

    $('#panelType').value = S.panelType;
    $('#panelUrl').value = S.panelUrl;
    $('#panelDesktop').checked = !!S.panelDesktop;
    $('#panelLabel').value = S.panelLabel;
    $('#pickPanelApp').textContent = S.panelApp ? appName(S.panelApp) : 'اختر تطبيق…';
    chips($('#urlPresets'), URL_PRESETS, p => p.url === S.panelUrl, p => {
      S.panelUrl = p.url; $('#panelUrl').value = p.url; save(); setView(S.view);
    });
    showPanelRows();

    $('#pickDock').textContent = S.dock.length ? `${S.dock.length} تطبيقات — تعديل` : 'اختر التطبيقات…';

    $('#city').innerHTML = CITIES.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
    $('#city').value = S.city;
    $('#prayerMethod').value = String(S.prayerMethod);

    fillSystemInfo();
  }
  function showPanelRows() {
    $$('[data-show]').forEach(r => (r.hidden = r.dataset.show !== S.panelType));
  }
  function fillSystemInfo() {
    const i = info();
    $('#uiSource').value = i.source || 'assets';
    $('#uiUrl').value = i.url || '';
    $$('[data-src]').forEach(r => (r.hidden = $('#uiSource').value !== r.dataset.src));
    $('#sysInfo').textContent =
      `MyDash ${i.version || ''} — Android ${i.android || '?'} (SDK ${i.sdk || '?'})\n` +
      `الجهاز: ${i.device || '?'}\n` +
      `مصدر الواجهة: ${i.source || '?'}  ${i.source === 'folder' ? i.folder : i.source === 'url' ? i.url : ''}\n` +
      `صلاحية الملفات: ${i.storage ? 'نعم' : 'لا'}   صلاحية الموقع: ${i.location ? 'نعم' : 'لا'}\n` +
      `الواجهة الرئيسية: ${i.isDefaultHome ? 'نعم' : 'لا'}   ملفات المجلد موجودة: ${i.folderExists ? 'نعم' : 'لا'}`;
  }

  // ربط الحقول
  $('#speedMax').onchange = e => { S.speedMax = +e.target.value; save(); buildGauge(); };
  $('#clockFmt').onchange = e => { S.clock = e.target.value; save(); tick(); renderPrayerList(); };
  $('#immersive').onchange = e => { S.immersive = e.target.checked; save(); A.setImmersive(S.immersive); };
  $('#panelType').onchange = e => { S.panelType = e.target.value; save(); showPanelRows(); setView(S.view); };
  $('#panelUrl').onchange = e => {
    let u = e.target.value.trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    S.panelUrl = u || DEFAULTS.panelUrl; save(); fillSettings(); setView(S.view);
  };
  $('#panelDesktop').onchange = e => { S.panelDesktop = e.target.checked; save(); };
  $('#panelLabel').oninput = e => { S.panelLabel = e.target.value.trim(); save(); $('#tabPanel').textContent = panelLabel(); };
  $('#pickPanelApp').onclick = () => openPicker('تطبيق المربع', false, S.panelApp ? [S.panelApp] : [], sel => {
    S.panelApp = sel[0] || ''; save(); fillSettings(); setView(S.view);
  });
  $('#pickDock').onclick = () => openPicker('تطبيقات الشريط (بالترتيب)', true, S.dock, sel => {
    S.dock = sel; save(); renderDock(); fillSettings();
  });
  $('#city').onchange = e => { S.city = e.target.value; save(); refreshPlace(); };
  $('#prayerMethod').onchange = e => { S.prayerMethod = +e.target.value; save(); loadPrayer(); };
  $('#btnLocPerm').onclick = () => A.requestLocation();
  $('#btnLocSettings').onclick = () => A.openLocationSettings();

  $('#uiSource').onchange = () => $$('[data-src]').forEach(r => (r.hidden = $('#uiSource').value !== r.dataset.src));
  $('#btnStorage').onclick = () => A.requestStorage();
  $('#btnExport').onclick = () => {
    const r = A.exportUiToFolder(false);
    if (r === 'ok') toast('تم نسخ ملفات الواجهة إلى ' + info().folder);
    else if (r === 'no-permission') { toast('اعطِ التطبيق صلاحية الملفات أول'); A.requestStorage(); }
    else toast('ما قدرت أنسخ: ' + r);
    fillSystemInfo();
  };
  $('#btnApplySource').onclick = () => {
    const src = $('#uiSource').value, url = $('#uiUrl').value.trim();
    if (src === 'url' && !/^https?:\/\//i.test(url)) { toast('اكتب رابط يبدأ بـ https://'); return; }
    if (src === 'folder' && !info().folderExists) { toast('المجلد فاضي — اضغط «انسخ الواجهة للمجلد» أول'); return; }
    A.setUiSource(src, url);
    A.reload();
  };
  $('#btnReset').onclick = () => A.resetToBuiltIn();
  $('#btnHome').onclick = () => A.openHomeSettings();
  $('#btnSysSettings').onclick = () => A.openSystemSettings();
  $('#btnReload').onclick = () => A.reload();

  // ==========================================================
  //  واجهة للإضافات (custom.js)
  // ==========================================================
  window.MyDash = {
    android: A,
    isDevice: IS_DEVICE,
    settings: S,
    save,
    on,            // MyDash.on('speed', kmh => ...)   الأحداث: speed, location, tick, weather, settings
    toast,
    launch: pkg => A.launchApp(pkg),
    /** يضيف بطاقة جديدة في العمود الجانبي ويرجع عنصرها */
    addCard(html, opts = {}) {
      const el = document.createElement('section');
      el.className = 'card ' + (opts.className || '');
      el.style.padding = '14px 18px';
      if (opts.flex) el.style.flex = opts.flex;
      el.innerHTML = html;
      $('#side').appendChild(el);
      applyLook();
      return el;
    },
    setView,
  };

  // ==========================================================
  //  التشغيل
  // ==========================================================
  applyLook();
  buildGauge();
  tick();
  setInterval(tick, 1000);
  renderDock();
  setView(S.view === 'panel' ? 'panel' : 'speed');
  refreshPlace();
  setInterval(loadWeather, 20 * 60 * 1000);
  if (IS_DEVICE) { try { A.setImmersive(!!S.immersive); } catch (e) {} }

  // ==========================================================
  //  وضع المعاينة في المتصفح (لما تفتح index.html على الكمبيوتر)
  // ==========================================================
  function createMock() {
    const apps = [
      ['خرائط Google', 'com.google.android.apps.maps', '#34a853'], ['Waze', 'com.waze', '#33ccff'],
      ['YouTube', 'com.google.android.youtube', '#ff0000'], ['Spotify', 'com.spotify.music', '#1db954'],
      ['الهاتف', 'com.android.dialer', '#3b82f6'], ['WhatsApp', 'com.whatsapp', '#25d366'],
      ['أنغامي', 'com.anghami', '#8b5cf6'], ['الراديو', 'com.android.fm', '#f59e0b'],
      ['Chrome', 'com.android.chrome', '#fbbc04'], ['الملفات', 'com.android.documentsui', '#64748b'],
      ['الإعدادات', 'com.android.settings', '#94a3b8'], ['الكاميرا', 'com.android.camera', '#ef4444'],
    ];
    const svgIcon = (txt, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${c}"/>` +
      `<text x="32" y="42" font-size="28" font-family="sans-serif" font-weight="700" fill="#fff" text-anchor="middle">${txt}</text></svg>`);
    const store = k => { try { return localStorage.getItem('store.' + k) || ''; } catch (e) { return ''; } };
    const say = m => setTimeout(() => toast('(معاينة) ' + m), 0);
    let t = 0;
    setInterval(() => {
      t += 1;
      const v = Math.max(0, 62 + 38 * Math.sin(t / 7) + 8 * Math.sin(t / 2.3));
      window.onLocation && window.onLocation({ lat: 24.7136, lon: 46.6753, speed: v, provider: 'gps' });
    }, 1000);
    return {
      getInfo: () => JSON.stringify({ app: 'MyDash', version: '1.0 (معاينة متصفح)', android: '—', sdk: '—', device: 'متصفح', source: 'assets', url: '', folder: '/sdcard/MyDash/ui', folderExists: false, storage: false, location: true, isDefaultHome: false }),
      getLastLocation: () => '',
      getApps: () => JSON.stringify(apps.map(([name, pkg]) => ({ name, pkg }))),
      getAppIcon: pkg => { const a = apps.find(x => x[1] === pkg); return a ? svgIcon(a[0].charAt(0), a[2]) : ''; },
      launchApp: pkg => (say('فتح ' + pkg), true),
      launchAppInArea: pkg => (say('فتح ' + pkg + ' في مكان المربع'), true),
      launchAdjacent: pkg => (say('فتح ' + pkg + ' بجانب الواجهة'), true),
      openUri: u => (say('فتح ' + u), true),
      showWebPanel: (url) => {
        const ph = document.getElementById('panelPlaceholder');
        if (ph) ph.innerHTML = `<div><div style="font-size:42px">🗺️</div><div style="margin-top:8px">هنا تظهر الصفحة داخل التطبيق</div><div dir="ltr" style="color:var(--dim);font-size:12px;margin-top:4px">${url}</div></div>`;
      },
      hideWebPanel: () => {}, webPanelBack: () => {}, webPanelReload: () => {}, webPanelHome: () => {},
      setUiSource: () => say('تغيير المصدر يشتغل على الجهاز فقط'), reload: () => location.reload(),
      resetToBuiltIn: () => location.reload(), exportUiToFolder: () => 'يشتغل على الجهاز فقط',
      requestStorage: () => say('صلاحية الملفات'), requestLocation: () => say('صلاحية الموقع'),
      openLocationSettings: () => say('إعدادات الموقع'), openHomeSettings: () => say('اختيار الواجهة الرئيسية'),
      openSystemSettings: () => say('إعدادات الجهاز'), openAppInfo: () => {}, setImmersive: () => {},
      storeGet: store,
      storeSet: (k, v) => { try { localStorage.setItem('store.' + k, v); } catch (e) {} },
    };
  }
})();
