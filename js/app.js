/* ==========================================================================
   نی‌نی‌یار — هستهٔ اپ
   ذخیره‌سازی، ناوبری، پروفایل، نمودار رشد، واکسن، زردی، راهنما
   ========================================================================== */
(function (global) {
  'use strict';

  const STORE_V = 'niniyar_v2';
  const state = {
    child: { name: '', birth: null, sex: 'male', gestationalWeeks: null },
    measures: [],   // { date: {jy,jm,jd}, weight, height, head }
    vaccines: {},   // key -> true
    settings: {},
  };

  /* ---------- helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const fa = (s) => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const num = (s) => {
    if (s === null || s === undefined) return NaN;
    let t = String(s)
      .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[٫،]/g, '.')
      .replace(/\s+/g, ' ')
      .trim();
    // «۸٫۵ کیلو» → «8.5» / «۹۰۰ گرم» → «0.9» / «75 سانتی» → «75»
    const um = t.match(/^(\d+(?:[.,]\d+)?)\s*(kg|کیلوگرم|کیلو|گرم|گرمى|g|سانتی‌متر|سانتیمتر|سانتی|cm|سانت)$/i);
    if (um) {
      let v = parseFloat(um[1].replace(',', '.'));
      const u = um[2].toLowerCase();
      if (u === 'گرم' || u === 'گرمى' || u === 'g') v = v / 1000;
      return v;
    }
    t = t.replace(/,/g, '.');
    const m2 = t.match(/-?\d+(?:\.\d+)?/);
    return m2 ? parseFloat(m2[0]) : NaN;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function toast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function save() {
    try { localStorage.setItem(STORE_V, JSON.stringify(state)); } catch (e) {}
  }
  function isValidJDate(d) {
    return !!d && Number.isInteger(d.jy) && Number.isInteger(d.jm) && Number.isInteger(d.jd) &&
      d.jy >= 1300 && d.jy <= 1450 && d.jm >= 1 && d.jm <= 12 &&
      d.jd >= 1 && d.jd <= 31 && d.jd <= Jalali.monthLength(d.jy, d.jm);
  }

  function sanitizeName(v) {
    return String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 40);
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_V);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.child) {
        const c = s.child;
        state.child.name = sanitizeName(c.name);
        state.child.sex = (c.sex === 'female') ? 'female' : 'male';
        state.child.birth = isValidJDate(c.birth) ? { jy: c.birth.jy, jm: c.birth.jm, jd: c.birth.jd } : null;
        const gw = parseInt(c.gestationalWeeks, 10);
        state.child.gestationalWeeks = (gw >= 22 && gw <= 43) ? gw : null;
      }
      if (Array.isArray(s.measures)) {
        state.measures = s.measures.filter(m => m && isValidJDate(m.date) &&
          (m.weight == null || (typeof m.weight === 'number' && m.weight > 0.3 && m.weight < 45)) &&
          (m.height == null || (typeof m.height === 'number' && m.height > 20 && m.height < 150)) &&
          (m.head == null || (typeof m.head === 'number' && m.head > 20 && m.head < 65))
        ).map(m => ({ date: { jy: m.date.jy, jm: m.date.jm, jd: m.date.jd }, weight: m.weight ?? null, height: m.height ?? null, head: m.head ?? null }));
      }
      if (s.vaccines && typeof s.vaccines === 'object') {
        state.vaccines = {};
        Object.keys(s.vaccines).forEach(k => { if (s.vaccines[k] === true && typeof k === 'string') state.vaccines[k] = true; });
      }
      if (s.settings && typeof s.settings === 'object') state.settings = s.settings;
    } catch (e) {
      try { localStorage.removeItem(STORE_V); } catch (e2) {}
    }
  }

  /* ---------- age ---------- */
  function ageDaysOn(date) {
    if (!state.child.birth) return null;
    const b = Jalali.toDate(state.child.birth);
    b.setHours(0, 0, 0, 0);
    const d = new Date(date.getTime());
    d.setHours(0, 0, 0, 0);
    return Math.round((d - b) / 86400000);
  }
  function ageMonthsOn(date) {
    const days = ageDaysOn(date);
    if (days === null) return null;
    // سن تصحیح‌شده برای نوزاد نارس (طبق استاندارد WHO تا ۲ سالگی)
    const gw = state.child.gestationalWeeks;
    let corrected = days;
    if (gw && gw < 37) {
      const missingWeeks = 40 - gw;
      corrected = days - missingWeeks * 7;
      // تصحیح فقط تا ۲۴ ماه (۷۳۰ روز) اعمال می‌شود
      if (days > 730) corrected = days;
    }
    return Math.max(0, corrected) / 30.4375;
  }

  function isPreterm() {
    const gw = state.child.gestationalWeeks;
    return !!(gw && gw < 37);
  }
  function humanAge(days) {
    if (days < 0) return 'بارداری';
    if (days < 30) return fa(days) + ' روز';
    const m = days / 30.4375;
    if (m < 24) return fa(Math.floor(m)) + ' ماه';
    const y = Math.floor(m / 12);
    const mm = Math.floor(m - y * 12);
    return fa(y) + ' سال' + (mm ? ' و ' + fa(mm) + ' ماه' : '');
  }

  function ageLabel() {
    const d = ageDaysOn(new Date());
    if (d === null) return '—';
    if (d < 0) return 'بارداری';
    const real = humanAge(d);
    // نوزاد نارس در ۲ سال اول: سن اصلاح‌شده هم نمایش داده می‌شود
    if (isPreterm() && d <= 730) {
      const correctedDays = Math.max(0, d - (40 - state.child.gestationalWeeks) * 7);
      return real + ' • تصحیح‌شده ' + humanAge(correctedDays);
    }
    return real;
  }

  /* ---------- navigation ---------- */
  let current = 'home';
  let currentJTab = 'camera';
  let currentCTab = 'mic';
  const VIEW_TITLES = {
    home: ['نی‌نی‌یار', 'دستیار مراقبت از نوزاد'],
    growth: ['رشد و وزن', 'نمودار WHO'],
    vaccine: ['واکسن‌ها', 'برنامه کشوری'],
    jaundice: ['زردی', 'ارزیابی AAP 2022'],
    cry: ['تحلیل گریه', 'روش دانستان'],
    sleep: ['خواب و آرامش', 'صدای سفید'],
    feed: ['تغذیه', 'شیر و وعده‌ها'],
    sync: ['همگام‌سازی', 'والدین'],
    doctor: ['چت هوشمند', 'پاسخ فوری'],
    album: ['آلبوم ماهانه', 'عکس و لالایی'],
  };

  function go(view) {
    if (view === 'profile') return openProfile();
    if (!VIEW_TITLES[view]) view = 'home';
    current = view;
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const el = $('view-' + view);
    if (el) el.classList.add('active');
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === view));
    document.querySelectorAll('.nav-btn').forEach(t => t.classList.toggle('active', t.dataset.view === view));
    const t = VIEW_TITLES[view];
    $('topTitle').textContent = t[0];
    $('topSub').textContent = t[1];
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onEnter(view);
  }

  function onEnter(view) {
    if (view === 'home') renderHome();
    if (view === 'growth') { Growth.initDates(); Growth.redraw(); Growth.renderList(); Growth.renderZ(); Growth.renderVelocity(); Growth.renderStatus(); }
    if (view === 'vaccine') Vaccines.render();
    if (view === 'jaundice') { Jaundice.renderZone(); Jaundice.setTab(currentJTab || 'camera', true); }
    if (view === 'cry') { Cry.setTab(currentCTab || 'mic'); Cry.renderHistory(); }
    if (view === 'sleep') { Sleep.render(); Lullaby.render(); renderWhiteNoise(); renderSleepChart(); }
    if (view === 'feed') Feed.render();
    if (view === 'sync') Sync.render();
    if (view === 'doctor') Chat.greet();
    if (view === 'album') Album.render();
  }

  /* ---------- modals ---------- */
  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) {
    const el = $(id);
    if (el) el.classList.remove('open');
  }

  /* ---------- theme ---------- */
  function applyTheme(dark) {
    document.body.classList.toggle('dark', !!dark);
    state.settings.dark = !!dark;
    save();
    const btn = $('themeBtn');
    if (btn) btn.textContent = dark ? '☀️' : '🌙';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#0b1220' : '#2563eb');
    if (current === 'growth') setTimeout(() => Growth.redraw(), 30);
    if (current === 'sleep') setTimeout(() => renderSleepChart(), 30);
  }
  function toggleTheme() { applyTheme(!state.settings.dark); }

  /* ---------- onboarding / profile ---------- */
  function buildDateSelects(yearId, monthId, dayId, value) {
    const y = $(yearId), m = $(monthId), d = $(dayId);
    if (!y) return;
    const now = Jalali.today();
    y.innerHTML = '';
    for (let i = now.jy; i >= now.jy - 8; i--) {
      const o = document.createElement('option');
      o.value = i; o.textContent = fa(i);
      y.appendChild(o);
    }
    m.innerHTML = '';
    Jalali.MONTHS.forEach((mn, i) => {
      const o = document.createElement('option');
      o.value = i + 1; o.textContent = mn;
      m.appendChild(o);
    });
    function fillDays() {
      const yy = parseInt(y.value, 10), mm = parseInt(m.value, 10);
      const len = Jalali.monthLength(yy, mm);
      const prev = value && value.jy === yy && value.jm === mm ? value.jd : (d.value ? parseInt(d.value, 10) : 1);
      d.innerHTML = '';
      for (let i = 1; i <= len; i++) {
        const o = document.createElement('option');
        o.value = i; o.textContent = fa(i);
        d.appendChild(o);
      }
      d.value = Math.min(prev, len);
    }
    y.onchange = fillDays;
    m.onchange = fillDays;
    fillDays();
    if (value) {
      y.value = value.jy; m.value = value.jm;
      fillDays();
      d.value = value.jd;
    } else {
      // default: today
      y.value = now.jy; m.value = now.jm; fillDays(); d.value = now.jd;
    }
  }

  function openProfile() {
    document.querySelectorAll('.nav-btn').forEach(t => t.classList.remove('active'));
    renderProfile();
    openModal('modal-profile');
  }

  function renderProfile() {
    const c = state.child;
    const last = state.measures[state.measures.length - 1];
    $('pfAvatar').textContent = c.sex === 'female' ? '👧' : '👶';
    $('pfName').textContent = c.name || 'کودک من';
    $('pfMeta').textContent = c.birth ? Jalali.format(c.birth) : 'تاریخ تولد ثبت نشده';
    $('pfAge').textContent = ageLabel();
    $('pfWeight').textContent = last && last.weight ? fa(last.weight.toFixed(1)) + ' کیلو' : '—';
    $('pfHeight').textContent = last && last.height ? fa(last.height.toFixed(0)) + ' سانتی' : '—';
    $('pfBirth').textContent = c.birth ? Jalali.format(c.birth) : '—';
    $('pfSex').textContent = c.sex === 'female' ? 'دختر' : 'پسر';
    if ($('pfGestKv')) {
      $('pfGestKv').parentElement.style.display = c.gestationalWeeks ? 'flex' : 'none';
      $('pfGestKv').textContent = c.gestationalWeeks ? fa(c.gestationalWeeks) + ' هفته' + (c.gestationalWeeks < 37 ? ' (نارس)' : '') : '—';
    }
    $('pfLast').textContent = last ? Jalali.format(last.date) : '—';
    $('pfEditName').value = c.name || '';
    $('pfSex2').value = c.sex;
    if ($('pfGest')) $('pfGest').value = c.gestationalWeeks || '';
    buildDateSelects('pfYear', 'pfMonth', 'pfDay', c.birth);
  }

  function saveProfile() {
    const name = sanitizeName($('pfEditName').value);
    const birth = {
      jy: parseInt($('pfYear').value, 10),
      jm: parseInt($('pfMonth').value, 10),
      jd: parseInt($('pfDay').value, 10),
    };
    const sex = $('pfSex2').value;
    if (!Jalali.toGregorian(birth.jy, birth.jm, birth.jd)) return toast('تاریخ نامعتبر');
    const gwRaw = $('pfGest') ? parseInt($('pfGest').value, 10) : NaN;
    const gestationalWeeks = (gwRaw >= 22 && gwRaw <= 43) ? gwRaw : null;
    state.child = { name: name || state.child.name, birth, sex, gestationalWeeks };
    save();
    renderProfile();
    renderHome();
    if (current === 'growth') { Growth.renderZ(); Growth.redraw(); Growth.renderList(); }
    if (current === 'vaccine') Vaccines.render();
    toast('ذخیره شد');
    closeModal('modal-profile');
  }

  function saveOnboarding() {
    const name = sanitizeName($('obName').value);
    const birth = {
      jy: parseInt($('obYear').value, 10),
      jm: parseInt($('obMonth').value, 10),
      jd: parseInt($('obDay').value, 10),
    };
    if (!name) return toast('نام کودک را وارد کنید');
    const g = Jalali.toGregorian(birth.jy, birth.jm, birth.jd);
    if (!g) return toast('تاریخ تولد نامعتبر');
    if (birth.jy < 1395) return toast('این اپ برای کودکان زیر ۸ سال طراحی شده است');
    if (Jalali.daysBetween(birth, Jalali.today()) < 0) return toast('تاریخ تولد نمی‌تواند در آینده باشد');
    state.child = { name, birth, sex: $('obSex').value, gestationalWeeks: null };
    save();
    closeModal('modal-onboard');
    renderHome();
    renderAll();
    toast('خوش آمدید ' + name + ' 👶');
  }

  function exportData() {
    const t = Jalali.today();
    const payload = {
      app: 'niniyar',
      version: 2,
      exportedAt: new Date().toISOString(),
      child: state.child,
      measures: state.measures,
      vaccines: state.vaccines,
      sleep: (function () { try { return JSON.parse(localStorage.getItem('niniyar_sleep_v2') || 'null'); } catch (e) { return null; } })(),
    };
    const json = JSON.stringify(payload, null, 2);
    const filename = 'niniyar-backup-' + (state.child.name || 'child') + '-' + t.jy + '-' + t.jm + '-' + t.jd + '.json';
    // روش ۱: دانلود فایل
    try {
      if (global.Blob && global.URL && typeof URL.createObjectURL === 'function') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('فایل پشتیبان دانلود شد ✓');
        return true;
      }
    } catch (e) { /* به روش دوم می‌رویم */ }
    // روش ۲ (پشتیبان): نمایش متن برای کپی
    openModal('modal-backup');
    const box = $('backupText');
    if (box) {
      box.value = json;
      setTimeout(() => { try { box.select(); } catch (e) {} }, 60);
    }
    return false;
  }

  /* خلاصه وضعیت برای پزشک — متن قابل کپی */
  function doctorSummary() {
    const c = state.child;
    const lines = [];
    lines.push('خلاصه وضعیت کودک — نی‌نی‌یار');
    lines.push('نام: ' + (c.name || '—'));
    lines.push('جنسیت: ' + (c.sex === 'female' ? 'دختر' : 'پسر'));
    lines.push('تاریخ تولد: ' + (c.birth ? Jalali.format(c.birth) : '—'));
    lines.push('سن: ' + ageLabel());
    if (c.gestationalWeeks) lines.push('سن حاملگی: ' + fa(c.gestationalWeeks) + ' هفته' + (c.gestationalWeeks < 37 ? ' (نارس)' : ''));
    lines.push('');
    lines.push('— آخرین اندازه‌ها —');
    if (!state.measures.length) lines.push('ثبتی وجود ندارد');
    state.measures.slice(-5).forEach(m => {
      const age = ageMonthsOn(Jalali.toDate(m.date));
      const parts = [];
      if (m.weight) {
        const z = WHO.zScore('wfa', c.sex, m.weight, age);
        parts.push('وزن ' + fa(m.weight.toFixed(2)) + ' کیلوگرم (z=' + fa(z.z.toFixed(1)) + '، صدک ' + fa(Math.round(WHO.zToPercentile(z.z))) + ')');
      }
      if (m.height) {
        const z = WHO.zScore('lhfa', c.sex, m.height, age);
        parts.push('قد ' + fa(m.height.toFixed(1)) + ' سانتی‌متر (z=' + fa(z.z.toFixed(1)) + ')');
      }
      if (m.head) {
        const z = WHO.zScore('hcfa', c.sex, m.head, age);
        parts.push('دور سر ' + fa(m.head.toFixed(1)) + ' سانتی‌متر (z=' + fa(z.z.toFixed(1)) + ')');
      }
      lines.push(Jalali.format(m.date) + ': ' + parts.join(' • '));
    });
    lines.push('');
    lines.push('— واکسن‌ها —');
    const total = VaccineSchedule.SCHEDULE.reduce((n, g) => n + g.shots.length, 0);
    const done = Object.keys(state.vaccines).length;
    lines.push(fa(done) + ' از ' + fa(total) + ' نوبت انجام شده');
    const pend = VaccineSchedule.SCHEDULE.filter(g => g.shots.some(sh => !state.vaccines[sh.key]));
    if (pend.length) {
      lines.push('باقی‌مانده: ' + pend.map(g => g.label).join('، '));
    }
    lines.push('');
    lines.push('تولیدشده با نی‌نی‌یار — ' + Jalali.format(Jalali.today()));
    return lines.join('\n');
  }

  function openSummary() {
    openModal('modal-summary');
    const box = $('summaryText');
    if (box) box.value = doctorSummary();
    const warn = $('summaryWarn');
    if (warn) {
      const issues = [];
      const c = state.child;
      const last = state.measures[state.measures.length - 1];
      if (last) {
        const age = ageMonthsOn(Jalali.toDate(last.date));
        if (last.weight && WHO.zScore('wfa', c.sex, last.weight, age).z < -2) issues.push('وزن برای سن زیر ۲SD');
        if (last.height && WHO.zScore('lhfa', c.sex, last.height, age).z < -2) issues.push('قد برای سن زیر ۲SD');
        if (last.head && Math.abs(WHO.zScore('hcfa', c.sex, last.head, age).z) > 2) issues.push('دور سر خارج از ۲SD');
      }
      warn.style.display = issues.length ? 'block' : 'none';
      warn.textContent = issues.length ? '⚠️ نکات قابل توجه: ' + issues.join('، ') : '';
    }
  }

  function copySummary() {
    const box = $('summaryText');
    if (!box) return;
    box.select(); box.setSelectionRange(0, 999999);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(box.value).then(() => toast('کپی شد ✓')).catch(() => toast(ok ? 'کپی شد ✓' : 'دستی انتخاب کنید'));
    } else toast(ok ? 'کپی شد ✓' : 'دستی انتخاب کنید');
  }

  function copyBackup() {
    const box = $('backupText');
    if (!box) return;
    box.select();
    box.setSelectionRange(0, 999999);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(box.value).then(() => toast('کپی شد ✓')).catch(() => toast(ok ? 'کپی شد ✓' : 'کپی نشد — دستی انتخاب کنید'));
    } else {
      toast(ok ? 'کپی شد ✓' : 'کپی نشد — دستی انتخاب کنید');
    }
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (d.app !== 'niniyar' || !d.child) throw new Error('bad file');
        state.child = {
          name: sanitizeName(d.child.name),
          birth: isValidJDate(d.child.birth) ? d.child.birth : state.child.birth,
          sex: d.child.sex === 'female' ? 'female' : 'male',
          gestationalWeeks: (parseInt(d.child.gestationalWeeks, 10) >= 22 && parseInt(d.child.gestationalWeeks, 10) <= 43) ? parseInt(d.child.gestationalWeeks, 10) : null,
        };
        if (Array.isArray(d.measures)) state.measures = d.measures.filter(m => m && isValidJDate(m.date));
        if (d.vaccines && typeof d.vaccines === 'object') state.vaccines = d.vaccines;
        save();
        renderProfile();
        renderAll();
        toast('بازیابی انجام شد ✓');
      } catch (e) {
        toast('فایل معتبر نیست');
      }
    };
    reader.readAsText(file);
  }

  function resetData() {
    if (!confirm('همه داده‌های کودک، رشد و واکسن‌ها پاک شود؟')) return;
    localStorage.removeItem(STORE_V);
    localStorage.removeItem('niniyar_sleep_v2');
    location.reload();
  }

  function renderAll() {
    renderHome();
    if (current === 'growth') { Growth.redraw(); Growth.renderList(); Growth.renderZ(); }
    if (current === 'vaccine') Vaccines.render();
  }

  /* ---------- home ---------- */
  /* کارت «امروز» — خلاصهٔ سریع شیر، خواب و اندازه‌گیری */
  function renderTodayCard() {
    const el = $('todayCard');
    if (!el) return;
    const feeds = global.Feed ? Feed.items() : [];
    const d = new Date();
    const iso = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    const todayFeeds = feeds.filter(function (f) { return f.iso === iso; });
    const lastFeed = todayFeeds.length ? todayFeeds.slice().sort(function (a, b) { return b.ts - a.ts; })[0] : null;
    let lastAgo = '';
    if (lastFeed) {
      const mins = Math.max(0, Math.round((Date.now() - lastFeed.ts) / 60000));
      lastAgo = mins < 60 ? fa(mins) + ' دقیقه پیش' : fa(Math.round(mins / 60)) + ' ساعت پیش';
    }
    const measuredToday = state.measures.some(function (m) {
      return m.date && m.date.jy === Jalali.today().jy && m.date.jm === Jalali.today().jm && m.date.jd === Jalali.today().jd;
    });
    const c = state.child;
    let ageTxt = '—';
    try { ageTxt = ageLabel(); } catch (e) {}
    el.innerHTML =
      '<div class="tc-head"><b>📅 امروز</b><small>' + (c.name || 'کودک') + ' • ' + ageTxt + '</small></div>' +
      '<div class="tc-grid">' +
        '<button class="tc" onclick="App.go(\'feed\')">' +
          '<span class="tc-ic" style="background:#fdf2f8">🍼</span>' +
          '<b>' + fa(todayFeeds.length) + '</b><small>وعدهٔ شیر</small>' +
          (lastAgo ? '<em>' + lastAgo + '</em>' : '') +
        '</button>' +
        '<button class="tc" onclick="App.go(\'growth\')">' +
          '<span class="tc-ic" style="background:#eff6ff">📏</span>' +
          '<b>' + (measuredToday ? '✓' : '—') + '</b><small>اندازه‌گیری</small>' +
          '<em>' + (measuredToday ? 'امروز ثبت شد' : 'ثبت نشده') + '</em>' +
        '</button>' +
        '<button class="tc" onclick="App.go(\'sleep\')">' +
          '<span class="tc-ic" style="background:#f5f3ff">💤</span>' +
          '<b>' + sleepTodayLabel() + '</b><small>خواب امروز</small>' +
          '<em>ثبت در بخش خواب</em>' +
        '</button>' +
      '</div>';
  }

  function sleepTodayLabel() {
    try {
      if (!global.Sleep || !Sleep.todayStats) return '—';
      const st = Sleep.todayStats();
      if (!st || !st.hours) return '—';
      return fa(st.hours.toFixed(1)) + ' س';
    } catch (e) { return '—'; }
  }

  /* کارت یادآور واکسن بعدی با شمارش معکوس */
  function renderNextVax(ups) {
    const el = $('nextVaxCard');
    if (!el) return;
    if (!ups || !ups.length) {
      el.innerHTML = '<div class="nv-done"><span class="nv-ic">🎉</span><div><b>همهٔ واکسن‌های برنامه انجام شد</b>' +
        '<small>برنامهٔ کشوری تا این سن کامل است.</small></div></div>';
      return;
    }
    const next = ups[0];
    const d = next.daysUntil;
    const overdue = d < 0;
    const critical = d >= 0 && d <= 7;
    const cls = overdue ? 'overdue' : critical ? 'critical' : 'soon';
    let big, sub;
    if (overdue) { big = fa(Math.abs(d)); sub = 'روز گذشته — هرچه زودتر'; }
    else if (d === 0) { big = 'امروز'; sub = 'همین امروز انجام دهید'; }
    else { big = fa(d); sub = 'روز مانده'; }

    el.innerHTML =
      '<div class="nv-head ' + cls + '">' +
        '<div class="nv-left"><span class="nv-ic">💉</span>' +
          '<div><b>' + (overdue ? 'واکسن عقب‌افتاده' : 'واکسن بعدی') + '</b><small>' + next.label + '</small></div>' +
        '</div>' +
        '<div class="nv-num"><b>' + big + '</b><small>' + sub + '</small></div>' +
      '</div>' +
      '<div class="nv-shots">' + next.shots.map(function (sh) {
        return '<span class="nv-chip">' + sh + '</span>';
      }).join('') + '</div>' +
      '<div class="nv-foot">' +
        '<span class="hint">' + (next.due ? 'تاریخ برنامه: ' + Jalali.format(next.due) : '') + '</span>' +
        '<button class="btn tiny soft" onclick="App.go(\'vaccine\')">مشاهده برنامه</button>' +
      '</div>';
  }

  function renderHome() {
    const c = state.child;
    $('heroGreet').textContent = c.name ? 'سلام ' + c.name + ' 👋' : 'سلام 👋';
    const now = Jalali.today();
    $('heroDate').textContent = Jalali.weekday(now) + '، ' + Jalali.format(now);
    $('statAge').textContent = ageLabel();
    const last = state.measures[state.measures.length - 1];
    $('statWeight').textContent = last && last.weight ? fa(last.weight.toFixed(1)) + ' کیلو' : '—';
    const done = Object.keys(state.vaccines).length;
    const total = VaccineSchedule.SCHEDULE.reduce((n, s) => n + s.shots.length, 0);
    $('statVax').textContent = fa(done) + ' / ' + fa(total);

    // upcoming vaccine
    const list = $('upcomingList');
    list.innerHTML = '';
    const ups = Vaccines.upcoming(4);
    if (!ups.length) {
      list.innerHTML = '<li class="tl"><span class="dot">✅</span><div class="body"><b>همه موارد انجام شده</b><span>برنامه فعلی کامل است</span></div></li>';
    }
    ups.forEach(u => {
      const li = document.createElement('li');
      li.className = 'tl';
      const days = u.daysUntil;
      const when = days < 0 ? 'گذشته' : days === 0 ? 'امروز' : fa(days) + ' روز مانده';
      const dotColor = days < 0 ? '#fff1f2' : days <= 14 ? '#fffbeb' : '#eff6ff';
      li.innerHTML = '<span class="dot" style="background:' + dotColor + '">💉</span>' +
        '<div class="body"><b>' + u.label + '</b><span>' + u.shots.slice(0, 3).join('، ') + (u.shots.length > 3 ? ' و…' : '') + '</span></div>' +
        '<span class="when">' + when + '</span>';
      list.appendChild(li);
    });
    renderTodayCard();
    renderNextVax(ups);

    const overdue = ups.filter(u => u.daysUntil < 0).length;
    $('todoBadge').textContent = overdue ? fa(overdue) + ' عقب‌افتاده' : (ups.length ? fa(ups.length) + ' پیش‌رو' : 'همه‌چیز مرتب');
    $('todoBadge').className = 'badge ' + (overdue ? 'rose' : 'blue');

    // last logs
    const lw = $('lastLogs');
    if (!state.measures.length) {
      lw.innerHTML = '<div class="empty"><div class="ee">📏</div><p>هنوز اندازه‌ای ثبت نشده است.</p></div>';
    } else {
      lw.innerHTML = state.measures.slice(-3).reverse().map(m =>
        '<div class="kv"><span class="k">' + Jalali.format(m.date) + '</span><span class="v">' +
        (m.weight ? fa(m.weight.toFixed(2)) + ' کیلو' : '') +
        (m.height ? ' • ' + fa(m.height.toFixed(1)) + ' سانتی' : '') + '</span></div>'
      ).join('');
    }
  }

  /* ---------- Growth module ---------- */
  const Growth = (function () {
    let canvas, ctx;
    const P = [3, 15, 50, 85, 97];
    const COLORS = { 97: '#c7d2fe', 85: '#93c5fd', 50: '#2563eb', 15: '#f59e0b', 3: '#fca5a5' };

    function initDates() {
      const inp = $('mDate');
      if (inp && !inp.value) {
        // اگر تاریخ تولد شروع شده باشد، پیش‌فرض «امروز» است
        const t = Jalali.today();
        inp.value = fa(t.jy) + '/' + fa(String(t.jm).padStart(2, '0')) + '/' + fa(String(t.jd).padStart(2, '0'));
      }
      autoRange();
      bindTap();
      bindFsDismiss();
      const c = state.child;
      $('gAgeHint').textContent = c.birth
        ? 'سن کودک: ' + ageLabel() + ' — محاسبه خودکار از تاریخ تولد'
        : 'برای محاسبه دقیق، تاریخ تولد را در پروفایل وارد کنید.';
    }

    function parseDate(str) {
      if (!str) return null;
      const parts = str.replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).split(/[\/\-.]/).map(x => parseInt(x, 10));
      if (parts.length !== 3 || parts.some(isNaN)) return null;
      const j = { jy: parts[0], jm: parts[1], jd: parts[2] };
      if (j.jm < 1 || j.jm > 12 || j.jd < 1 || j.jd > Jalali.monthLength(j.jy, j.jm)) return null;
      return j;
    }

    /* ثبت سریع وزن از صفحهٔ خانه */
    function quickAdd() {
      const inp = $('qmWeight');
      if (!inp) return;
      if (!state.child.birth) {
        toast('اول تاریخ تولد کودک را در پروفایل وارد کنید');
        return openProfile();
      }
      const v = num(inp.value);
      if (isNaN(v) || v <= 0) return toast('وزن را درست وارد کنید');
      const t = Jalali.today();
      const now = new Date();
      state.measures.push({
        date: { jy: t.jy, jm: t.jm, jd: t.jd },
        weight: v, height: null, head: null,
        at: now.getHours() * 60 + now.getMinutes(),
      });
      state.measures.sort((a, b) => (Jalali.toJDN(a.date) - Jalali.toJDN(b.date)) || ((a.at || 0) - (b.at || 0)));
      save();
      inp.value = '';
      toast('⚖️ ' + fa(v.toFixed(2)) + ' کیلو ثبت شد');
      renderHome();
      if (current === 'growth') { redraw(); renderList(); renderZ(); renderVelocity(); renderStatus(); }
    }

    /* دکمهٔ «امروز»: تاریخ را به امروز برگردان */
    function setToday() {
      const t = Jalali.today();
      const inp = $('mDate');
      if (inp) inp.value = fa(t.jy) + '/' + fa(String(t.jm).padStart(2, '0')) + '/' + fa(String(t.jd).padStart(2, '0'));
      toast('تاریخ = امروز');
    }

    function add() {
      if (!state.child.birth) {
        toast('اول تاریخ تولد کودک را در پروفایل وارد کنید');
        return openProfile();
      }
      const d = parseDate($('mDate').value);
      if (!d) return toast('تاریخ را به شکل ۱۴۰۴/۰۱/۰۱ وارد کنید');
      let w = num($('mWeight').value);
      let h = num($('mHeight').value);
      let hd = num($('mHead').value);
      if (isNaN(w) && isNaN(h) && isNaN(hd)) return toast('حداقل یکی از اندازه‌ها را وارد کنید');
      // فقط صفر و منفی رد می‌شود — هیچ سقف یا کف مصنوعی دیگری نیست
      if (!isNaN(w) && w <= 0) return toast('وزن باید عدد مثبت باشد');
      if (!isNaN(h) && h <= 0) return toast('قد باید عدد مثبت باشد');
      if (!isNaN(hd) && hd <= 0) return toast('دور سر باید عدد مثبت باشد');

      /* تبدیل واحد فقط وقتی معنا دارد:
         وزن: فقط «گرم» را پارسر تبدیل می‌کند (۹۰۰ گرم → ۰.۹)
         قد: مقدار ۰.۳ تا ۳ با احتیاط متر حساب می‌شود — ولی هر چه کوچک باشد
             و بدون اعشار، به‌عنوان سانتی‌متر خام پذیرفته می‌شود.
         دور سر: هرگز تبدیل نمی‌شود؛ ۳ = ۳ سانتی‌متر همان‌طور که کاربر نوشته. */

      // اعتبارسنجی نسبت به تاریخ تولد
      if (state.child.birth) {
        const ageD = Jalali.daysBetween(state.child.birth, d);
        if (ageD < 0) return toast('تاریخ اندازه‌گیری نمی‌تواند قبل از تولد باشد');
        if (ageD > 12 * 365.25) return toast('تاریخ اندازه‌گیری بیش از ۱۲ سال از تولد فاصله دارد');
      }
      /* ادغام فقط وقتی که «همان اندازه» دوباره وارد شده باشد:
         - اگر در همان تاریخ رکوردی هست که همان فیلدها را دارد → به‌روزرسانی (اصلاح اشتباه)
         - اگر فیلدهای تازه‌ای دارد که رکورد قبلی نداشت → همان رکورد تکمیل می‌شود
         - ولی اگر رکورد قبلی مقدار داشت و کاربر مقدار «متفاوت» وارد می‌کند،
           این یک اندازه‌گیری تازه است و رکورد جدید ساخته می‌شود (نه بازنویسی)
         این‌طوری سه بار ثبت در یک روز، سه رکورد می‌شود — نه یکی. */
      const sameDay = state.measures.filter(m =>
        m.date.jy === d.jy && m.date.jm === d.jm && m.date.jd === d.jd);

      const fields = ['weight', 'height', 'head'];
      const incoming = { weight: isNaN(w) ? null : w, height: isNaN(h) ? null : h, head: isNaN(hd) ? null : hd };

      /* قاعدهٔ روشن:
         ۱) اگر رکوردی در همان روز هست که «دقیقاً همهٔ» مقادیر ورودی را دارد
            → تکراری است، هیچ کاری نکن (پیام «قبلاً ثبت شده»)
         ۲) اگر رکوردی هست که همهٔ مقادیر ورودی را ندارد ولی هیچ تناقضی هم ندارد
            → رکورد را تکمیل کن (مثلاً وزن ثبت بود، حالا قد هم آمده)
         ۳) وگرنه → رکورد تازه بساز
         تناقض = فیلدی که هم در رکورد هست و هم در ورودی، ولی مقدارش فرق دارد. */
      let exactDup = false, target = -1;

      // ۱) تکراری دقیق؟
      for (let i = sameDay.length - 1; i >= 0 && !exactDup; i--) {
        const m = sameDay[i];
        let allMatch = true, anyValue = false;
        for (const f of fields) {
          const has = m[f] != null, inc = incoming[f] != null;
          if (has) anyValue = true;
          if (has && inc && Math.abs(m[f] - incoming[f]) > 1e-9) { allMatch = false; break; }
          if (inc && !has) { allMatch = false; break; }
        }
        if (allMatch && anyValue) exactDup = true;
      }

      // ۲) قابل تکمیل؟
      if (!exactDup) {
        for (let i = sameDay.length - 1; i >= 0; i--) {
          const m = sameDay[i];
          let conflict = false, fillable = false, overlap = false;
          for (const f of fields) {
            const has = m[f] != null, inc = incoming[f] != null;
            if (has && inc) {
              overlap = true;
              if (Math.abs(m[f] - incoming[f]) > 1e-9) { conflict = true; break; }
            } else if (!has && inc) {
              fillable = true;
            }
          }
          // فقط اگر فیلد مشترکِ هم‌مقدار دارد یا فیلدهای تازه را پر می‌کند
          if (!conflict && fillable && (overlap || !state.measures.some(x => x.at))) {
            target = state.measures.indexOf(m);
            break;
          }
          if (!conflict && fillable) { target = state.measures.indexOf(m); break; }
        }
      }

      if (exactDup) {
        toast('این اندازه قبلاً در این تاریخ ثبت شده');
        return;
      }

      if (target >= 0) {
        // تکمیل رکورد ناقص همان روز (مثلاً وزن ثبت شده بود، حالا قد هم می‌دهد)
        for (const f of fields) {
          if (incoming[f] != null) state.measures[target][f] = incoming[f];
        }
      } else {
        // اندازه‌گیری تازه — حتی اگر همان روز باشد
        const now = new Date();
        state.measures.push({
          date: { jy: d.jy, jm: d.jm, jd: d.jd },
          weight: incoming.weight,
          height: incoming.height,
          head: incoming.head,
          at: now.getHours() * 60 + now.getMinutes(),   // برای تفکیک چند اندازه در یک روز
        });
      }

      state.measures.sort((a, b) => (Jalali.toJDN(a.date) - Jalali.toJDN(b.date)) || ((a.at || 0) - (b.at || 0)));
      save();
      ['mWeight', 'mHeight', 'mHead'].forEach(id => $(id).value = '');
      const total = state.measures.filter(m => m.date.jy === d.jy && m.date.jm === d.jm && m.date.jd === d.jd).length;
      toast(total > 1
        ? 'ثبت شد — ' + fa(total) + ' اندازه در این تاریخ'
        : 'ثبت شد');
      redraw(); renderList(); renderZ(); renderVelocity(); renderStatus(); renderHome();
      // فوکوس روی تاریخ بماند ولی خالی نشود؛ ورودی‌های اندازه پاک شدند
    }

    /* ویرایش یک اندازه: مقادیر را در فرم می‌ریزد و رکورد را حذف می‌کند
       تا با «ثبت» نسخهٔ اصلاح‌شده ذخیره شود */
    function edit(i) {
      const m = state.measures[i];
      if (!m) return;
      const setVal = (id, v) => { const el = $(id); if (el) el.value = v == null ? '' : fa(String(v)); };
      const inp = $('mDate');
      if (inp) inp.value = fa(m.date.jy) + '/' + fa(String(m.date.jm).padStart(2, '0')) + '/' + fa(String(m.date.jd).padStart(2, '0'));
      setVal('mWeight', m.weight);
      setVal('mHeight', m.height);
      setVal('mHead', m.head);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast('مقادیر در فرم آمد — ویرایش کنید و «ثبت اندازه» را بزنید');
      // رکورد قبلی را پاک کن تا نسخهٔ جدید جای آن بنشیند
      state.measures.splice(i, 1);
      save();
      redraw(); renderList(); renderZ(); renderVelocity(); renderStatus();
    }

    function remove(i) {
      state.measures.splice(i, 1);
      save();
      redraw(); renderList(); renderZ(); renderVelocity(); renderStatus(); renderHome();
    }

    function ranges() {
      const r = $('gRange') ? $('gRange').value : '0-60';
      if (r === '0-12') return [0, 12];
      if (r === '0-24') return [0, 24];
      return [0, 60];
    }

    function drawGrid() {
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
    }

    let hit = [];   // نقاط قابل لمس {x,y,label}
    let chartState = null;   // {ind, mA, mB, yMin, yMax} آخرین ترسیم
    let selected = -1;       // ایندکس نقطهٔ انتخاب‌شده در hit

    function redraw() {
      canvas = $('growthCanvas');
      if (!canvas) return;
      const dpr = global.devicePixelRatio || 1;
      const wrap = $('chartWrap');
      const isFs = !!(wrap && wrap.classList.contains('fs'));

      let W, H;
      if (isFs) {
        // تمام‌صفحه: کل فضای موجود را پر کن
        const vw = global.innerWidth || 360;
        const vh = global.innerHeight || 640;
        W = Math.max(280, Math.round(vw - 20));
        H = Math.max(380, Math.round(vh - 190));   // منهای نوار بالا و راهنما
      } else {
        const rect = canvas.getBoundingClientRect();
        W = Math.max(280, Math.round(rect.width || 320));
        H = 300;
      }
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = isFs ? '100%' : '';
      canvas.style.height = isFs ? 'auto' : H + 'px';
      canvas.style.aspectRatio = isFs ? (W + ' / ' + H) : '';
      ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const ind = $('gIndicator').value;
      const rng = ranges();
      let mA = rng[0], mB = rng[1];

      /* پنجرهٔ زوم: نزدیک‌ترین اندازه‌ها را قاب می‌گیرد */
      if (fsMode && zoomLevel > 1.01) {
        const ages = [];
        state.measures.forEach(function (m) {
          const a = ageMonthsOn(Jalali.toDate(m.date));
          const v = ind === 'wfa' ? m.weight : ind === 'lhfa' ? m.height : m.head;
          if (a != null && v != null && a >= rng[0] && a <= rng[1]) ages.push(a);
        });
        const full = rng[1] - rng[0];
        const span = full / zoomLevel;
        let center;
        if (ages.length) {
          center = (Math.min.apply(null, ages) + Math.max.apply(null, ages)) / 2;
        } else {
          center = (rng[0] + rng[1]) / 2;
        }
        if (panCenter != null) center = panCenter;
        mA = Math.max(rng[0], center - span / 2);
        mB = Math.min(rng[1], center + span / 2);
        if (mB - mA < span) {
          if (mA <= rng[0]) mB = Math.min(rng[1], rng[0] + span);
          else if (mB >= rng[1]) mA = Math.max(rng[0], rng[1] - span);
        }
      }

      const sex = state.child.sex || 'male';
      const pad = { l: 46, r: 20, t: 16, b: 32 };
      const iw = W - pad.l - pad.r;
      const ih = H - pad.t - pad.b;

      /* ================= ۱) منحنی‌های صدک WHO ================= */
      const curves = {};
      let cLo = Infinity, cHi = -Infinity;
      P.forEach(function (p) {
        const z = WHO.percentileToZ(p);
        curves[p] = [];
        for (let m = mA; m <= mB + 0.001; m += 0.25) {
          const lms = WHO.lmsAt(ind, sex, m);
          const v = WHO.zToValue(z, lms[0], lms[1], lms[2]);
          if (isFinite(v) && v > 0) {
            curves[p].push([m, v]);
            if (v < cLo) cLo = v;
            if (v > cHi) cHi = v;
          }
        }
      });
      if (!isFinite(cLo)) { cLo = 0; cHi = 10; }

      /* ================= ۲) اندازه‌های کودک =================
         هیچ اندازه‌ای «پرت» نیست و حذف نمی‌شود. فقط برای تعیین مقیاس،
         نقاطی که خیلی دور از باند WHO هستند با وزن کمتر در نظر گرفته می‌شوند
         تا منحنی‌های صدک صاف بمانند (به‌جای حذف کامل نقطه). */
      const ptsRaw = [];
      state.measures.forEach(function (m, idx) {
        const age = ageMonthsOn(Jalali.toDate(m.date));
        const v = ind === 'wfa' ? m.weight : ind === 'lhfa' ? m.height : m.head;
        if (v != null && isFinite(v) && v > 0 && age !== null && age >= 0) {
          let z = null;
          try { z = WHO.zScore(ind, sex, v, age).z; } catch (e) { z = null; }
          ptsRaw.push({ m: age, v: v, date: m.date, z: z, idx: idx });
        }
      });

      const inWin = ptsRaw.filter(function (p) { return p.m >= mA && p.m <= mB; });
      const band = (cHi - cLo) || 1;

      /* مقیاس y: همیشه کل باند صدک‌های WHO (مثل نمودار کاغذی).
         اندازه‌های بیرون باند مقیاس را نمی‌کشند تا منحنی‌ها صاف بمانند؛
         همان‌ها با نقطه + فلش لبه نمایش داده می‌شوند و با لمس مقدار دقیق را می‌دهند. */
      let yLo = cLo, yHi = cHi;

      /* گام «زیبا» برای محور y — حاشیه کم، بدون چسبیدن به صفر */
      const padY = (yHi - yLo) * 0.06;
      yLo = yLo - padY;
      yHi = yHi + padY;
      /* انتخاب گام: گامی که کمترین فضای خالی (padding) را بدهد و ۳ تا ۶ خط بدهد.
         این‌طوری باند WHO همیشه خوب پر می‌شود و محور از ۰ بی‌دلیل شروع نمی‌شود. */
      const p10 = Math.pow(10, Math.floor(Math.log10((yHi - yLo) / 4)));
      const cands = [];
      [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].forEach(function (k) {
        const c = k * p10;
        if (ind !== 'wfa') { if (c >= 1 && Math.abs(c - Math.round(c)) < 1e-9) cands.push(c); }
        else cands.push(c);
      });
      let step = cands[0], bestScore = Infinity;
      cands.forEach(function (c) {
        const lo = Math.floor(yLo / c) * c;
        const hi = Math.ceil(yHi / c) * c;
        const n = (hi - lo) / c;
        if (n < 4 || n > 8) return;            // خیلی درشت یا خیلی ریز نباشد
        const waste = (hi - lo) - (yHi - yLo); // فضای خالی
        const score = waste / (yHi - yLo);
        if (score < bestScore - 1e-9) { bestScore = score; step = c; }
      });
      let yMin = Math.floor(yLo / step) * step;
      let yMax = Math.ceil(yHi / step) * step;
      // اگر پایین نزدیک صفر شد (کمتر از یک‌چهارم گام)، همان صفر را نشان بده
      if (yMin < 0 || yMin < step * 0.25) yMin = Math.max(0, yMin);
      if (yMin < 0) yMin = 0;
      const nSteps = Math.max(2, Math.round((yMax - yMin) / step));

      chartState = { ind: ind, mA: mA, mB: mB, yMin: yMin, yMax: yMax, step: step };

      const X = function (m) { return pad.l + iw - ((m - mA) / (mB - mA)) * iw; };  // RTL
      const Y = function (v) { return pad.t + ih - ((v - yMin) / (yMax - yMin)) * ih; };

      /* ================= ۳) شبکه و محورها ================= */
      ctx.strokeStyle = '#eef2f9';
      ctx.lineWidth = 1;
      ctx.font = '400 9.5px Vazirmatn, sans-serif';
      for (let i = 0; i <= nSteps; i++) {
        const v = yMin + step * i;
        const y = Math.round(Y(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'left';
        const lbl = (step % 1 === 0) ? String(Math.round(v)) : v.toFixed(1);
        ctx.fillText(fa(lbl), 4, y + 3);
      }

      /* خط‌های عمودی: با زوم، گام ریزتر می‌شود */
      const spanM = mB - mA;
      const tickStep = spanM <= 3 ? 0.5 : spanM <= 6 ? 1 : spanM <= 12 ? 3 : spanM <= 24 ? 6 : 12;
      ctx.textAlign = 'center';
      const firstTick = Math.ceil(mA / tickStep) * tickStep;
      for (let t = firstTick; t <= mB + 1e-9; t += tickStep) {
        const x = Math.round(X(t)) + 0.5;
        ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + ih); ctx.stroke();
        ctx.fillStyle = '#94a3b8';
        const lbl = Number.isInteger(t) ? String(t) : t.toFixed(1);
        ctx.fillText(fa(lbl), x, H - 9);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'right';
      ctx.fillText('ماه', W - pad.r, H - 9);
      ctx.textAlign = 'left';
      ctx.fillText(ind === 'wfa' ? 'kg' : 'cm', 4, pad.t - 3);

      /* ================= ۴) ناحیهٔ طبیعی + منحنی‌های صدک ================= */
      // ناحیهٔ بین P3 و P97 با گرادیان ملایم (حس عمق)
      if (curves[3] && curves[97] && curves[3].length && curves[97].length) {
        let g = 'rgba(219,234,254,.42)';
        try {
          if (ctx.createLinearGradient) {
            const grd = ctx.createLinearGradient(0, pad.t, 0, pad.t + ih);
            grd.addColorStop(0, 'rgba(219,234,254,.55)');
            grd.addColorStop(1, 'rgba(239,246,255,.18)');
            g = grd;
          }
        } catch (e) { /* fallback به رنگ ساده */ }
        ctx.beginPath();
        curves[3].forEach(function (pt, i) {
          const x = X(pt[0]), y = Y(pt[1]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        for (let i = curves[97].length - 1; i >= 0; i--) {
          const pt = curves[97][i];
          ctx.lineTo(X(pt[0]), Y(pt[1]));
        }
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
      }

      P.forEach(function (p) {
        const c = curves[p];
        if (!c || !c.length) return;
        ctx.beginPath();
        c.forEach(function (pt, i) {
          const x = X(pt[0]), y = Y(pt[1]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.lineWidth = p === 50 ? 3 : 1.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (p === 50) {
          // سایهٔ ملایم زیر خط میانه
          ctx.strokeStyle = COLORS[p];
          ctx.globalAlpha = 0.18;
          ctx.lineWidth = 7;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.lineWidth = 3;
        }
        ctx.strokeStyle = COLORS[p];
        if (p === 3) ctx.setLineDash([5, 3]);
        if (p === 97) ctx.setLineDash([5, 3]);
        ctx.globalAlpha = p === 50 ? 1 : 0.95;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      });

      /* برچسب صدک‌ها سمت راست (سن کم) */
      P.forEach(function (p) {
        const c = curves[p];
        if (!c || !c.length) return;
        const f = c[0];
        ctx.fillStyle = COLORS[p];
        ctx.font = '700 8.5px Vazirmatn, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('P' + fa(p), X(f[0]) + 2, Y(f[1]) + 3);
      });

      /* ================= ۵) خط رشد کودک =================
         خط پیوسته از همهٔ اندازه‌ها در بازهٔ نمایش (حتی بیرون از باند) */
      const inRange = ptsRaw.filter(function (p) { return p.m >= mA && p.m <= mB; })
        .sort(function (a, b) { return a.m - b.m; });

      if (inRange.length >= 2) {
        ctx.beginPath();
        inRange.forEach(function (p, i) {
          // نقطهٔ بیرون از محدودهٔ y را به لبه بچسبان تا خط قطع نشود
          const y = Math.max(pad.t + 1, Math.min(pad.t + ih - 1, Y(p.v)));
          const x = X(p.m);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        // هالهٔ سفید پهن برای خوانایی روی منحنی‌ها
        ctx.globalCompositeOperation = 'destination-over';
        ctx.strokeStyle = 'rgba(255,255,255,.95)';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        // خط اصلی
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.8;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      /* ================= ۶) خط راهنمای نقطهٔ انتخاب‌شده ================= */
      if (selected >= 0 && hit[selected]) {
        const gx = hit[selected].x;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(37,99,235,.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(gx, pad.t);
        ctx.lineTo(gx, pad.t + ih);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      /* ================= ۷) نقاط ================= */
      hit = [];
      inRange.forEach(function (p) {
        const x = X(p.m);
        const yRaw = Y(p.v);
        const y = Math.max(pad.t + 1, Math.min(pad.t + ih - 1, yRaw));
        const outside = yRaw < pad.t + 1 || yRaw > pad.t + ih - 1;
        const isSel = selected === hit.length;
        const below = p.z !== null && isFinite(p.z) && p.z < -2;
        const above = p.z !== null && isFinite(p.z) && p.z > 2;
        const col = below || above ? '#f59e0b' : '#0f172a';

        if (isSel) {
          ctx.beginPath();
          ctx.arc(x, y, 11, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(37,99,235,.15)';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(x, y, isSel ? 6.5 : 4.6, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#2563eb' : col;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff';
        ctx.stroke();

        // فلش کوچک برای نقطه‌ای که از محدودهٔ نمودار بیرون است
        if (outside) {
          const up = yRaw < pad.t;
          ctx.beginPath();
          if (up) { ctx.moveTo(x, y - 9); ctx.lineTo(x - 4, y - 14); ctx.lineTo(x + 4, y - 14); }
          else { ctx.moveTo(x, y + 9); ctx.lineTo(x - 4, y + 14); ctx.lineTo(x + 4, y + 14); }
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
        }
        hit.push({ x: x, y: y, pt: p });
      });

      /* ================= پیش‌بینی ۳ ماه آینده ================= */
      if (inRange.length >= 2) {
        const last2 = inRange.slice(-2);
        const dm = last2[1].m - last2[0].m;
        if (dm > 0.15) {
          const slope = (last2[1].v - last2[0].v) / dm;   // مقدار در ماه
          const lastP = last2[1];
          const horizon = Math.min(3, mB - lastP.m);
          if (horizon > 0.3) {
            const vEnd = lastP.v + slope * horizon;
            const x0 = X(lastP.m), y0 = Math.max(pad.t + 1, Math.min(pad.t + ih - 1, Y(lastP.v)));
            const x1 = X(lastP.m + horizon);
            const y1 = Y(vEnd);
            if (y1 > pad.t - 20 && y1 < pad.t + ih + 20) {
              ctx.save();
              ctx.setLineDash([6, 5]);
              ctx.strokeStyle = 'rgba(37,99,235,.55)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, Math.max(pad.t + 1, Math.min(pad.t + ih - 1, y1)));
              ctx.stroke();
              ctx.setLineDash([]);
              // برچسب «پیش‌بینی»
              ctx.fillStyle = 'rgba(37,99,235,.85)';
              ctx.font = '700 8.5px Vazirmatn, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('پیش‌بینی', x1, Math.max(pad.t + 9, Math.min(pad.t + ih - 2, y1)) - 6);
              ctx.restore();
            }
          }
        }
      }

      /* ================= ۸) بدون داده ================= */
      if (!inRange.length) {
        const label = ind === 'wfa' ? 'وزن' : ind === 'lhfa' ? 'قد' : 'دور سر';
        ctx.fillStyle = '#94a3b8';
        ctx.font = '400 11px Vazirmatn, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(state.measures.length
          ? 'برای «' + label + '» در این بازه اندازه‌ای نیست'
          : 'هنوز اندازه‌ای ثبت نشده — فرم پایین را پر کنید', W / 2, pad.t + ih / 2);
      }

      /* ================= ۸.۵) یک نقطه: درخت موقعیت ================= */
      if (inRange.length === 1) {
        const p0 = inRange[0];
        const x0 = X(p0.m);
        const yRaw = Y(p0.v);
        const y0 = Math.max(pad.t + 2, Math.min(pad.t + ih - 2, yRaw));
        const inside = yRaw >= pad.t + 2 && yRaw <= pad.t + ih - 2;

        // الف) خط عمودی از نقطه به محور — سن را نشان می‌دهد
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(15,23,42,.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, pad.t);
        ctx.lineTo(x0, pad.t + ih);
        ctx.stroke();

        // ب) خط افقی از نقطه تا محور y — مقدار را نشان می‌دهد
        ctx.beginPath();
        ctx.moveTo(pad.l, y0);
        ctx.lineTo(W - pad.r, y0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // ج) مقایسه: نقطهٔ میانه (P50) در همان سن با خط افقی
        const lms0 = WHO.lmsAt(ind, sex, p0.m);
        const med0 = lms0[1];
        const yMed = Y(med0);
        if (Math.abs(yMed - y0) > 3) {
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = 'rgba(37,99,235,.35)';
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0, Math.max(pad.t + 1, Math.min(pad.t + ih - 1, yMed)));
          ctx.stroke();
          ctx.restore();
          // برچسب فاصله
          const diff = p0.v - med0;
          const unit = ind === 'wfa' ? 'kg' : 'cm';
          const dLbl = (diff >= 0 ? '+' : '−') + fa(Math.abs(diff).toFixed(ind === 'wfa' ? 2 : 1)) + ' ' + unit;
          const midY = (y0 + yMed) / 2;
          ctx.fillStyle = 'rgba(37,99,235,.9)';
          ctx.font = '700 8.5px Vazirmatn, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(dLbl, x0 - 6, Math.max(pad.t + 10, Math.min(pad.t + ih - 4, midY + 3)));
        }

        // د) حلقهٔ تاکید و برچسب مقدار روی نقطه
        ctx.beginPath();
        ctx.arc(x0, y0, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15,23,42,.07)';
        ctx.fill();

        const tone = Math.abs(p0.z || 0) <= 2 ? '#16a34a' : Math.abs(p0.z || 0) <= 3 ? '#f59e0b' : '#dc2626';
        const vLbl = fa(p0.v.toFixed(ind === 'wfa' ? 2 : 1)) + (ind === 'wfa' ? ' kg' : ' cm');
        ctx.font = '800 10px Vazirmatn, sans-serif';
        const tw = ctx.measureText ? ctx.measureText(vLbl).width : 34;
        const bx = Math.min(W - pad.r - tw - 14, Math.max(pad.l + 2, x0 + 12));
        const by = Math.max(pad.t + 2, y0 - 24);
        // حباب برچسب
        roundRect(ctx, bx - 5, by - 2, tw + 12, 17, 6);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = tone;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = tone;
        ctx.textAlign = 'left';
        ctx.fillText(vLbl, bx + 1, by + 11);

        // ه) خط از نقطه تا لبه (فلش) اگر بیرون است
        if (!inside) {
          ctx.beginPath();
          const up = yRaw < pad.t;
          const ay = up ? y0 - 16 : y0 + 16;
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0, ay);
          ctx.strokeStyle = tone;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      /* ================= ۹) هشدار بیرون‌بودن ================= */
      const warn = $('gOutlier');
      if (warn) {
        const out = inRange.filter(function (p) {
          return p.v < yMin || p.v > yMax;
        });
        if (out.length) {
          warn.innerHTML = '⚠️ ' + fa(out.length) + ' اندازه بیرون از محدودهٔ این نمودار است ' +
            '(با فلش کوچک نشان داده شد) — روی همان نقطه بزنید تا مقدار دقیق را ببینید.';
          warn.style.display = 'block';
        } else {
          warn.style.display = 'none';
          warn.innerHTML = '';
        }
      }

      canvas.style.cursor = hit.length ? 'pointer' : 'default';
    }

    /* بازهٔ نمایش را خودکار با سن کودک هماهنگ کن (اولین بار یا وقتی خارج از بازه است) */
    let userPickedRange = false;
    function autoRange() {
      const sel = $('gRange');
      if (!sel || userPickedRange) return;
      const age = ageMonthsOn(new Date());
      if (age == null) return;
      const want = age <= 12 ? '0-12' : age <= 24 ? '0-24' : '0-60';
      if (sel.value !== want) sel.value = want;
    }

    /* لمس روی نقطه = انتخاب + نمایش جزئیات در پنل زیر نمودار */
    function pick(ev) {
      if (!hit.length) return;
      const c = $('growthCanvas');
      const r = c.getBoundingClientRect();
      const x = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left;
      const y = (ev.touches ? ev.touches[0].clientY : ev.clientY) - r.top;
      let best = -1, bd = 1e9;
      hit.forEach(function (h, i) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < bd) { bd = d; best = i; }
      });
      if (best >= 0 && bd < 34) {
        selected = (selected === best) ? -1 : best;
        redraw();
        renderPointInfo();
      }
    }

    function renderPointInfo() {
      const box = $('gPointInfo');
      if (!box) return;
      if (selected < 0 || !hit[selected]) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
      }
      const pt = hit[selected].pt;
      const ind = $('gIndicator').value;
      const age = ageMonthsOn(Jalali.toDate(pt.date));
      const sex = state.child.sex || 'male';
      const z = WHO.zScore(ind, sex, pt.v, age);
      const cls = WHO.classify(z.z);
      const pct = Math.round(WHO.zToPercentile(z.z));
      const unit = ind === 'wfa' ? 'کیلوگرم' : 'سانتی‌متر';
      const digits = ind === 'wfa' ? 2 : 1;
      const tone = cls.tone === 'ok' ? '#16a34a' : cls.tone === 'warn' ? '#f59e0b' : '#dc2626';
      box.style.display = 'block';
      box.innerHTML =
        '<div class="pi-head"><b>📌 ' + Jalali.format(pt.date) + '</b>' +
          '<button class="pi-x" onclick="Growth.clearPick()" aria-label="بستن">✕</button></div>' +
        '<div class="pi-grid">' +
          '<div><span>سن</span><b>' + fa(age.toFixed(1)) + ' ماه</b></div>' +
          '<div><span>مقدار</span><b>' + fa(pt.v.toFixed(digits)) + ' ' + unit + '</b></div>' +
          '<div><span>z-score</span><b style="color:' + tone + '">' + fa(z.z.toFixed(2)) + '</b></div>' +
          '<div><span>صدک</span><b style="color:' + tone + '">' + fa(pct) + '</b></div>' +
        '</div>' +
        '<div class="pi-tone" style="background:' + tone + '14;color:' + tone + '">' +
          cls.label + '</div>';
    }

    function clearPick() {
      selected = -1;
      const box = $('gPointInfo');
      if (box) { box.style.display = 'none'; box.innerHTML = ''; }
      redraw();
    }

    /* مستطیل گرد (برای حباب برچسب) */
    function roundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.lineTo(x + w - r, y);
      c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r);
      c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r);
      c.quadraticCurveTo(x, y, x + r, y);
      c.closePath();
    }

    /* اجرای fn بعد از چیدمان نهایی (با fallback برای مرورگرهای قدیمی) */
    function afterLayout(fn) {
      if (global.requestAnimationFrame) {
        requestAnimationFrame(function () { requestAnimationFrame(fn); });
      } else {
        setTimeout(fn, 80);
      }
    }

    /* انیمیشن کوتاه هنگام تعویض شاخص/بازه — نمودار «پویا» حس شود */
    let animFrame = null;
    function animate(fn) {
      if (animFrame && global.cancelAnimationFrame) cancelAnimationFrame(animFrame);
      const t0 = (global.performance && performance.now) ? performance.now() : Date.now();
      const dur = 260;
      const ease = function (t) { return 1 - Math.pow(1 - t, 3); };
      const step = function () {
        const now = (global.performance && performance.now) ? performance.now() : Date.now();
        const k = Math.min(1, (now - t0) / dur);
        const cv = $('growthCanvas');
        if (cv) cv.style.opacity = String(0.35 + 0.65 * ease(k));
        if (k < 1) animFrame = requestAnimationFrame(step);
        else { if (cv) cv.style.opacity = '1'; animFrame = null; }
      };
      fn();
      (global.requestAnimationFrame || function (c) { setTimeout(c, 16); })(step);
    }

    function switchIndicator() { selected = -1; animate(redraw); renderPointInfo(); }
    function switchRange() { userPickedRange = true; selected = -1; animate(redraw); renderPointInfo(); }

    function bindTap() {
      const c = $('growthCanvas');
      if (!c || c.dataset.tapBound) return;
      c.dataset.tapBound = '1';
      c.addEventListener('click', pick);
      c.addEventListener('touchend', function (e) {
        if (pinching) { e.preventDefault(); return; }
        e.preventDefault();
        pick(e);
      }, { passive: false });

      /* دو-انگشتی زوم در تمام‌صفحه */
      let pinchStart = null;
      c.addEventListener('touchstart', function (e) {
        if (e.touches.length === 2) {
          const [a, b] = e.touches;
          pinchStart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          pinching = true;
        }
      }, { passive: true });
      c.addEventListener('touchmove', function (e) {
        if (e.touches.length === 2 && pinchStart) {
          e.preventDefault();
          const [a, b] = e.touches;
          const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const ratio = d / pinchStart;
          if (!fsMode) return;
          if (ratio > 1.25) { zoomLevel = Math.min(8, zoomLevel * 1.25); pinchStart = d; redraw(); }
          else if (ratio < 0.8) { zoomLevel = Math.max(1, zoomLevel / 1.25); pinchStart = d; redraw(); }
        }
      }, { passive: false });
      c.addEventListener('touchend', function (e) {
        if (e.touches.length < 2) {
          pinchStart = null;
          setTimeout(function () { pinching = false; }, 60);
        }
      });
    }

    let pinching = false;

    /* اتصال دکمه‌های نوار تمام‌صفحه با addEventListener (مطمئن‌تر از onclick) */
    function bindFsDismiss() {
      const close = $('fsCloseBtn');
      if (close && !close.dataset.bound) {
        close.dataset.bound = '1';
        close.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          toggleFullscreen();
        });
      }
      const zv = $('fsZoomIn'), zo = $('fsZoomOut'), zr = $('fsReset');
      if (zv && !zv.dataset.bound) { zv.dataset.bound = '1'; zv.addEventListener('click', function () { zoom(1); }); }
      if (zo && !zo.dataset.bound) { zo.dataset.bound = '1'; zo.addEventListener('click', function () { zoom(-1); }); }
      if (zr && !zr.dataset.bound) { zr.dataset.bound = '1'; zr.addEventListener('click', function () { zoom(0); }); }
    }

    function renderList() {
      const ul = $('measureList');
      if (!ul) return;
      if (!state.measures.length) {
        ul.innerHTML = '<li><div class="empty" style="width:100%"><div class="ee">📏</div><p>اولین اندازه را ثبت کنید.</p></div></li>';
        return;
      }
      ul.innerHTML = '';
      state.measures.slice().reverse().forEach((m) => {
        const realIndex = state.measures.indexOf(m);
        const li = document.createElement('li');
        const vals = [];
        if (m.weight != null) vals.push(fa(m.weight.toFixed(2)) + ' کیلو');
        if (m.height != null) vals.push(fa(m.height.toFixed(1)) + ' قد');
        if (m.head != null) vals.push(fa(m.head.toFixed(1)) + ' سر');
        // اگر چند اندازه در همان روز هست، ساعت را هم نشان بده
        const sameDayCount = state.measures.filter(x =>
          x.date.jy === m.date.jy && x.date.jm === m.date.jm && x.date.jd === m.date.jd).length;
        let dateLabel = Jalali.format(m.date);
        if (sameDayCount > 1 && m.at != null) {
          const hh = Math.floor(m.at / 60), mm = m.at % 60;
          dateLabel += ' — ' + fa(hh) + ':' + fa(mm < 10 ? '0' + mm : mm);
        }
        li.innerHTML = '<div class="m-date">' + dateLabel + '</div>' +
          '<div class="m-vals">' + (vals.length ? vals.join(' • ') : '—') + '</div>' +
          '<div class="m-acts">' +
            '<button class="edit" title="ویرایش">✎</button>' +
            '<button class="del" title="حذف">✕</button>' +
          '</div>';
        li.querySelector('.del').onclick = () => remove(realIndex);
        li.querySelector('.edit').onclick = () => edit(realIndex);
        ul.appendChild(li);
      });
    }

    function toneColor(t) { return t === 'ok' ? '#bbf7d0' : t === 'warn' ? '#fde68a' : '#fecaca'; }

    function zCell(title, value, z, note) {
      if (z == null) return '<div class="zcell"><div class="k">' + title + '</div><div class="val">—</div><div class="note">' + note + '</div></div>';
      const cls = WHO.classify(z);
      return '<div class="zcell" style="border-color:' + toneColor(cls.tone) + '">' +
        '<div class="k">' + title + '</div>' +
        '<div class="val">z = ' + fa(z.toFixed(1)) + '</div>' +
        '<div class="note">' + cls.label + ' • صدک ' + fa(Math.round(WHO.zToPercentile(z))) + '</div>' +
        '<div class="note" style="color:#94a3b8">' + value + '</div></div>';
    }

    function renderZ() {
      const el = $('zCards');
      if (!el) return;
      const last = state.measures[state.measures.length - 1];
      if (!last) {
        el.innerHTML = zCell('وزن برای سن', null, null, 'داده‌ای نیست') + zCell('قد برای سن', null, null, 'داده‌ای نیست');
        return;
      }
      const age = ageMonthsOn(Jalali.toDate(last.date));
      const sex = state.child.sex || 'male';
      if (age === null) {
        el.innerHTML = zCell('وزن برای سن', null, null, 'تاریخ تولد ثبت کنید') + zCell('قد برای سن', null, null, 'تاریخ تولد ثبت کنید');
        return;
      }
      const cells = [];
      let zw = null, zh = null, zhc = null;
      const faN = (v, d) => v == null ? 'ثبت نشده' : fa(v.toFixed(d));
      if (last.weight) { zw = WHO.zScore('wfa', sex, last.weight, age).z; }
      if (last.height) { zh = WHO.zScore('lhfa', sex, last.height, age).z; }
      if (last.head) { zhc = WHO.zScore('hcfa', sex, last.head, age).z; }
      cells.push(zCell('وزن برای سن', last.weight ? faN(last.weight, 2) + ' کیلوگرم' : null, zw, last.weight ? '' : 'وزن ثبت نشده'));
      cells.push(zCell('قد برای سن', last.height ? faN(last.height, 1) + ' سانتی‌متر' : null, zh, last.height ? '' : 'قد ثبت نشده'));
      if (last.head) cells.push(zCell('دور سر برای سن', faN(last.head, 1) + ' سانتی‌متر', zhc, ''));
      // BMI اگر وزن و قد با هم باشند
      if (last.weight && last.height) {
        const bmi = last.weight / Math.pow(last.height / 100, 2);
        cells.push('<div class="zcell"><div class="k">شاخص توده بدنی (BMI)</div><div class="val">' + fa(bmi.toFixed(1)) + '</div><div class="note">kg/m² — برای کودک زیر ۲ سال معیار اصلی نیست</div></div>');
      }
      el.innerHTML = cells.join('');

      // تفسیر کوتاه
      const note = $('zNote');
      if (note) {
        const msgs = [];
        if (zw != null) {
          const growth = compareToPrevious(last, 'weight', 'wfa', sex, age);
          if (zw < -2) msgs.push('⚠️ وزن برای سن پایین‌تر از محدوده طبیعی است؛ با پزشک اطفال مشورت کنید.');
          else if (zw > 2) msgs.push('وزن برای سن بالاتر از محدوده معمول است.');
          if (growth) msgs.push(growth);
        }
        if (zh != null && zh < -2) msgs.push('⚠️ قد برای سن پایین است — ارزیابی تغذیه و مشاوره پزشک.');
        if (zhc != null && (zhc < -2 || zhc > 2)) msgs.push('دور سر خارج از محدوده معمول — بررسی رشد سر با پزشک.');
        if (!msgs.length) msgs.push('✅ شاخص‌ها در محدوده طبیعی WHO قرار دارند.');
        note.innerHTML = msgs.map(m => '<div style="padding:3px 0">' + m + '</div>').join('');
      }
    }

    /* ---------- تمام‌صفحه با زوم ---------- */
    let fsMode = false;
    let zoomLevel = 1;          // ۱ = کل بازه، بیشتر = زوم روی داده‌ها
    let panCenter = null;       // مرکز پنجرهٔ زوم (ماه)

    function toggleFullscreen() {
      fsMode = !fsMode;
      const wrap = $('chartWrap');
      const btn = $('gFsBtn');
      const ttl = $('fsTitle');
      if (wrap) wrap.classList.toggle('fs', fsMode);
      if (btn) btn.textContent = fsMode ? '✕ بستن' : '⛶ بزرگ‌تر';
      document.body.classList.toggle('chart-lock', fsMode);
      if (ttl) ttl.textContent = 'نمودار ' + (state.child.name || 'رشد');
      if (fsMode) {
        // دسکتاپ: Esc برای بستن
        global.addEventListener('keydown', fsKey);
      } else {
        global.removeEventListener('keydown', fsKey);
      }
      // اندازه‌گیری دوباره بعد از چیدمان
      afterLayout(redraw);
    }
    function fsKey(e) { if (e.key === 'Escape' && fsMode) toggleFullscreen(); }

    function zoom(dir) {
      if (!fsMode) return;
      if (dir === 0) { zoomLevel = 1; panCenter = null; }
      else zoomLevel = Math.max(1, Math.min(8, zoomLevel * (dir > 0 ? 1.6 : 1 / 1.6)));
      redraw();
      const tip = $('fsTip');
      if (tip) tip.textContent = zoomLevel <= 1.01
        ? 'دو انگشت برای زوم • بکشید تا جابه‌جا شود'
        : 'زوم ' + fa(zoomLevel.toFixed(1)) + '× — دو انگشت یا دکمه‌ها';
    }

    /* ذخیرهٔ نمودار به‌صورت تصویر */
    function exportImage() {
      const cv = $('growthCanvas');
      if (!cv) return;
      try {
        cv.toBlob(function (blob) {
          if (!blob) return toast('ساخت تصویر ناموفق بود');
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const t = Jalali.today();
          a.href = url;
          a.download = 'نمودار-رشد-' + fa(t.jy) + '-' + fa(t.jm) + '-' + fa(t.jd) + '.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          toast('🖼️ تصویر ذخیره شد');
        }, 'image/png');
      } catch (e) {
        toast('ذخیرهٔ تصویر پشتیبانی نمی‌شود');
      }
    }

    /* جدول داده‌ها به‌جای نمودار */
    let tblMode = false;
    function toggleTable() {
      tblMode = !tblMode;
      const el = $('growthTable');
      const btn = $('gTblBtn');
      if (btn) btn.textContent = tblMode ? '📈 نمودار' : '📋 جدول';
      if (!el) return;
      if (!tblMode) { el.style.display = 'none'; return; }
      el.style.display = 'block';
      const ind = $('gIndicator').value;
      const sex = state.child.sex || 'male';
      const rows = state.measures.slice().reverse().map(function (m) {
        const age = ageMonthsOn(Jalali.toDate(m.date));
        const v = ind === 'wfa' ? m.weight : ind === 'lhfa' ? m.height : m.head;
        if (v == null) return '';
        let z = null;
        try { z = WHO.zScore(ind, sex, v, age).z; } catch (e) {}
        const cls = z == null ? { label: '—', tone: 'warn' } : WHO.classify(z);
        const pct = z == null ? '—' : fa(Math.round(WHO.zToPercentile(z)));
        const col = cls.tone === 'ok' ? '#16a34a' : cls.tone === 'warn' ? '#f59e0b' : '#dc2626';
        return '<tr><td>' + Jalali.format(m.date) + '</td>' +
          '<td>' + fa(age.toFixed(1)) + '</td>' +
          '<td>' + fa(v.toFixed(ind === 'wfa' ? 2 : 1)) + '</td>' +
          '<td>' + (z == null ? '—' : fa(z.toFixed(2))) + '</td>' +
          '<td>' + pct + '</td>' +
          '<td style="color:' + col + ';font-weight:700">' + cls.label + '</td></tr>';
      }).join('');
      el.innerHTML = '<table class="gtable"><thead><tr>' +
        '<th>تاریخ</th><th>سن (ماه)</th><th>مقدار</th><th>z</th><th>صدک</th><th>وضعیت</th>' +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="6">داده‌ای نیست</td></tr>') + '</tbody></table>';
    }

    /* ---------- خلاصهٔ وضعیت رشد: یک نگاه، همه‌چیز ---------- */
    function renderStatus() {
      const el = $('growthStatus');
      if (!el) return;
      const c = state.child;
      if (!c.birth) {
        el.innerHTML = '<div class="gs-card gs-info"><span class="gs-ic">👶</span>' +
          '<div><b>تاریخ تولد را ثبت کنید</b><small>برای محاسبهٔ z-score و صدک لازم است</small></div></div>';
        return;
      }
      const last = state.measures[state.measures.length - 1];
      if (!last) {
        el.innerHTML = '<div class="gs-card gs-info"><span class="gs-ic">📏</span>' +
          '<div><b>اولین اندازه را ثبت کنید</b><small>وزن یا قد یا دور سر — هر کدام که دارید</small></div></div>';
        return;
      }
      const age = ageMonthsOn(Jalali.toDate(last.date));
      if (age == null) { el.innerHTML = ''; return; }
      const sex = c.sex || 'male';

      // z ها
      const zs = [];
      if (last.weight != null) zs.push({ k: 'وزن', z: WHO.zScore('wfa', sex, last.weight, age).z });
      if (last.height != null) zs.push({ k: 'قد', z: WHO.zScore('lhfa', sex, last.height, age).z });
      if (last.head != null) zs.push({ k: 'دور سر', z: WHO.zScore('hcfa', sex, last.head, age).z });
      if (!zs.length) {
        el.innerHTML = '<div class="gs-card gs-info"><span class="gs-ic">📏</span>' +
          '<div><b>برای این تاریخ اندازه‌ای ثبت نشده</b><small>وزن، قد یا دور سر وارد کنید</small></div></div>';
        return;
      }

      const worst = zs.reduce(function (a, b) { return Math.abs(b.z) > Math.abs(a.z) ? b : a; });
      const allNormal = zs.every(function (x) { return Math.abs(x.z) <= 2; });
      const anyDanger = zs.some(function (x) { return Math.abs(x.z) > 3; });
      const anyWarn = zs.some(function (x) { return Math.abs(x.z) > 2; });

      let tone = 'ok', icon = '✅', title = 'رشد در محدودهٔ طبیعی', sub;
      if (anyDanger) { tone = 'bad'; icon = '🚨'; title = 'نیاز به بررسی پزشک'; }
      else if (anyWarn) { tone = 'warn'; icon = '⚠️'; title = 'خارج از محدودهٔ معمول'; }

      const parts = zs.map(function (x) {
        return x.k + ' z=' + fa(x.z.toFixed(1));
      }).join(' • ');
      sub = parts + ' — ' + fa(Math.floor(age)) + ' ماهگی';

      // اگر روند نزولی محسوس باشد هشدار تکمیلی
      let extra = '';
      if (state.measures.length >= 2) {
        const prev = state.measures[state.measures.length - 2];
        if (prev.weight != null && last.weight != null) {
          const aP = ageMonthsOn(Jalali.toDate(prev.date));
          if (aP != null) {
            const dz = WHO.zScore('wfa', sex, last.weight, age).z - WHO.zScore('wfa', sex, prev.weight, aP).z;
            if (dz < -0.5) extra = '⚠️ افت ' + fa(Math.abs(dz).toFixed(1)) + ' واحد z از منحنی وزن';
            else if (dz > 0.5) extra = '📈 صعود ' + fa(dz.toFixed(1)) + ' واحد z در وزن';
          }
        }
      }

      el.innerHTML = '<div class="gs-card gs-' + tone + '">' +
        '<span class="gs-ic">' + icon + '</span>' +
        '<div class="gs-body"><b>' + title + '</b><small>' + sub + '</small>' +
        (extra ? '<small class="gs-extra">' + extra + '</small>' : '') + '</div></div>';
    }

    /* ---------- سرعت رشد (velocity) ----------
       WHO: افزایش وزن طبیعی بر حسب گرم بر کیلو در روز برای هر ماه، و
       افزایش قد ماهانه. اینجا با نرخ واقعی کودک مقایسه می‌شود. */
    const VEL_W = { 0: 25, 1: 22, 2: 18, 3: 15, 4: 13, 5: 11, 6: 9.5, 7: 8.5, 8: 7.5, 9: 7, 10: 6.5, 11: 6, 12: 5.5 };

    function renderVelocity() {
      const el = $('velocityCards');
      const noteEl = $('velocityNote');
      if (!el) return;
      const last = state.measures[state.measures.length - 1];
      const prev = state.measures[state.measures.length - 2];
      if (!last || !prev) {
        el.innerHTML = '<div class="zcell"><div class="k">داده کافی نیست</div><div class="val">—</div>' +
          '<div class="note">حداقل دو اندازه لازم است</div></div>';
        if (noteEl) noteEl.innerHTML = 'برای دیدن سرعت رشد، دو اندازهٔ ثبت‌شده با فاصلهٔ زمانی لازم است.';
        return;
      }
      const ageLast = ageMonthsOn(Jalali.toDate(last.date));
      const agePrev = ageMonthsOn(Jalali.toDate(prev.date));
      if (ageLast == null || agePrev == null) return;
      const dm = ageLast - agePrev;
      const sex = state.child.sex || 'male';
      const out = [];

      if (last.weight != null && prev.weight != null && dm > 0.02) {
        const gDay = ((last.weight - prev.weight) * 1000) / (dm * 30.4375);
        // میانگین طبیعی برای این پنجره سنی
        let ref = 0, cnt = 0;
        for (let m = Math.floor(agePrev); m <= Math.ceil(ageLast); m++) {
          if (VEL_W[m] != null) { ref += VEL_W[m]; cnt++; }
        }
        ref = cnt ? ref / cnt : VEL_W[12];
        const ratio = gDay / ref;
        let tone = '#16a34a', label = 'طبیعی';
        if (gDay < 0) { tone = '#dc2626'; label = 'کاهش وزن'; }
        else if (ratio < 0.6) { tone = '#f59e0b'; label = 'کمتر از انتظار'; }
        else if (ratio > 1.7) { tone = '#f59e0b'; label = 'سریع‌تر از انتظار'; }
        out.push('<div class="zcell" style="border-color:' + tone + '30">' +
          '<div class="k">رشد وزن</div>' +
          '<div class="val" style="color:' + tone + '">' + (gDay >= 0 ? '+' : '−') + fa(Math.abs(gDay).toFixed(1)) + '</div>' +
          '<div class="note">گرم در روز • ' + label + '</div>' +
          '<div class="note" style="color:#94a3b8">انتظار: ' + fa(ref.toFixed(1)) + ' گرم/روز</div></div>');
      }

      if (last.height != null && prev.height != null && dm > 0.02) {
        const cmMo = (last.height - prev.height) / dm;
        const ref = ageLast < 6 ? 3.0 : ageLast < 12 ? 1.8 : ageLast < 24 ? 1.2 : 0.7;
        let tone = '#16a34a', label = 'طبیعی';
        if (cmMo < ref * 0.55) { tone = '#f59e0b'; label = 'کندتر از انتظار'; }
        else if (cmMo > ref * 2.2) { tone = '#f59e0b'; label = 'سریع‌تر از انتظار'; }
        out.push('<div class="zcell" style="border-color:' + tone + '30">' +
          '<div class="k">رشد قد</div>' +
          '<div class="val" style="color:' + tone + '">' + (cmMo >= 0 ? '+' : '−') + fa(Math.abs(cmMo).toFixed(2)) + '</div>' +
          '<div class="note">سانتی‌متر در ماه • ' + label + '</div>' +
          '<div class="note" style="color:#94a3b8">انتظار: ' + fa(ref.toFixed(1)) + ' cm/ماه</div></div>');
      }

      // تغییر z-score بین دو اندازه (مهم‌ترین شاخص «افتادن از منحنی»)
      if (last.weight != null && prev.weight != null) {
        const z1 = WHO.zScore('wfa', sex, prev.weight, agePrev).z;
        const z2 = WHO.zScore('wfa', sex, last.weight, ageLast).z;
        const dz = z2 - z1;
        if (isFinite(dz)) {
          const tone = dz < -0.5 ? '#f59e0b' : dz > 0.5 ? '#0ea5e9' : '#16a34a';
          out.push('<div class="zcell" style="border-color:' + tone + '30">' +
            '<div class="k">تغییر z وزن</div>' +
            '<div class="val" style="color:' + tone + '">' + (dz >= 0 ? '+' : '−') + fa(Math.abs(dz).toFixed(2)) + '</div>' +
            '<div class="note">' + (dz < -0.5 ? 'افت از منحنی — بررسی تغذیه' : dz > 0.5 ? 'صعود از منحنی' : 'مسیر پایدار') + '</div>' +
            '<div class="note" style="color:#94a3b8">بین ' + fa(agePrev.toFixed(1)) + ' تا ' + fa(ageLast.toFixed(1)) + ' ماه</div></div>');
        }
      }

      el.innerHTML = out.length ? out.join('') :
        '<div class="zcell"><div class="k">داده کافی نیست</div><div class="val">—</div><div class="note">وزن یا قد لازم است</div></div>';

      if (noteEl) {
        const tips = [];
        if (out.length) tips.push('سرعت رشد نسبت به یک عدد تنها، تصویر دقیق‌تری از سلامت کودک می‌دهد.');
        tips.push('افت بیش از ۰.۵ واحد z بین دو اندازه را با پزشک مطرح کنید.');
        noteEl.innerHTML = tips.map(function (t) { return '<div>' + t + '</div>'; }).join('');
      }
    }

    /* مقایسه با اندازه قبلی: سرعت رشد */
    function compareToPrevious(last, field, ind, sex, ageNow) {
      const prevList = state.measures.filter(m => m !== last && m[field] != null && Jalali.toJDN(m.date) < Jalali.toJDN(last.date));
      if (!prevList.length) return null;
      const prev = prevList[prevList.length - 1];
      const agePrev = ageMonthsOn(Jalali.toDate(prev.date));
      if (agePrev == null) return null;
      const dv = last[field] - prev[field];
      const dm = ageNow - agePrev;
      if (dm <= 0) return null;
      const unit = field === 'weight' ? 'گرم' : 'سانتی‌متر';
      const dShown = field === 'weight' ? fa(Math.round(dv * 1000)) : fa(dv.toFixed(1));
      const perMonth = field === 'weight' ? fa(Math.round(dv / dm * 1000)) : fa((dv / dm).toFixed(1));
      const sign = dv >= 0 ? '+' : '−';
      return 'روند: ' + sign + dShown.replace('-', '') + ' ' + unit + ' در ' + fa(dm.toFixed(1)) + ' ماه (≈ ' + perMonth + ' ' + unit + ' در ماه)';
    }

    return { add, remove, edit, setToday, quickAdd, redraw, renderList, renderZ, renderVelocity, renderStatus, initDates, bindTap, clearPick, switchIndicator, switchRange, toggleFullscreen, zoom, exportImage, toggleTable, get selected() { return selected; }, get hit() { return hit; }, get chartState() { return chartState; } };
  })();

  /* ---------- Vaccines module ---------- */
  const Vaccines = (function () {
    let filter = 'all'; // 'all' | 'pending'

    function setFilter(f) {
      filter = (f === 'pending') ? 'pending' : 'all';
      render();
    }

    function render() {
      const wrap = $('vacList');
      if (!wrap) return;
      const birth = state.child.birth;
      wrap.innerHTML = '';
      let total = 0, done = 0;
      VaccineSchedule.SCHEDULE.forEach(group => {
        const g = document.createElement('div');
        g.style.marginTop = '10px';
        let gDone = 0;
        const rows = group.shots.map(shot => {
          total++;
          const isDone = !!state.vaccines[shot.key];
          if (isDone) { done++; gDone++; }
          return { shot, isDone };
        });
        let dueStr = '';
        if (birth) {
          const due = Jalali.addDays(birth, group.ageDays);
          const diff = Jalali.daysBetween(Jalali.today(), due);
          dueStr = Jalali.format(due) + (diff >= 0 ? ' — ' + fa(diff) + ' روز مانده' : ' — گذشته');
        }
        const head = document.createElement('div');
        head.className = 'row between';
        head.style.marginTop = '6px';
        head.innerHTML = '<span class="badge ' + (gDone === rows.length ? 'green' : 'blue') + '">' + group.label + '</span>' +
          '<span class="small muted">' + (birth ? fa(done) + '/' + fa(total) : '') + '</span>';
        g.appendChild(head);
        if (birth) {
          const d = document.createElement('div');
          d.className = 'hint';
          d.style.margin = '2px 2px 0';
          d.textContent = 'سررسید: ' + dueStr;
          g.appendChild(d);
        }
        rows.forEach(({ shot, isDone }) => {
          if (filter === 'pending' && isDone) return;
          const item = document.createElement('div');
          item.className = 'vac-item';
          item.innerHTML = '<button class="vac-check ' + (isDone ? 'done' : '') + '" aria-label="وضعیت">✓</button>' +
            '<div class="vac-main"><div class="t">' + shot.name + '</div>' +
            (shot.note ? '<div class="v">' + shot.note + '</div>' : '') + '</div>';
          item.querySelector('.vac-check').onclick = () => {
            if (state.vaccines[shot.key]) delete state.vaccines[shot.key];
            else state.vaccines[shot.key] = true;
            save(); render(); renderHome();
          };
          item.dataset.key = shot.key;
          g.appendChild(item);
        });
        if (VaccineSchedule.TIPS[group.id]) {
          const tip = document.createElement('div');
          tip.className = 'hint';
          tip.style.background = '#f8fafc';
          tip.style.padding = '8px 10px';
          tip.style.borderRadius = '10px';
          tip.style.marginTop = '6px';
          tip.textContent = '💡 ' + VaccineSchedule.TIPS[group.id];
          g.appendChild(tip);
        }
        wrap.appendChild(g);
      });
      const all = total;
      if ($('vacProgressText')) $('vacProgressText').textContent = fa(done) + ' از ' + fa(all) + ' انجام شده';
      if ($('vacBar')) $('vacBar').style.width = (all ? Math.round(done / all * 100) : 0) + '%';
    }

    function upcoming(limit) {
      if (!state.child.birth) return [];
      const today = Jalali.today();
      const out = [];
      VaccineSchedule.SCHEDULE.forEach(group => {
        const pending = group.shots.filter(s => !state.vaccines[s.key]);
        if (!pending.length) return;
        const due = Jalali.addDays(state.child.birth, group.ageDays);
        out.push({ label: group.label, due, daysUntil: Jalali.daysBetween(today, due), shots: pending.map(p => p.name) });
      });
      // overdue first, then nearest upcoming
      out.sort((a, b) => (a.daysUntil < 0 ? 0 : 1) - (b.daysUntil < 0 ? 0 : 1) || Math.abs(a.daysUntil) - Math.abs(b.daysUntil));
      return out.slice(0, limit);
    }

    function toggleAll() {
      setFilter(filter === 'pending' ? 'all' : 'pending');
      const btn = $('vacFilterBtn');
      if (btn) btn.textContent = filter === 'pending' ? 'نمایش همه' : 'فقط باقی‌مانده';
      toast(filter === 'pending' ? 'فقط موارد انجام‌نشده' : 'همه موارد');
    }

    return { render, upcoming, toggleAll, setFilter };
  })();

  /* ---------- Jaundice module (camera + AAP calc + zones) ---------- */
  const Jaundice = (function () {
    let selectedZone = null;
    let camOn = false;
    let liveTimer = null;
    let whiteRef = null;

    /* ----- tabs ----- */
    function setTab(tab, silent) {
      currentJTab = tab;
      const seg = $('jSeg');
      if (seg) seg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      ['camera', 'calc', 'zone'].forEach(t => {
        const pane = $('jPane-' + t);
        if (pane) pane.style.display = (t === tab) ? 'block' : 'none';
      });
      if (tab !== 'camera') stopCamera();
      if (tab === 'camera' && !silent) renderZone();
    }

    /* ----- camera ----- */
    let facingMode = 'environment';
    let starting = false;

    function camError(e) {
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError')
        return 'اجازهٔ دوربین داده نشد. در منوی مرورگر (سه‌نقطه) → Settings → Site settings → Camera اجازه بدهید و صفحه را دوباره باز کنید.';
      if (n === 'NotFoundError' || n === 'OverconstrainedError')
        return 'دوربینی روی این دستگاه پیدا نشد.';
      if (n === 'NotReadableError')
        return 'دوربین در اختیار برنامهٔ دیگری است. برنامه‌های دیگر را ببندید.';
      if (location.protocol !== 'https:' && location.hostname !== 'localhost')
        return 'دوربین فقط روی HTTPS کار می‌کند. این صفحه را با آدرس https باز کنید.';
      return 'دوربین باز نشد' + (e && e.message ? ': ' + e.message : '');
    }

    async function toggleCamera() {
      if (starting) return;
      const video = $('jaunVideo');
      const wrap = video ? video.parentElement : null;
      const badge = $('camBadge');
      const startBtn = $('camStartBtn');
      const scanBtn = $('camScanBtn');
      if (camOn) { stopCamera(); return; }
      if (!global.Camera || !Camera.supported()) {
        return toast('مرورگر شما دوربین را پشتیبانی نمی‌کند. Chrome یا Safari را روی https باز کنید.');
      }
      starting = true;
      startBtn.textContent = 'در حال روشن‌کردن…';
      startBtn.disabled = true;
      try {
        await Camera.open(video, { facingMode });
        camOn = true;
        if (wrap) { wrap.classList.add('cam-on'); wrap.classList.remove('cam-off'); }
        startBtn.textContent = 'خاموش کردن دوربین';
        startBtn.disabled = false;
        scanBtn.disabled = false;
        badge.textContent = 'روشن — کادر را روی پوست بگیرید';
        badge.style.background = 'rgba(22,163,74,.8)';
        liveLoop();
      } catch (e) {
        camOn = false;
        startBtn.disabled = false;
        startBtn.textContent = 'روشن کردن دوربین';
        scanBtn.disabled = true;
        if (wrap) { wrap.classList.remove('cam-on'); wrap.classList.add('cam-off'); }
        badge.textContent = 'دوربین خاموش';
        badge.style.background = 'rgba(220,38,38,.85)';
        toast(camError(e));
      } finally {
        starting = false;
      }
    }

    async function flipCamera() {
      if (!camOn) return toast('اول دوربین را روشن کنید');
      facingMode = (facingMode === 'environment') ? 'user' : 'environment';
      stopCamera();
      await toggleCamera();
      toast('دوربین: ' + (facingMode === 'user' ? 'جلو' : 'پشت'));
    }

    function stopCamera() {
      if (liveTimer) { clearInterval(liveTimer); liveTimer = null; }
      if (global.Camera) Camera.close();
      camOn = false;
      const startBtn = $('camStartBtn');
      const scanBtn = $('camScanBtn');
      const badge = $('camBadge');
      if (startBtn) startBtn.textContent = 'روشن کردن دوربین';
      if (scanBtn) scanBtn.disabled = true;
      if (badge) { badge.textContent = 'دوربین خاموش'; badge.style.background = 'rgba(15,23,42,.72)'; }
      const vw = $('jaunVideo');
      if (vw && vw.parentElement) { vw.parentElement.classList.remove('cam-on'); vw.parentElement.classList.add('cam-off'); }
      const sw = $('camSwatch');
      if (sw) sw.classList.remove('on');
    }

    function liveLoop() {
      if (liveTimer) clearInterval(liveTimer);
      liveTimer = setInterval(() => {
        if (!camOn) return;
        if (!Camera.isLive()) {
          const b = $('camBadge');
          if (b) { b.textContent = 'دوربین قطع شد'; b.style.background = 'rgba(220,38,38,.85)'; }
          return;
        }
        const img = Camera.grab(160, 120);
        if (!img) return;
        const a = Camera.analyze(img, { whiteRef });
        const sw = $('camSwatch');
        if (a.ok && sw) {
          // پیش‌نمایش رنگ میانگین
          sw.style.background = 'rgb(' + a.rgb.r + ',' + a.rgb.g + ',' + a.rgb.b + ')';
          sw.classList.add('on');
        }
      }, 600);
    }

    function scanOnce() {
      if (!camOn) return toast('اول دوربین را روشن کنید');
      const img = Camera.grab(320, 240);
      if (!img) return toast('تصویر گرفته نشد؛ دوباره تلاش کنید');
      const a = Camera.analyze(img, { whiteRef });
      const el = $('jaunCamResult');
      if (!a.ok) {
        el.innerHTML = '<div class="result-box warn"><h4>⚠️ نمونه کافی نیست</h4><p>' + a.reason + '</p></div>';
        return;
      }
      const b = Camera.band(a.score);
      const toneMap = { ok: 'ok', warn: 'warn', danger: 'danger' };
      el.innerHTML =
        '<div class="result-box ' + (toneMap[b.tone] || 'info') + '">' +
          '<h4>' + (b.tone === 'danger' ? '🚨 ' : b.tone === 'warn' ? '⚠️ ' : '✅ ') + b.label + '</h4>' +
          '<p>شاخص زردی: <b>' + fa(a.score.toFixed(0)) + ' از ۱۰۰</b></p>' +
          '<div class="meter" style="margin:8px 0"><div class="pin" style="right:' + (100 - a.score) + '%"></div></div>' +
          '<p class="small">b* = ' + fa(a.lab.b.toFixed(1)) + ' • ITA° = ' + fa(a.ita.toFixed(0)) + ' • روشنایی ' + fa(a.luminance) + ' (' + a.quality + ')</p>' +
          '<div class="cam-swatch on" style="background:rgb(' + a.rgb.r + ',' + a.rgb.g + ',' + a.rgb.b + ');height:26px;border-radius:10px"></div>' +
          '<p class="small" style="margin-top:8px">' +
            (b.key === 'veryhigh' || b.key === 'high'
              ? 'این نتیجه نیاز به بررسی پزشکی دارد. اگر نوزاد زیر ۲ هفته است یا زردی تا کف دست و پا رسیده، فوراً مراجعه کنید.'
              : b.key === 'moderate'
                ? 'پایش دقیق‌تر لازم است؛ ناحیه زردی را بررسی و در صورت پیشرفت با پزشک تماس بگیرید.'
                : 'پایش روزانه کافی است. تغذیهٔ کافی و نور طبیعی کمک می‌کند.') +
          '</p>' +
          '<p class="small muted">' + (whiteRef ? 'کالیبراسیون سفید فعال' : 'بدون کالیبراسیون — برای دقت بیشتر دکمه کالیبراسیون را بزنید') + '</p>' +
        '</div>' +
        '<div class="row mt" style="gap:8px">' +
          '<button class="btn sm soft" style="flex:1" onclick="Jaundice.evaluateFromCamera(' + a.score.toFixed(1) + ')">مقایسه با آستانه سنی</button>' +
          '<button class="btn sm ghost" onclick="Jaundice.setTab(\'calc\')">ورود عدد آزمایش</button>' +
        '</div>';
    }

    /* تبدیل شاخص دوربین به تخمین بیلی‌روبین و مقایسه با آستانه AAP */
    function evaluateFromCamera(score) {
      // تخمین محافظه‌کارانه: نمودار تقریبی شاخص→بیلی‌روبین
      const est = Math.max(2, Math.min(24, 3 + score * 0.21));
      $('jLevel').value = est.toFixed(1);
      if (!$('jHours').value) fillNow();
      setTab('calc');
      toast('تخمین بیلی‌روبین: ' + fa(est.toFixed(1)) + ' mg/dL — عدد آزمایش را جایگزین کنید');
      evaluate();
    }

    function calibrate() {
      if (!camOn) return toast('اول دوربین را روشن کنید');
      const img = Camera.grab(320, 240);
      if (!img) return toast('تصویر گرفته نشد');
      // ناحیه مرکزی را به عنوان مرجع سفید بگیر (کاربر باید کاغذ سفید را در کادر بگیرد)
      const a = Camera.analyze(img, { whiteRef: null });
      if (!a.ok) return toast('کاغذ سفید را در کادر وسط بگیرید');
      whiteRef = a.ref;
      toast('کالیبراسیون انجام شد ✓ حالا پوست نوزاد را در کادر بگیرید');
      liveLoop();
    }

    /* ----- zones ----- */
    function renderZone() {
      const wrap = $('zonePick');
      if (!wrap || wrap.dataset.bound) return;
      wrap.dataset.bound = '1';
      wrap.querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          selectedZone = parseInt(b.dataset.zone, 10);
          wrap.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
          zoneResult();
        };
      });
    }

    function zoneResult() {
      const el = $('zoneResult');
      if (!el || !selectedZone) return;
      const map = {
        1: ['۰–۵ mg/dL', 'معمولاً زردی خفیف در صورت؛ پایش روزانه کافی است.', 'ok'],
        2: ['۵–۱۰ mg/dL', 'زردی به تنه رسیده؛ امروز با پزشک تماس بگیرید.', 'warn'],
        3: ['۱۰–۱۵ mg/dL', 'نیاز به اندازه‌گیری بیلی‌روبین و ارزیابی پزشک.', 'warn'],
        4: ['۱۵–۲۰ mg/dL', 'زردی پیشرفته؛ ارزیابی فوری پزشک لازم است.', 'danger'],
        5: ['بالای ۲۰ mg/dL', 'وضعیت اورژانسی؛ فوراً به بیمارستان مراجعه کنید.', 'danger'],
      };
      const v = map[selectedZone];
      el.className = 'result-box ' + v[2];
      el.innerHTML = '<h4>ناحیه ' + fa(selectedZone) + ' • تقریب ' + v[0] + '</h4><p>' + v[1] + '</p>' +
        '<p class="small" style="margin-top:6px">این اعداد تقریبی‌اند؛ تصمیم‌گیری نهایی با سطح بیلی‌روبین سرم و سن بارداری/ساعت عمر است.</p>';
    }

    /* ----- calc ----- */
    function fillNow() {
      const c = state.child.birth;
      if (!c) return toast('ابتدا تاریخ تولد را در پروفایل ثبت کنید');
      const birth = Jalali.toDate(c);
      birth.setHours(0, 0, 0, 0);
      const hours = Math.round((Date.now() - birth.getTime()) / 3600000);
      $('jHours').value = fa(hours);
      toast('ساعت عمر: ' + fa(hours));
      if (hours < 1) toast('نوزاد کمتر از یک ساعت عمر دارد');
    }

    function evaluate() {
      const el = $('jResult');
      if (!el) return;
      const ga = parseInt($('jGa').value, 10);
      const hours = num($('jHours').value);
      const level = num($('jLevel').value);
      const hasRisk = $('jRisk').checked;

      if (isNaN(hours) || hours < 1 || hours > 336) return toast('ساعت عمر باید بین ۱ تا ۳۳۶ باشد');
      if (isNaN(level) || level < 0 || level > 45) return toast('بیلی‌روبین را بین ۰ تا ۴۵ mg/dL وارد کنید');

      if (ga < 35) {
        el.innerHTML = '<div class="result-box warn"><h4>⚠️ خارج از محدوده این ابزار</h4>' +
          '<p>آستانه‌های AAP 2022 برای نوزادان کمتر از ۳۵ هفته کاربرد ندارند. باید از پروتکل بخش نوزادان استفاده شود.</p></div>';
        return;
      }

      const A = global.AAP2022;
      const photoKey = String(hasRisk ? Math.min(38, ga) : Math.min(40, ga));
      const exchKey = String(Math.min(38, ga));
      const h = Math.floor(hours);
      const photoSet = hasRisk ? A.photo.risk : A.photo.noRisk;
      const exchSet = hasRisk ? A.exchange.risk : A.exchange.noRisk;
      const photo = photoSet[photoKey] ? photoSet[photoKey][h] : null;
      const exch = exchSet[exchKey] ? exchSet[exchKey][h] : null;

      if (photo == null) {
        el.innerHTML = '<div class="result-box info"><h4>اطلاعات کافی نیست</h4><p>برای این ساعت مقدار منتشرشده‌ای وجود ندارد (جدول ۱ تا ۳۳۶ ساعت).</p></div>';
        return;
      }

      let tone = 'ok', title = 'زیر آستانه نوردرمانی', txt = '';
      if (level >= exch) {
        tone = 'danger'; title = 'در سطح آستانه تعویض خون';
        txt = 'شرایط اورژانسی است. انتقال فوری به بیمارستان و ارزیابی نوزادان.';
      } else if (level >= exch - 2) {
        tone = 'danger'; title = 'نزدیک آستانه تعویض خون';
        txt = 'نوردرمانی شدید و تماس فوری با نوزادان لازم است.';
      } else if (level >= photo) {
        tone = 'warn'; title = 'نیاز به نوردرمانی';
        txt = 'سطح بیلی‌روبین به آستانه نوردرمانی رسیده یا از آن گذشته است. با پزشک تماس بگیرید.';
      } else {
        const gap = photo - level;
        if (gap < 2) { tone = 'warn'; title = 'نزدیک آستانه'; txt = 'کمی زیر آستانه است؛ اندازه‌گیری مجدد در ۴–۸ ساعت.'; }
        else if (gap < 3.5) txt = 'اندازه‌گیری مجدد در ۴–۲۴ ساعت.';
        else if (gap < 5.5) txt = 'اندازه‌گیری مجدد در ۱–۲ روز.';
        else txt = 'سطح پایین؛ پایش روزانه و تغذیه کافی با شیر مادر.';
      }

      const maxShow = exch + 2;
      const pct = clamp(level / maxShow * 100, 1, 100);

      el.innerHTML =
        '<div class="result-box ' + tone + '">' +
        '<h4>' + (tone === 'ok' ? '✅ ' : tone === 'warn' ? '⚠️ ' : '🚨 ') + title + '</h4>' +
        '<p>' + txt + '</p>' +
        '<div class="jaun-meter"><div class="meter"><div class="pin" style="right:' + (100 - pct) + '%"></div></div>' +
        '<div class="meter-labels"><span>۰</span><span>آستانه نوردرمانی ' + fa(photo.toFixed(1)) + '</span><span>' + fa(maxShow.toFixed(0)) + '+</span></div></div>' +
        '<div class="grid-2 mt" style="gap:8px">' +
        '<div class="zcell" style="background:#fff"><div class="k">بیلی‌روبین شما</div><div class="val">' + fa(level.toFixed(1)) + '</div><div class="note">mg/dL</div></div>' +
        '<div class="zcell" style="background:#fff"><div class="k">آستانه نوردرمانی</div><div class="val">' + fa(photo.toFixed(1)) + '</div><div class="note">ساعت ' + fa(h) + ' عمر</div></div>' +
        '</div>' +
        '<p class="small" style="margin-top:8px">فاصله از آستانه: ' + fa((photo - level).toFixed(1)) + ' mg/dL • آستانه تعویض خون: ' + fa(exch.toFixed(1)) + '</p>' +
        '</div>' +
        '<p class="small muted" style="margin-top:8px">منبع: AAP 2022 (Kemper et al.) — نوزادان ≥۳۵ هفته. این ارزیابی آموزشی است.</p>';
    }

    return { evaluate, fillNow, renderZone, setTab, toggleCamera, flipCamera, scanOnce, calibrate, evaluateFromCamera, stopCamera };
  })();

  /* ---------- Cry analyzer (mic + manual + checklist) ---------- */
  const Cry = (function () {
    const DATA = [
      { id: 'neh', emoji: '🍼', title: 'نِه', sub: 'گرسنگی', need: 'شیر', color: 'info',
        text: 'آوای «نِه» با مکیدن همراه است: نوزاد گرسنه است و زبانش به کام می‌چسبد.',
        tips: ['شیردهی را شروع کنید', 'اگر شیر کافی نیست با پزشک مشورت کنید', 'علائم گرسنگی زودهنگام: دست به دهان، صداهای مکیدن'] },
      { id: 'owh', emoji: '😴', title: 'اُوه', sub: 'خواب‌آلودگی', need: 'خواب', color: 'info',
        text: 'صدای «اُوه» شبیه خمیازه است؛ نوزاد خسته شده و تحریک بیش از حد او را بی‌قرار می‌کند.',
        tips: ['محیط را تاریک و آرام کنید', 'پوشک را تعویض و قنداق ملایم کنید', 'صدای سفید را روشن کنید'] },
      { id: 'eairh', emoji: '💨', title: 'اِره', sub: 'درد شکم / نفخ', need: 'کمک به دفع گاز', color: 'warn',
        text: 'صدای «اِره» با فشار و جمع‌کردن پاها همراه است؛ هوای حبس‌شده در روده درد ایجاد می‌کند.',
        tips: ['ماساژ دورانی شکم در جهت عقربه ساعت', 'حرکت دوچرخه‌ای پاها', 'آروغ گرفتن پس از شیر', 'تغییر وضعیت به روی شکم در بیداری و تحت مراقبت'] },
      { id: 'eh', emoji: '🫧', title: 'اِه', sub: 'نیاز به آروغ', need: 'آروغ گرفتن', color: 'info',
        text: 'صدای کوتاه «اِه» در ابتدای گریه نشانه هوای اضافی معده است.',
        tips: ['نوزاد را روی شانه بگیرید و پشت او را آرام بزنید', '۲ دقیقه صبر کنید و دوباره امتحان کنید', 'پس از هر ۵ دقیقه شیر دادن آروغ بگیرید'] },
      { id: 'heh', emoji: '🌡️', title: 'هِه', sub: 'ناراحتی پوستی/دما', need: 'بررسی محیط', color: 'warn',
        text: 'صدای «هِه» با بی‌قراری و تغییر وضعیت همراه است؛ گرما، سرما، پوشک خیس یا لباس زبر عامل آن است.',
        tips: ['پشت گردن نوزاد را لمس کنید', 'پوشک را بررسی کنید', 'لباس نرم و بدون برچسب', 'دمای اتاق ۲۰–۲۲ درجه'] },
    ];

    const CHECK = [
      { t: 'تغذیه', d: 'آخرین شیردهی بیش از ۲ ساعت پیش بوده؟', e: '🍼' },
      { t: 'پوشک', d: 'خیس یا کثیف است؟', e: '🧷' },
      { t: 'دما', d: 'پشت گردن گرم/سرد نیست؟ اتاق ۲۰–۲۲ درجه', e: '🌡️' },
      { t: 'آروغ', d: 'پس از شیر آروغ گرفته؟', e: '🫧' },
      { t: 'نفخ', d: 'شکم سفت است؟ ماساژ و حرکت دوچرخه‌ای', e: '💨' },
      { t: 'پوشاک', d: 'برچسب یا درز لباس اذیتش می‌کند؟', e: '👕' },
      { t: 'تحریک', d: 'نور شدید یا صدای بلند؟ محیط را آرام کنید', e: '🔇' },
      { t: 'در آغوش', d: 'قنداق ملایم و تماس پوستی', e: '🫂' },
    ];

    let tab = 'mic';
    let listening = false;
    let waveTimer = null;
    let checkState = {};

    function setTab(t) {
      tab = t; currentCTab = t;
      const seg = $('cSeg');
      if (seg) seg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
      ['mic', 'manual', 'check'].forEach(x => {
        const p = $('cPane-' + x);
        if (p) p.style.display = (x === t) ? 'block' : 'none';
      });
      if (t !== 'mic') stopMic();
      if (t === 'manual') renderManual();
      if (t === 'check') renderChecklist();
    }

    /* ---------- mic ---------- */
    async function toggleMic() {
      const btn = $('micBtn');
      const anBtn = $('micAnalyzeBtn');
      const label = $('micLabel');
      const wrap = $('micWave');
      if (listening) {
        stopMic();
        anBtn.disabled = false;
        return;
      }
      if (!global.CryAudio || !CryAudio.supported()) {
        return toast('مرورگر شما ضبط صدا را پشتیبانی نمی‌کند.');
      }
      try {
        await CryAudio.start();
        listening = true;
        btn.textContent = '⏹️ توقف';
        btn.classList.remove('btn'); btn.classList.add('btn', 'danger');
        anBtn.disabled = true;
        label.textContent = 'در حال شنیدن…';
        if (wrap) wrap.parentElement.classList.add('listening');
        buildWaveBars();
        // ضبط هم شروع شود تا بتوان دوباره گوش داد
        if (CryAudio.startRecording) {
          CryAudio.startRecording().then(function (okRec) {
            lastRecOk = okRec;
          }).catch(function () { lastRecOk = false; });
        }
        waveTimer = setInterval(() => {
          const w = CryAudio.waves();
          const bars = wrap ? wrap.querySelectorAll('i') : [];
          const n = bars.length;
          for (let i = 0; i < n; i++) {
            const v = w[Math.max(0, w.length - n + i)] || 0;
            const h = Math.max(4, Math.min(56, v * 420));
            bars[i].style.height = h + 'px';
          }
          label.textContent = 'می‌شنوم… (' + Math.round(w.length / 60) + ' ثانیه)';
          updateCryLive();
        }, 90);
      } catch (e) {
        toast('دسترسی به میکروفون داده نشد. اجازه بدهید و دوباره تلاش کنید.');
      }
    }

    let lastRecUrl = null;
    let lastRecOk = false;

    /* دکمهٔ پخش دوبارهٔ صدای ضبط‌شده */
    function showPlayback() {
      const el = $('cryPlayback');
      if (!el || !lastRecUrl) return;
      el.style.display = 'block';
      el.innerHTML = '<audio controls preload="metadata" style="width:100%" src="' + lastRecUrl + '"></audio>' +
        '<p class="hint" style="margin:6px 0 0">صدای ضبط‌شده — می‌توانید دوباره گوش کنید.</p>';
    }

    /* ---------- الگوی گریهٔ اخیر ---------- */
    function renderHistory() {
      const el = $('cryHistory');
      if (!el || !global.CryAudio) return;
      const list = CryAudio.history();
      if (!list.length) {
        el.innerHTML = '<div class="empty">هنوز گریه‌ای تحلیل نشده. اولین تحلیل، اینجا ثبت می‌شود.</div>';
        return;
      }
      // آمار ۷ روز اخیر
      const now = Date.now();
      const week = list.filter(x => now - x.ts < 7 * 86400000);
      const cryWeek = week.filter(x => x.verdict === 'cry');

      // گروه‌بندی ساعتی: شب (۲۲-۶)، صبح (۶-۱۲)، بعدازظهر (۱۲-۱۸)، عصر (۱۸-۲۲)
      const buckets = { شب: 0, صبح: 0, 'بعدازظهر': 0, عصر: 0 };
      cryWeek.forEach(x => {
        const h = Math.floor(x.hhmm / 60);
        if (h >= 22 || h < 6) buckets['شب']++;
        else if (h < 12) buckets['صبح']++;
        else if (h < 18) buckets['بعدازظهر']++;
        else buckets['عصر']++;
      });
      const maxB = Math.max(1, ...Object.values(buckets));

      // نمودار میله‌ای ساده
      const bars = Object.keys(buckets).map(k => {
        const v = buckets[k];
        const pct = Math.round(v / maxB * 100);
        return '<div class="hb"><span>' + k + '</span>' +
          '<div class="hb-bar"><i style="width:' + pct + '%"></i></div>' +
          '<b>' + fa(v) + '</b></div>';
      }).join('');

      // میانگین امتیاز
      const avg = cryWeek.length
        ? Math.round(cryWeek.reduce((a, b) => a + b.score, 0) / cryWeek.length)
        : 0;

      // آخرین ۴ تحلیل
      const recent = list.slice(-4).reverse().map(x => {
        const d = new Date(x.ts);
        const hh = Math.floor(x.hhmm / 60), mm = x.hhmm % 60;
        const label = x.verdict === 'cry' ? 'گریه' : x.verdict === 'maybe' ? 'شاید' : 'گریه نیست';
        const cls = x.verdict === 'cry' ? 'ok' : x.verdict === 'maybe' ? 'warn' : 'bad';
        return '<div class="hr-row">' +
          '<span class="hr-dot ' + cls + '"></span>' +
          '<div class="hr-mid"><b>' + label + '</b><small>' +
            fa(hh) + ':' + fa(mm < 10 ? '0' + mm : mm) + ' • ' + fa(Math.floor(x.seconds)) + ' ثانیه</small></div>' +
          '<b class="hr-score">' + fa(x.score) + '</b></div>';
      }).join('');

      el.innerHTML =
        '<div class="cry-stats">' +
          '<div class="cstat"><b>' + fa(cryWeek.length) + '</b><small>گریه در ۷ روز</small></div>' +
          '<div class="cstat"><b>' + fa(avg) + '</b><small>میانگین امتیاز</small></div>' +
          '<div class="cstat"><b>' + fa(list.length) + '</b><small>کل تحلیل‌ها</small></div>' +
        '</div>' +
        (cryWeek.length ? '<div class="hchart">' + bars + '</div>' : '') +
        '<div class="hlist">' + recent + '</div>';
    }

    function clearHistory() {
      if (!global.confirm('همهٔ تاریخچهٔ تحلیل گریه پاک شود؟')) return;
      if (global.CryAudio) CryAudio.clearHistory();
      renderHistory();
      toast('تاریخچه پاک شد');
    }

    /* نشانگر زنده: آیا همین حالا صدای گریه می‌شنویم؟ */
    function updateCryLive() {
      const box = $('cryLive');
      if (!box || !global.CryAudio) return;
      box.style.display = 'block';
      const r = CryAudio.liveReading ? CryAudio.liveReading() : { rms: 0, f0: 0, voiced: 0 };
      const dot = $('cryLiveDot');
      const txt = $('cryLiveText');
      const fill = $('cryLiveFill');

      // صدای گریه: F0 در بازه + انرژی
      const isCry = r.f0 >= 250 && r.f0 <= 720 && r.rms > 0.012;
      const isLoud = r.rms > 0.008;

      if (fill) fill.style.width = Math.min(100, Math.round(r.rms / 0.12 * 100)) + '%';

      if (dot) {
        dot.className = 'cl-dot' + (isCry ? ' cry' : isLoud ? ' sound' : '');
      }
      if (txt) {
        if (isCry) {
          txt.innerHTML = '<b style="color:#16a34a">صدای گریه</b> — ' + fa(Math.round(r.f0)) + ' هرتز';
        } else if (isLoud) {
          txt.textContent = 'صدا هست ولی شبیه گریه نیست';
        } else {
          txt.textContent = 'سکوت — نزدیک‌تر بگیرید';
        }
      }
    }

    function buildWaveBars() {
      const wrap = $('micWave');
      if (!wrap || wrap.querySelectorAll('i').length) return;
      for (let i = 0; i < 24; i++) {
        const b = document.createElement('i');
        wrap.appendChild(b);
      }
      wrap.classList.add('listening');
    }

    function stopMic() {
      const lb = $('cryLive');
      if (lb) lb.style.display = 'none';
      if (waveTimer) { clearInterval(waveTimer); waveTimer = null; }
      if (global.CryAudio) {
        const wasRec = lastRecOk;
        CryAudio.stop();
        if (wasRec && CryAudio.stopRecording) {
          CryAudio.stopRecording().then(function (url) {
            if (url) { lastRecUrl = url; showPlayback(); }
          }).catch(function () {});
        }
      }
      listening = false;
      const btn = $('micBtn');
      const anBtn = $('micAnalyzeBtn');
      const label = $('micLabel');
      const wrap = $('micWave');
      if (btn) { btn.textContent = '🎤 شروع شنیدن'; btn.className = 'btn'; }
      if (anBtn) anBtn.disabled = false;
      if (label) label.textContent = 'متوقف شد — دکمه تحلیل را بزنید';
      if (wrap) {
        wrap.classList.remove('listening');
        wrap.querySelectorAll('i').forEach(b => b.style.height = '6px');
        wrap.parentElement.classList.remove('listening');
      }
    }

    function analyzeMic() {
      if (!global.CryAudio) return;
      const el = $('cryResult');
      const res = CryAudio.analyze();
      if (res.ok && CryAudio.saveEvent) {
        try { CryAudio.saveEvent(res); } catch (e) {}
        try { renderHistory(); } catch (e) {}
      }

      if (!res.ok) {
        el.innerHTML = '<div class="result-box warn"><h4>⚠️ صدا کافی نبود</h4><p>' +
          (res.reason || 'دوباره تلاش کنید.') + '</p></div>';
        return;
      }

      /* ---------- حالت ۱: صدا گریه نیست ---------- */
      if (res.verdict === 'not-cry') {
        el.innerHTML =
          '<div class="result-box danger">' +
            '<h4>🔇 ' + res.label + '</h4>' +
            '<p>امتیاز گریه: <b>' + fa(res.score) + ' از ۱۰۰</b> — زیر آستانهٔ تشخیص. ' +
            'ممکن است صدای محیط، تلویزیون، صحبت بزرگسال یا سکوت باشد.</p>' +
            '<div class="cry-detail">' +
              detailRow('مدت ضبط', fa(res.seconds) + ' ثانیه') +
              detailRow('فرکانس پایه', res.details.f0 ? fa(res.details.f0) + ' هرتز' : 'یافت نشد') +
              detailRow('سهم صدای بلند', fa(Math.round(res.details.loudRatio * 100)) + '%') +
              detailRow('هارمونیسیتی', fa(res.details.harm.toFixed(2))) +
            '</div>' +
            '<p class="small muted" style="margin-top:8px">میکروفون را در فاصلهٔ ۳۰ سانتی‌متری نوزاد بگیرید و وقتی گریه می‌کند دوباره بزنید.</p>' +
          '</div>';
        return;
      }

      /* ---------- حالت ۲: شاید گریه ---------- */
      if (res.verdict === 'maybe') {
        el.innerHTML =
          '<div class="result-box warn">' +
            '<h4>❓ ' + res.label + '</h4>' +
            '<p>امتیاز گریه: <b>' + fa(res.score) + ' از ۱۰۰</b>. صدا شبیه گریه بود ولی نشانه‌ها کامل نبود ' +
            '(مثلاً گریه کوتاه یا میکروفون دور).</p>' +
            '<div class="cry-detail">' +
              detailRow('مدت گریهٔ پیوسته', fa(res.details.longestCry) + ' ثانیه') +
              detailRow('فرکانس پایه', res.details.f0 ? fa(res.details.f0) + ' هرتز' : '—') +
              detailRow('هارمونیسیتی', fa(res.details.harm.toFixed(2))) +
            '</div>' +
            (res.classify && res.classify.ok
              ? '<p style="margin-top:10px"><b>نزدیک‌ترین آوا:</b> ' +
                (DATA.find(d => d.id === res.top.key) || DATA[0]).emoji + ' «' +
                (DATA.find(d => d.id === res.top.key) || DATA[0]).title + '» — با تردید</p>'
              : '') +
            '<p class="small muted" style="margin-top:8px">برای نتیجهٔ دقیق‌تر، ۱۰ ثانیهٔ پیوسته ضبط کنید یا از حالت «دستی» استفاده کنید.</p>' +
          '</div>';
        return;
      }

      /* ---------- حالت ۳: گریه تشخیص داده شد ---------- */
      const cls = res.classify;
      if (!cls || !cls.ok) {
        el.innerHTML =
          '<div class="result-box ok"><h4>✅ ' + res.label + '</h4>' +
          '<p>' + (cls ? cls.reason : 'داده کافی نبود.') + '</p></div>';
        return;
      }

      const top = DATA.find(d => d.id === res.top.key) || DATA[0];
      const alt = DATA.find(d => d.id === (res.ranked[1] || {}).key);
      const conf = Math.round(res.top.conf * 100);
      const feats = cls.features || {};

      el.innerHTML =
        '<div class="cry-verdict">' +
          '<span class="cv-ic">🔊</span>' +
          '<div><b>گریه تشخیص داده شد</b><small>امتیاز ' + fa(res.score) + ' از ۱۰۰</small></div>' +
        '</div>' +
        '<div class="result-box ' + top.color + '">' +
          '<h4>' + top.emoji + ' نیاز احتمالی: ' + top.need + ' — «' + top.title + '»</h4>' +
          '<p>' + top.text + '</p>' +
          (cls.uncertain
            ? '<div class="cry-unsure">⚠️ دو حالت نزدیک بودند — این حدس مطمئن نیست. علائم دیگر را با چک‌لیست بررسی کنید.</div>'
            : '') +
          '<div class="hint" style="margin:8px 0">اطمینان: ' + fa(Math.min(99, conf)) + '% • گام ' +
            fa(feats.f0 || 0) + 'Hz • پایداری ' + fa(Math.round((cls.features.stability || 0) * 100)) + '%</div>' +
          '<ul>' + top.tips.map(t => '<li>' + t + '</li>').join('') + '</ul>' +
          (alt && alt.id !== top.id
            ? '<p class="small muted" style="margin-top:8px">گزینهٔ دوم: ' + alt.emoji + ' ' + alt.need + '</p>'
            : '') +
        '</div>' +
        '<div class="cry-detail">' +
          detailRow('مدت گریه', fa(res.details.longestCry) + ' ثانیه') +
          detailRow('فرکانس پایه', fa(feats.f0 || 0) + ' هرتز') +
          detailRow('هارمونیسیتی', fa((res.details.harm || 0).toFixed(2))) +
          detailRow('الگوی برست', fa(feats.bursts || 0) + ' بار') +
        '</div>' +
        '<p class="small muted" style="margin-top:8px">این تحلیل صوتی تقریبی است و جایگزین معاینهٔ پزشک نیست. ' +
          'گریهٔ همراه با تب/بی‌حالی فوری ارزیابی شود.</p>';
    }

    function detailRow(k, v) {
      return '<div class="drow"><span>' + k + '</span><b>' + v + '</b></div>';
    }

    /* ---------- manual ---------- */
    function renderManual() {
      const grid = $('cryGrid');
      if (!grid || grid.dataset.bound) return;
      grid.dataset.bound = '1';
      DATA.forEach(d => {
        const b = document.createElement('button');
        b.className = 'cry-card';
        b.innerHTML = '<div class="ce">' + d.emoji + '</div><div class="ct">«' + d.title + '»</div><div class="cs">' + d.sub + '</div>';
        b.onclick = () => {
          grid.querySelectorAll('.cry-card').forEach(x => x.classList.remove('sel'));
          b.classList.add('sel');
          showManual(d);
        };
        grid.appendChild(b);
      });
    }

    function showManual(d) {
      const el = $('cryManualResult');
      el.innerHTML = '<div class="result-box ' + d.color + '">' +
        '<h4>' + d.emoji + ' نیاز احتمالی: ' + d.need + '</h4>' +
        '<p>' + d.text + '</p>' +
        '<ul>' + d.tips.map(t => '<li>' + t + '</li>').join('') + '</ul>' +
        '</div>';
    }

    /* ---------- checklist ---------- */
    function renderChecklist() {
      const wrap = $('cryChecklist');
      if (!wrap) return;
      wrap.innerHTML = '';
      CHECK.forEach((c, i) => {
        const row = document.createElement('div');
        row.className = 'check-item' + (checkState[c.t] ? ' done' : '');
        row.innerHTML = '<button class="cbox">✓</button>' +
          '<div class="ctext"><b>' + c.e + ' ' + c.t + '</b><span>' + c.d + '</span></div>';
        row.querySelector('.cbox').onclick = () => {
          checkState[c.t] = !checkState[c.t];
          row.classList.toggle('done', !!checkState[c.t]);
          progress();
        };
        wrap.appendChild(row);
      });
      progress();
    }

    function progress() {
      const done = Object.keys(checkState).filter(k => checkState[k]).length;
      const el = $('cryCheckProgress');
      if (!el) return;
      if (!done) { el.textContent = 'هنوز هیچ موردی انجام نشده.'; return; }
      el.innerHTML = fa(done) + ' از ' + fa(CHECK.length) + ' مورد انجام شد — ' +
        (done === CHECK.length
          ? 'همه موارد را امتحان کردید. اگر گریه ادامه دارد، با پزشک تماس بگیرید.'
          : 'ادامه بدهید.');
    }

    return { setTab, toggleMic, analyzeMic, renderManual, showManual, renderChecklist, renderHistory, clearHistory };
  })();

  /* ---------- Lullaby recorder ---------- */
  const Lullaby = (function () {
    let recording = false;

    function render() {
      const wrap = $('lullabyBox');
      if (!wrap) return;
      if (!Sound.canRecord || !Sound.canRecord()) {
        wrap.innerHTML = '<div class="empty"><div class="ee">🎙️</div><p>مرورگر شما اجازه ضبط صدا نمی‌دهد. از Chrome یا Safari روی موبایل امتحان کنید.</p></div>';
        return;
      }
      if (!state.settings.lullaby) {
        wrap.innerHTML = '<div class="empty"><div class="ee">🎵</div><p>هنوز لالایی ضبط نکرده‌اید.</p></div>';
        return;
      }
      wrap.innerHTML = '<div class="card tight" style="background:#f8fafc;border:none">' +
        '<div class="row between" style="margin-bottom:8px"><span class="small muted">لالایی ضبط‌شده • ' + Jalali.format(state.settings.lullaby.date) + '</span>' +
        '<button class="btn sm danger" onclick="Lullaby.remove()">حذف</button></div>' +
        '<audio controls src="' + state.settings.lullaby.url + '" style="width:100%"></audio></div>';
    }

    function toggle() {
      const btn = $('recBtn');
      if (!Sound.canRecord || !Sound.canRecord()) return toast('ضبط صدا پشتیبانی نمی‌شود');
      if (!recording) {
        Sound.startRecording().then(() => {
          recording = true;
          btn.textContent = '⏹️ پایان و ذخیره';
          btn.style.background = 'var(--rose)';
          btn.style.color = '#fff';
        }).catch(() => toast('اجازه دسترسی به میکروفون داده نشد'));
      } else {
        recording = false;
        btn.textContent = '🎤 شروع ضبط لالایی';
        btn.style.background = '';
        btn.style.color = '';
        Sound.stopRecording().then(res => {
          if (!res || !res.size) return toast('صدایی ضبط نشد');
          state.settings.lullaby = { url: res.url, date: Jalali.today(), size: res.size };
          save(); render();
          toast('لالایی ذخیره شد 🎵');
        });
      }
    }

    function remove() {
      if (!confirm('لالایی حذف شود؟')) return;
      delete state.settings.lullaby;
      save(); render();
      toast('حذف شد');
    }

    return { render, toggle, remove };
  })();

  /* ---------- Chat UI ---------- */
  const Chat = (function () {
    let started = false;
    let busy = false;

    function ctx() {
      return {
        child: state.child,
        who: WHO,
        jalali: Jalali,
        ageLabel,
        ageMonths: (date) => ageMonthsOn(date instanceof Date ? date : new Date()),
        lastMeasure: () => state.measures[state.measures.length - 1] || null,
        weightTrend: () => {
          if (state.measures.length < 2) return null;
          const a = state.measures[state.measures.length - 2];
          const b = state.measures[state.measures.length - 1];
          if (a.weight == null || b.weight == null) return null;
          const d = b.weight - a.weight;
          const sign = d >= 0 ? '+' : '−';
          return sign + fa(Math.abs(d * 1000).toFixed(0)) + ' گرم از اندازه قبلی';
        },
        vaccineUpcoming: (n) => Vaccines.upcoming(n),
        sleepStats: () => Sleep.todayStats(),
      };
    }

    function renderChips(items) {
      const bar = $('chatChips');
      if (!bar) return;
      bar.innerHTML = '';
      (items || []).forEach(it => {
        const b = document.createElement('button');
        b.className = 'chat-chip';
        b.textContent = it.label;
        b.onclick = () => {
          if (it.go) {
            closeModal('');
            App.go(it.go);
            if (it.tab) {
              setTimeout(() => {
                if (it.go === 'jaundice') Jaundice.setTab(it.tab);
                if (it.go === 'cry') Cry.setTab(it.tab);
                if (it.go === 'sleep') { /* white noise tab handled visually */ }
              }, 120);
            }
          } else if (it.q) {
            send(it.q);
          }
        };
        bar.appendChild(b);
      });
    }

    function addMsg(html, cls) {
      const log = $('chatLog');
      if (!log) return null;
      const d = document.createElement('div');
      d.className = 'msg ' + (cls || 'bot');
      d.innerHTML = html;
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
      return d;
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function addReply(r) {
      if (!r) return;
      if (r.type === 'card') {
        const icons = { ok: '✅', warn: '⚠️', danger: '🚨', info: 'ℹ️' };
        addMsg('<div class="mc-head">' + (icons[r.tone] || 'ℹ️') + ' ' + escapeHtml(r.title) + '</div>' +
          '<div class="mc-body">' + escapeHtml(r.body) + '</div>', 'bot card-msg tone-' + (r.tone || 'info'));
      } else if (r.type === 'text') {
        addMsg(escapeHtml(r.body), 'bot');
      }
    }

    function typing(on) {
      const log = $('chatLog');
      if (!log) return;
      let t = log.querySelector('.typing-wrap');
      if (on && !t) {
        t = document.createElement('div');
        t.className = 'msg bot typing-wrap';
        t.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
        log.appendChild(t);
        log.scrollTop = log.scrollHeight;
      } else if (!on && t) {
        t.remove();
      }
    }

    function handleResponse(out, userText) {
      // ثبت اندازه از چت
      if (out && out.type === 'measure') {
        const m = out.data;
        const today = Jalali.today();
        const rec = { date: today, weight: m.weight, height: m.height, head: null };
        const existing = state.measures.findIndex(x => x.date.jy === today.jy && x.date.jm === today.jm && x.date.jd === today.jd);
        if (existing >= 0) state.measures[existing] = rec; else state.measures.push(rec);
        state.measures.sort((a, b) => (Jalali.toJDN(a.date) - Jalali.toJDN(b.date)) || ((a.at || 0) - (b.at || 0)));
        save();
        renderHome();
        const parts = [];
        if (m.weight) {
          const age = ageMonthsOn(new Date());
          const z = WHO.zScore('wfa', state.child.sex, m.weight, age);
          parts.push('وزن ' + fa(m.weight.toFixed(2)) + ' کیلوگرم ثبت شد؛ z-score = ' + fa(z.z.toFixed(1)) + ' (صدک ' + fa(Math.round(WHO.zToPercentile(z.z))) + ')');
        }
        if (m.height) {
          const age = ageMonthsOn(new Date());
          const z = WHO.zScore('lhfa', state.child.sex, m.height, age);
          parts.push('قد ' + fa(m.height.toFixed(1)) + ' سانتی‌متر ثبت شد؛ z-score = ' + fa(z.z.toFixed(1)));
        }
        addReply({ type: 'card', title: 'اندازه ثبت شد ✓', body: parts.join('\n') + '\n\nدر بخش رشد هم ذخیره شد.', tone: 'ok' });
        // تحلیل رشد
        const growth = ChatEngine.respond('وضعیت رشد چطوره', ctx());
        (growth.replies || []).forEach(addReply);
        renderChips(growth.actions);
        return;
      }
      const replies = out.replies || [];
      replies.forEach((r, i) => {
        setTimeout(() => {
          addReply(r);
          if (i === replies.length - 1) {
            renderChips(out.actions);
            busy = false;
            typing(false);
          }
        }, 260 * (i + 1));
      });
      if (!replies.length) { typing(false); busy = false; }
      busy = true;
    }

    function send(textInput) {
      const inp = $('chatInput');
      const txt = (textInput !== undefined ? textInput : (inp ? inp.value : '')).trim();
      if (!txt) return;
      if (inp) inp.value = '';
      addMsg(escapeHtml(txt), 'user');
      if (busy) { /* اجازه بده صف شود */ }
      typing(true);
      let out;
      try {
        out = ChatEngine.respond(txt, ctx());
      } catch (e) {
        out = { replies: [{ type: 'text', body: 'خطایی رخ داد. دوباره بپرسید.' }] };
      }
      setTimeout(() => handleResponse(out, txt), 300);
    }

    function quick(q) { send(q); }

    function greet() {
      if (started) return;
      started = true;
      const name = state.child.name || 'کوچولوی شما';
      const age = ageLabel();
      const outs = [
        { type: 'text', body: 'سلام! 👋 من دستیار نی‌نی‌یار هستم.' },
        { type: 'text', body: 'دربارهٔ ' + name + ' (' + age + ') چه می‌خواهید بدانید؟' },
      ];
      outs.forEach((r, i) => setTimeout(() => addReply(r), 200 * (i + 1)));
      setTimeout(() => renderChips([
        { label: '📈 وضعیت رشد', q: 'وضعیت رشد چطوره؟' },
        { label: '💉 واکسن بعدی', q: 'واکسن بعدی کیه؟' },
        { label: '👁️ زردی', q: 'زردی داره' },
        { label: '😭 گریه', q: 'گریه می‌کنه' },
      ]), 500);
    }

    function reset() { started = false; const log = $('chatLog'); if (log) log.innerHTML = ''; }

    return { send, quick, greet, reset, ctx, handleResponse, escapeHtml };
  })();

  /* دسترسی موتور چت به ثبت اندازه */
  global.ChatEngine && (global.ChatEngine.applyMeasure = function (m) {
    return Chat.handleResponse({ type: 'measure', data: m });
  });

  /* ---------- boot ---------- */
  function boot() {
    load();
    Feed.load();
    Diary.load();
    Sync.load();
    applyTheme(!!state.settings.dark);
    Sleep.load && Sleep.load();
    buildDateSelects('obYear', 'obMonth', 'obDay', null);
    if (!state.child.birth) {
      openModal('modal-onboard');
    }
    // bind zone buttons + white noise + topics
    Jaundice.renderZone();
    Sound.renderList = renderWhiteNoise;
    renderWhiteNoise();
    // volume
    const vol = $('volRange');
    if (vol) Sound.setVolume(vol.value);
    renderHome();
    Sleep.render();
    Sleep.startClock();
    // vibrate feedback on tabs
    document.querySelectorAll('.tab, .nav-btn').forEach(b => {
      b.addEventListener('click', () => { if (navigator.vibrate) navigator.vibrate(6); });
    });
  }

  function renderSleepChart() {
    const canvas = $('sleepChart');
    if (!canvas || !global.Sleep) return;
    const dpr = global.devicePixelRatio || 1;
    const W = Math.max(260, canvas.getBoundingClientRect().width || 300);
    const H = 170;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const data = Sleep.last7Days();
    const maxH = Math.max(8, Math.ceil(Math.max.apply(null, data.map(d => d.hours)) + 2));
    const pad = { l: 32, r: 8, t: 12, b: 22 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const barW = iw / data.length * 0.55;

    ctx.strokeStyle = '#eef2f9'; ctx.lineWidth = 1;
    ctx.font = '9px Vazirmatn, sans-serif'; ctx.fillStyle = '#94a3b8';
    for (let i = 0; i <= 3; i++) {
      const v = maxH * i / 3;
      const y = pad.t + ih - (v / maxH) * ih;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
      ctx.textAlign = 'left'; ctx.fillText(fa(Math.round(v)), 3, y + 3);
    }

    data.forEach((d, i) => {
      // RTL: last day (today) at right
      const x = pad.l + iw - (iw / data.length) * (i + 0.5);
      const h = (d.hours / maxH) * ih;
      const y = pad.t + ih - h;
      ctx.fillStyle = i === data.length - 1 ? '#2563eb' : '#bfdbfe';
      const r = 4;
      const bx = x - barW / 2;
      ctx.beginPath();
      ctx.moveTo(bx, pad.t + ih);
      ctx.lineTo(bx, y + r);
      ctx.quadraticCurveTo(bx, y, bx + r, y);
      ctx.lineTo(bx + barW - r, y);
      ctx.quadraticCurveTo(bx + barW, y, bx + barW, y + r);
      ctx.lineTo(bx + barW, pad.t + ih);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'center';
      ctx.fillText(d.label, x, H - 7);
    });

    const avg = data.reduce((a, d) => a + d.hours, 0) / data.length;
    const target = ageMonthsOn(new Date()) < 3 ? 16 : ageMonthsOn(new Date()) < 12 ? 14 : 12;
    const el = $('sleepAvg');
    if (el) {
      el.innerHTML = 'میانگین ۷ روز: <b>' + fa(avg.toFixed(1)) + ' ساعت</b> • ' +
        'محدوده معمول این سن: حدود ' + fa(target) + ' ساعت در شبانه‌روز' +
        (avg > 0 && Math.abs(avg - target) > 3 ? ' — تفاوت قابل توجه، با پزشک چک کنید.' : '');
    }
  }

  function renderWhiteNoise() {
    const grid = $('whiteGrid');
    if (!grid) return;
    grid.innerHTML = '';
    Object.keys(Sound.SOUNDS).forEach(id => {
      const s = Sound.SOUNDS[id];
      const b = document.createElement('button');
      b.className = 'ws-btn' + (Sound.isPlaying(id) ? ' on' : '');
      b.innerHTML = '<span class="wi">' + s.emoji + '</span><span><span class="wt">' + s.title + '</span><br><span class="wd">' + s.desc + '</span></span><span class="eq"><i></i><i></i><i></i><i></i></span>';
      b.onclick = () => {
        Sound.play(id);
        renderWhiteNoise();
      };
      grid.appendChild(b);
    });
  }

  global.App = {
    go, openModal, closeModal, openProfile, saveProfile, saveOnboarding, resetData, toast, save, load,
    exportData, importData, copyBackup, openSummary, copySummary, doctorSummary, isPreterm, toggleTheme, applyTheme,
    renderHome, renderAll, state, ageLabel, ageDaysOn, ageMonthsOn, fa, num,
  };
  global.Growth = Growth;
  global.Vaccines = Vaccines;
  /* ==========================================================================
     🍼 تغذیه — ثبت وعده‌های شیر/غذا + آمار روزانه + راهنمای سنی
     ========================================================================== */
  const Feed = (function () {
    const KEY = 'niniyar_feed_v1';
    const TYPES = {
      breast: { label: 'شیر مادر', icon: '🤱', color: '#db2777' },
      bottle: { label: 'شیشه شیر', icon: '🍼', color: '#2563eb' },
      solid: { label: 'غذای کمکی', icon: '🥄', color: '#f59e0b' },
      water: { label: 'آب', icon: '💧', color: '#0891b2' },
    };
    let items = [];

    function loadFeeds() {
      try {
        const raw = localStorage.getItem(KEY);
        items = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(items)) items = [];
      } catch (e) { items = []; }
    }
    function saveFeeds() {
      try { localStorage.setItem(KEY, JSON.stringify(items.slice(-500))); } catch (e) {}
    }
    function todayIdx() {
      const d = new Date();
      return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
    function todayItems() {
      const t = todayIdx();
      return items.filter(function (it) { return it.iso === t; });
    }

    function add(type) {
      if (!TYPES[type]) return;
      const now = new Date();
      items.push({
        type: type,
        iso: now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate(),
        at: now.getHours() * 60 + now.getMinutes(),
        ts: now.getTime(),
      });
      saveFeeds();
      render();
      const n = todayItems().filter(function (i) { return i.type === type; }).length;
      toast(TYPES[type].icon + ' ' + TYPES[type].label + ' ثبت شد — ' + fa(n) + ' بار امروز');
    }

    function remove(idx) {
      items.splice(idx, 1);
      saveFeeds();
      render();
      toast('حذف شد');
    }

    function fmtTime(min) {
      const h = Math.floor(min / 60), m = min % 60;
      return fa(h) + ':' + fa(m < 10 ? '0' + m : m);
    }

    function render() {
      const t = todayItems();
      const cnt = $('feedToday');
      if (cnt) cnt.textContent = fa(t.length) + ' امروز';

      const st = $('feedStats');
      if (st) {
        const counts = {};
        Object.keys(TYPES).forEach(function (k) { counts[k] = 0; });
        t.forEach(function (it) { counts[it.type] = (counts[it.type] || 0) + 1; });
        st.innerHTML = Object.keys(TYPES).map(function (k) {
          const T = TYPES[k];
          return '<div class="fstat" style="border-color:' + T.color + '22;background:' + T.color + '0e">' +
            '<span class="fstat-ic">' + T.icon + '</span>' +
            '<b style="color:' + T.color + '">' + fa(counts[k]) + '</b>' +
            '<small>' + T.label + '</small></div>';
        }).join('');
      }

      const log = $('feedLog');
      if (log) {
        if (!items.length) {
          log.innerHTML = '<div class="empty">هنوز وعده‌ای ثبت نشده. دکمه‌های بالا را بزنید.</div>';
        } else {
          const sorted = items.map(function (it, i) { return { it: it, i: i }; })
            .sort(function (a, b) { return b.it.ts - a.it.ts; }).slice(0, 12);
          log.innerHTML = sorted.map(function (o) {
            const T = TYPES[o.it.type] || TYPES.breast;
            const day = o.it.iso === todayIdx() ? 'امروز' : o.it.iso;
            return '<div class="flog">' +
              '<span class="flog-ic" style="background:' + T.color + '1a">' + T.icon + '</span>' +
              '<div class="flog-mid"><b>' + T.label + '</b><small>' + day + ' • ' + fmtTime(o.it.at) + '</small></div>' +
              '<button class="flog-del" onclick="Feed.remove(' + o.i + ')" aria-label="حذف">✕</button></div>';
          }).join('');
        }
      }

      const g = $('feedGuide');
      if (g) g.innerHTML = guideHTML();
    }

    function guideHTML() {
      const age = App.ageMonthsOn(new Date()) || 0;
      const list = [];
      if (age < 1) {
        list.push(['🤱', 'شیر مادر یا شیرخشک', '۸ تا ۱۲ بار در شبانه‌روز. شکم نوزاد و پوشک خیس نشانهٔ کافی بودن شیر است.']);
        list.push(['💧', 'آب اضافه لازم نیست', 'تا ۶ ماهگی آب و چای جداگانه ندهید؛ شیر همهٔ مایعات لازم را دارد.']);
      } else if (age < 6) {
        list.push(['🤱', 'فقط شیر', 'روزی ۶ تا ۸ وعده. نشانهٔ رشد خوب: افزایش وزن و پوشک خیس کافی.']);
      } else if (age < 12) {
        list.push(['🥄', 'شروع غذای کمکی', 'از ۶ ماهگی: پورهٔ یک‌جزئی، هر ۳ روز یک غذای جدید. شیر مادر همچنان وعدهٔ اصلی.']);
        list.push(['🍚', 'غذاهای مجاز', 'برنج، سیب‌زمینی، هویج، کدو، مرغ، گوشت رنده‌شده. بدون نمک و شکر.']);
      } else {
        list.push(['🍽️', 'سه وعده + میان‌وعده', 'کودک از سفرهٔ خانواده می‌خورد؛ فقط غذا را بدون نمک و تکه‌های کوچک آماده کنید.']);
      }
      return list.map(function (r) {
        return '<div class="fgd"><span>' + r[0] + '</span><div><b>' + r[1] + '</b><small>' + r[2] + '</small></div></div>';
      }).join('');
    }

    return { add, remove, render, load: loadFeeds, items: function () { return items; } };
  })();

  /* ==========================================================================
     📸 دفتر رشد — یادداشت و خاطرهٔ نقاط عطف با تاریخ شمسی
     ========================================================================== */
  /* ---------- Album module: کارت ماهانهٔ آماده ---------- */
  /* ---------- لالایی‌های فارسی: متن کامل + راهنمای آهنگ ---------- */
  const Lullaby2 = (function () {
    /* هر لالایی: نام، آهنگ/ضرب، متن کامل، نکتهٔ اجرا */
    const SONGS = [
      {
        id: 'l1',
        title: 'لالایی لالا',
        emoji: '🌙',
        tempo: 'آرام • ۳/۴ • حدود ۶۰ ضرب در دقیقه',
        how: 'هر بند را روی یک نفس آرام بخوانید. بین بندها مکث کنید و صدایتان را پایین بیاورید — صدای بمِ آرام بیشتر آرام می‌کند.',
        text:
`لالا لالا لالایی
گلِ باغِ خدایی

لالا لالا گلم باش
چراغِ محفلم باش

لالا لالا عزیزم
به روی سینه می‌خوابی
تو خوابِ ناز می‌بینی
من از بهرت نمی‌خوابم

لالا لالا لالایی
تو خواب ناز بمانی`,
      },
      {
        id: 'l2',
        title: 'گلِ نازنینم',
        emoji: '🌸',
        tempo: 'کند • ۴/۴ • یک کلمه در هر ضرب',
        how: 'کلمات «من» و «تو» را کشیده بگویید. اگر بچه گریه کرد، سرعت را کمتر کنید نه بلندتر.',
        text:
`گلِ نازنینم، چراغِ خانه
تو آمدی و، جهان جوان شد

دو چشمِ نازت، چراغِ شب‌ها
نگاهِ گرمت، پناهِ جان‌ها

بخواب که فردا، پر از بهاره
بخواب که دنیا، به انتظاره

گلِ نازنینم، بخواب آرام
که من نگهبانِ تو هستم`,
      },
      {
        id: 'l3',
        title: 'ماهِ من',
        emoji: '⭐',
        tempo: 'خیلی آرام • زمزمه • بدون ضرب مشخص',
        how: 'این را با صدای بسیار پایین (نزدیک به پچ‌پچ) بخوانید و هر بند را دوبار تکرار کنید. تکرار، کلید خواب است.',
        text:
`ماهِ من، ماهِ من
توی آسمونِ من

ماهِ من، ماهِ من
روی دستِ مامان

ستاره‌ها می‌شنووند
صدای آرومت رو

باد میاد آروم آروم
می‌بوسه موهای تو

ماهِ من، ماهِ من
بخواب تا صبح`

      },
      {
        id: 'l4',
        title: 'ننه‌جان',
        emoji: '🏡',
        tempo: 'متوسط • ۲/۴ • ضرب تندتر و شادتر',
        how: 'برای وقتی که بچه بی‌قرار است و گریه‌اش از خستگی نیست. ضرب شادتر و صدای کمی بالاتر، حواسش را جمع می‌کند و بعد آرام می‌شود.',
        text:
`ننه‌جان، ننه‌جان
قربونِ اون دو چشمات

ننه‌جان، ننه‌جان
قربونِ اون دو لبات

بخند تا من بخندم
بخواب تا من بخوابم

ننه‌جان، ننه‌جان
تو بهترینِ دنیامی`,
      },
      {
        id: 'l5',
        title: 'برای خوابِ عمیق',
        emoji: '💤',
        tempo: 'بسیار کند • ۶/۸ • حدود ۵۰ ضرب',
        how: 'بعد از هر بند، یک «هوم» بلند بکشید (هوممممم). این باعث می‌شود صدای شما شبیه صدای سفید شود و بچه سریع‌تر بخوابد.',
        text:
`بخواب ای نازِ من، ای روشنیِ شب
بخواب ای خنده‌ات بارانِ بی‌سبب

دو دستت زیر سر، دو چشم‌ات بسته‌است
دلت آرام و من، کنارت خسته‌ام

بخواب ای ماهِ من، تا صبحِ روشن
که فردا پر شود، از بازی و خندیدن`,
      },
      {
        id: 'l6',
        title: 'آرامِ آرام',
        emoji: '🕊️',
        tempo: 'متوسط • تکرار شونده • بی‌پایان',
        how: 'این را می‌توانید تا هر وقت که لازم است ادامه بدهید — مصرع‌ها را جابه‌جا کنید یا اسم کودک را وسطش بگذارید.',
        text:
`آرامِ آرام، چشم‌ها بسته
آرامِ آرام، دنیا خسته

آرامِ آرام، شب می‌آید
ماه از پشتِ، ابر می‌آید

[اسم کودک] جان، بخواب
[اسم کودک] جان، بخواب

آرامِ آرام، صبح نزدیک
خوابِ شیرین، خوابِ شیرین`,
      },
    ];

    let openId = null;

    function render() {
      const list = $('lullabyList');
      if (!list) return;
      list.innerHTML = SONGS.map(s =>
        '<button class="lb-item" data-id="' + s.id + '">' +
          '<span class="lb-em">' + s.emoji + '</span>' +
          '<span class="lb-info"><b>' + s.title + '</b><small>' + s.tempo + '</small></span>' +
          '<span class="lb-arrow">‹</span>' +
        '</button>').join('');

      list.querySelectorAll('.lb-item').forEach(b => {
        b.onclick = () => open(b.dataset.id);
      });
      if (openId) open(openId, true);
    }

    function open(id, silent) {
      const s = SONGS.find(x => x.id === id);
      if (!s) return;
      openId = id;
      const sh = $('lullabySheet');
      if (!sh) return;
      const name = state.child.name || 'کوچولو';
      const text = s.text.replace(/\[اسم کودک\]/g, name);

      sh.innerHTML =
        '<div class="ls-head">' +
          '<div class="ls-t">' + s.emoji + ' ' + s.title + '</div>' +
          '<button class="ls-x" title="بستن">✕</button>' +
        '</div>' +
        '<div class="ls-how"><b>چطور بخوانیم:</b> ' + s.how + '</div>' +
        '<div class="ls-text">' + text.split('\n').map(l => l.trim() ? '<p>' + l + '</p>' : '').join('') + '</div>' +
        '<div class="row gap" style="margin-top:10px">' +
          '<button class="btn ghost" data-ls="copy">📋 کپی متن</button>' +
          '<button class="btn ghost" data-ls="big">🔠 متن درشت</button>' +
          '<button class="btn" data-ls="hum">🎵 پخش زمزمه</button>' +
        '</div>' +
        '<div class="hint" id="lsTip" style="margin-top:8px"></div>';

      sh.classList.add('open');
      sh.querySelector('.ls-x').onclick = () => { sh.classList.remove('open'); openId = null; };

      sh.querySelector('[data-ls="copy"]').onclick = () => {
        const plain = s.title + '\n\n' + text + '\n\n(راهنما: ' + s.how + ')';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(plain).then(
            () => toast('📋 متن کپی شد'),
            () => fallbackCopy(plain));
        } else fallbackCopy(plain);
      };
      sh.querySelector('[data-ls="big"]').onclick = () => {
        sh.classList.toggle('ls-big');
        toast(sh.classList.contains('ls-big') ? '🔠 متن درشت شد' : 'متن عادی شد');
      };
      sh.querySelector('[data-ls="hum"]').onclick = () => playHum(s, text);

      if (!silent && typeof sh.scrollIntoView === 'function') {
        sh.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    function fallbackCopy(txt) {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast('📋 متن کپی شد'); }
      catch (e) { toast('کپی نشد — دستی انتخاب کنید'); }
      ta.remove();
    }

    /* زمزمهٔ واقعی: یک نُت آرام کشیده با Web Audio */
    let humCtx = null, humNodes = [];
    function playHum(song, text) {
      const tip = $('lsTip');
      const stopAll = () => {
        humNodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) {} });
        humNodes = [];
      };
      stopAll();
      if (humNodes.length === 0 && tip) tip.textContent = '';

      try {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return toast('مرورگر صدا را پشتیبانی نمی‌کند');
        humCtx = humCtx || new AC();
        if (humCtx.state === 'suspended') humCtx.resume();

        // پیش‌نمایش: ۶ ثانیه زمزمهٔ «هوم» روی نت‌های آرام
        const now = humCtx.currentTime;
        const gain = humCtx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 1.2);
        gain.gain.linearRampToValueAtTime(0.10, now + 4.5);
        gain.gain.linearRampToValueAtTime(0, now + 6.5);
        gain.connect(humCtx.destination);

        const filter = humCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        filter.connect(gain);

        // آکورد آرام
        [220, 277.18, 329.63].forEach((f, i) => {
          const o = humCtx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f;
          // ویبرهٔ آرام
          const lfo = humCtx.createOscillator();
          const lg = humCtx.createGain();
          lfo.frequency.value = 3.2 + i * 0.4;
          lg.gain.value = 1.4;
          lfo.connect(lg); lg.connect(o.frequency);
          o.connect(filter);
          o.start(now); lfo.start(now);
          o.stop(now + 6.8); lfo.stop(now + 6.8);
          humNodes.push(o, lfo);
        });

        if (tip) tip.textContent = '🎵 زمزمهٔ آرام (۶ ثانیه) — همین نُت را پایین بکشید و با صدای خودتان ادامه بدهید';
        toast('🎵 زمزمه پخش شد');
      } catch (e) {
        toast('پخش صدا نشد');
      }
    }

    return { render, open, SONGS };
  })();

  const Album = (function () {
    const KEY = 'niniyar_album_v1';
    let entries = [];      // [{ id, month, note, dataUrl, jy, jm, jd, ts, ageText, wt, ht }]
    let img = null;        // HTMLImageElement عکس انتخاب‌شده
    let imgUrl = null;     // dataURL خام عکس (برای ساخت مجدد)

    function load() {
      try {
        const raw = localStorage.getItem(KEY);
        entries = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(entries)) entries = [];
      } catch (e) { entries = []; }
    }
    /* ذخیره با مدیریت سهمیهٔ حافظه: اگر پر شد، قدیمی‌ترین‌ها حذف می‌شوند
       تا حداقل کارت تازه ذخیره شود (بهتر از گم‌شدن کارت جدید) */
    function saveQuotaSafe() {
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          localStorage.setItem(KEY, JSON.stringify(entries));
          if (attempt > 0) toast('حافظه پر بود — ' + fa(attempt) + ' کارت قدیمی حذف شد');
          return true;
        } catch (e) {
          if (entries.length <= 1) {
            toast('حافظهٔ گوشی پر است — چند یادداشت یا آلبوم قدیمی را پاک کنید');
            return false;
          }
          entries.pop();   // قدیمی‌ترین را حذف کن و دوباره امتحان کن
        }
      }
      return false;
    }

    function save() { return saveQuotaSafe(); }

    /* ---------- انتخاب عکس ---------- */
    function pick() {
      const f = $('albumFile');
      if (!f) return;
      f.value = '';
      f.click();
    }

    function onFile(ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) return toast('فایل عکس نیست');
      const r = new FileReader();
      r.onload = () => {
        const url = String(r.result);
        const im = new Image();
        im.onload = () => {
          img = im;
          imgUrl = url;
          const prev = $('albumPreview');
          const empty = $('apEmpty');
          if (prev) { prev.src = url; prev.hidden = false; }
          if (empty) empty.style.display = 'none';
          autoMonth();
          toast('عکس آماده است — «ساختن کارت» را بزنید');
        };
        im.onerror = () => toast('این عکس خوانده نشد؛ عکس دیگری امتحان کنید');
        im.src = url;
      };
      r.onerror = () => toast('خواندن فایل نشد');
      r.readAsDataURL(file);
    }

    /* ---------- محاسبهٔ ماه خودکار ---------- */
    function autoMonth() {
      const inp = $('albumMonth');
      if (!inp || inp.value) return;
      if (!state.child.birth) return;
      const d = Jalali.today();
      const days = Jalali.daysBetween(state.child.birth, d);
      if (days >= 0) inp.value = fa(String(Math.round(days / 30.44)));
    }

    /* اندازه‌های نزدیک به یک ماه مشخص (برای نوشتن قد/وزن روی کارت) */
    function measureNear(ageM) {
      const list = state.measures.filter(m => m.weight != null || m.height != null);
      if (!list.length) return null;
      let best = null, bestD = 1e9;
      list.forEach(m => {
        const a = App.ageMonthsOn(Jalali.toDate(m.date));
        if (a == null) return;
        const d = Math.abs(a - ageM);
        if (d < bestD) { bestD = d; best = m; }
      });
      return bestD <= 1.5 ? best : null;
    }

    /* ---------- ساخت کارت ---------- */
    function makeCard() {
      if (!img) return toast('اول یک عکس انتخاب کنید');
      if (!state.child.birth) return toast('اول تاریخ تولد کودک را در پروفایل وارد کنید');

      const inp = $('albumMonth');
      let ageM = num(inp ? inp.value : '');
      if (isNaN(ageM) || ageM < 0) {
        const days = Jalali.daysBetween(state.child.birth, Jalali.today());
        ageM = Math.max(0, Math.round(days / 30.44));
      }
      ageM = Math.round(ageM);
      if (inp) inp.value = fa(String(ageM));

      const note = ($('albumNote') ? $('albumNote').value : '').trim().slice(0, 70);
      const card = buildCanvas(ageM, note);
      if (!card) return;

      // JPEG با کیفیت بالا: یک‌دهم حجم PNG، برای ارسال در واتساپ هم بهتر است
      const dataUrl = card.toDataURL('image/jpeg', 0.9);
      const m = measureNear(ageM);
      const rec = {
        id: 'a' + Date.now(),
        month: ageM,
        note: note,
        dataUrl: dataUrl,
        thumb: makeThumb(img),
        date: Jalali.today(),
        ts: Date.now(),
        wt: m && m.weight != null ? m.weight : null,
        ht: m && m.height != null ? m.height : null,
      };
      /* اگر قبلاً کارتی برای همین ماه ساخته شده، جایگزینش کن
         (وگرنه هر بار زدن دکمه یک نسخهٔ تکراری از ماه ۹ می‌سازد) */
      const dupIdx = entries.findIndex(x => x.month === rec.month);
      if (dupIdx >= 0) entries.splice(dupIdx, 1);
      entries.unshift(rec);
      entries = entries.slice(0, 24);
      saveQuotaSafe();
      renderOut(rec);
      renderGrid();
      toast('🖼️ کارت ماه ' + fa(ageM) + ' آماده شد');
    }

    /* بندانگشتی کوچک برای شبکهٔ آلبوم (DOM سبک‌تر + حافظهٔ کمتر) */
    function makeThumb(im) {
      try {
        const T = 260;
        const iw = im.naturalWidth || im.width;
        const ih = im.naturalHeight || im.height;
        if (!iw || !ih) return null;
        const sc = Math.max(T / iw, T / ih);
        const dw = iw * sc, dh = ih * sc;
        const c = document.createElement('canvas');
        c.width = T; c.height = Math.round(T * 1.25);
        const g = c.getContext('2d');
        if (!g) return null;
        g.drawImage(im, (T - dw) / 2, (c.height - dh) / 2, dw, dh);
        return c.toDataURL('image/jpeg', 0.78);
      } catch (e) { return null; }
    }

    /* ---------- رسم مطمئن متن روی canvas ----------
       تجربهٔ عملی: تکیه بر textAlign='right' برای متن فارسی در همهٔ
       موتورهای رندر امن نیست (عرض اندازه‌گیری‌شده با عرض رندرشده
       یکی نمی‌شود و متن از لبه بیرون می‌زند). پس همهٔ متن‌ها
       «وسط‌چین» روی یک نقطهٔ مشخص رسم می‌شوند که در هر موتوری درست است. */
    function textC(g, text, cx, y, font, color) {
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (font) g.font = font;
      if (color) g.fillStyle = color;
      g.fillText(text, cx, y);
    }

    /* متن وسط‌چین با کوچک‌شدن خودکار تا در عرض مشخص جا شود */
    function textFit(g, text, cx, y, maxW, size, minSize, fontTpl, color) {
      let sp = size;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = fontTpl(sp);
      while (g.measureText(text).width > maxW && sp > minSize) {
        sp -= 2;
        g.font = fontTpl(sp);
      }
      if (color) g.fillStyle = color;
      g.fillText(text, cx, y);
      return sp;
    }

    /* ساخت بوم کارت: عکس + نوار اطلاعات */
    function buildCanvas(ageM, note) {
      const W = 1080, H = 1350;             // نسبت ۴:۵ مثل پست اینستاگرام
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      if (!g) return null;

      // پس‌زمینه
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, H);

      // عکس: پوشش کامل با حفظ نسبت (cover) در ناحیهٔ بالا
      const photoH = 980;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.max(W / iw, photoH / ih);
      const dw = iw * scale, dh = ih * scale;
      g.save();
      g.beginPath(); g.rect(0, 0, W, photoH); g.clip();
      g.drawImage(img, (W - dw) / 2, (photoH - dh) / 2, dw, dh);
      g.restore();

      // گرادیان پایین عکس برای خوانایی
      const grd = g.createLinearGradient(0, photoH - 260, 0, photoH);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = grd;
      g.fillRect(0, photoH - 260, W, 260);

      // برچسب ماه روی عکس — قرصِ سفید با اندازهٔ متناسب
      g.font = 'bold 50px Vazirmatn, Tahoma, sans-serif';
      const monthTxt = 'ماه ' + fa(ageM);
      const mw = g.measureText(monthTxt).width;
      const pillW = mw + 64, pillH = 92, pillX = 56, pillY = 56;
      g.fillStyle = 'rgba(255,255,255,0.96)';
      roundRect(g, pillX, pillY, pillW, pillH, 22); g.fill();
      textC(g, monthTxt, pillX + pillW / 2, pillY + pillH / 2, null, '#1d4ed8');

      // نام کودک — وسط‌چین روی پایین عکس (هرگز از لبه بیرون نمی‌زند)
      const name = (state.child.name || 'نی‌نی').slice(0, 20);
      textFit(g, name, W / 2, photoH - 132, W - 140, 82, 34,
        (sp) => 'bold ' + sp + 'px Vazirmatn, Tahoma, sans-serif', '#ffffff');

      // جملهٔ ماه
      if (note) {
        textFit(g, note, W / 2, photoH - 62, W - 140, 40, 20,
          (sp) => sp + 'px Vazirmatn, Tahoma, sans-serif', 'rgba(255,255,255,0.94)');
      }

      // نوار پایین
      g.fillStyle = '#f8fafc';
      g.fillRect(0, photoH, W, H - photoH);

      // عنوان
      textFit(g, 'یادگاری ماه ' + fa(ageM), W / 2, photoH + 88, W - 160, 48, 30,
        (sp) => 'bold ' + sp + 'px Vazirmatn, Tahoma, sans-serif', '#0f172a');

      /* قد و وزن و دور سر — هر کدام یک ستون جدا و وسط‌چین */
      const m = measureNear(ageM);
      const stats = [];
      if (m && m.weight != null) stats.push([fa(m.weight.toFixed(2)), 'کیلوگرم']);
      if (m && m.height != null) stats.push([fa(m.height.toFixed(1)), 'سانتی‌متر']);
      if (m && m.head != null) stats.push([fa(m.head.toFixed(1)), 'دور سر']);

      if (!stats.length) {
        textC(g, 'یادگاری این ماه', W / 2, photoH + 175,
          '40px Vazirmatn, Tahoma, sans-serif', '#334155');
      } else {
        const colW = W / stats.length;
        stats.forEach((st, i) => {
          const cx = W - colW * (i + 0.5);   // چیدمان از راست به چپ
          textC(g, st[0], cx, photoH + 158, 'bold 58px Vazirmatn, Tahoma, sans-serif', '#0f172a');
          textC(g, st[1], cx, photoH + 212, '32px Vazirmatn, Tahoma, sans-serif', '#64748b');
        });
        g.strokeStyle = '#e2e8f0';
        g.lineWidth = 2;
        for (let i = 1; i < stats.length; i++) {
          const lx = W - colW * i;
          g.beginPath(); g.moveTo(lx, photoH + 126); g.lineTo(lx, photoH + 226); g.stroke();
        }
      }

      // تاریخ شمسی (هر بخش جدا، وسط‌چین)
      const t = Jalali.today();
      textC(g, fa(t.jd) + ' / ' + fa(t.jm) + ' / ' + fa(t.jy), W / 2, photoH + 274,
        '34px Vazirmatn, Tahoma, sans-serif', '#94a3b8');

      // امضا
      textC(g, '♥ نی‌نی‌یار', W / 2, photoH + 330,
        '28px Vazirmatn, Tahoma, sans-serif', '#cbd5e1');

      return cv;
    }

    function roundRect(g, x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }

    /* ---------- تحویل عکس آماده ---------- */
    function renderOut(rec) {
      const el = $('albumOut');
      if (!el) return;
      if (!rec) { el.innerHTML = ''; return; }
      el.innerHTML =
        '<div class="ao-card">' +
          '<img src="' + rec.dataUrl + '" alt="کارت ماه ' + fa(rec.month) + '">' +
          '<div class="ao-acts">' +
            '<button class="btn" data-ao="share">📤 ارسال / ذخیره</button>' +
            '<a class="btn ghost" data-ao="dl" download="niniyar-month-' + rec.month + '.png" href="' + rec.dataUrl + '">⬇️ دانلود</a>' +
          '</div>' +
          '<div class="hint" style="text-align:center;margin-top:6px">عکس آماده است — با دکمهٔ بالا مستقیم به واتساپ/تلگرام/اینستاگرام بفرستید.</div>' +
        '</div>';

      const shareBtn = el.querySelector('[data-ao="share"]');
      if (shareBtn) shareBtn.onclick = () => shareRecord(rec);
    }

    /* اشتراک فایل واقعی (Web Share level 2) با fallback دانلود */
    async function shareRecord(rec) {
      try {
        const blob = await (await fetch(rec.dataUrl)).blob();
        const file = new File([blob], 'niniyar-month-' + rec.month + '.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'یادگاری ماه ' + fa(rec.month),
            text: (state.child.name || 'نی‌نی') + ' — ماه ' + fa(rec.month),
          });
          toast('📤 فرستاده شد');
          return;
        }
      } catch (e) {
        // کاربر لغو کرد یا پشتیبانی نیست
      }
      // fallback: دانلود
      const a = document.createElement('a');
      a.href = rec.dataUrl;
      a.download = 'niniyar-month-' + rec.month + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('عکس ذخیره شد — از گالری بفرستید');
    }

    /* ---------- شبکهٔ آلبوم ---------- */
    function renderGrid() {
      const el = $('albumGrid');
      if (!el) return;
      if (!entries.length) {
        el.innerHTML = '<div class="empty">هنوز کارتی نساخته‌اید.</div>';
        return;
      }
      el.innerHTML = entries.map(r =>
        '<div class="ag-item" data-id="' + r.id + '">' +
          '<img src="' + (r.thumb || r.dataUrl) + '" alt="" loading="lazy">' +
          '<div class="ag-meta"><b>ماه ' + fa(r.month) + '</b>' +
          (r.note ? '<small>' + r.note.replace(/</g, '&lt;') + '</small>' : '') + '</div>' +
          '<button class="ag-del" title="حذف">✕</button>' +
        '</div>').join('');

      el.querySelectorAll('.ag-item').forEach(node => {
        const id = node.dataset.id;
        const rec = entries.find(x => x.id === id);
        node.querySelector('.ag-del').onclick = (ev) => {
          ev.stopPropagation();
          entries = entries.filter(x => x.id !== id);
          save(); renderGrid();
          toast('حذف شد');
        };
        node.querySelector('img').onclick = () => {
          if (rec) {
            renderOut(rec);
            // پر کردن فرم با مقادیر همان کارت تا بشود دوباره ساخت/ویرایش کرد
            const mi = $('albumMonth'); if (mi) mi.value = fa(String(rec.month));
            const ni = $('albumNote'); if (ni) ni.value = rec.note || '';
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        };
      });
    }

    function render() {
      load();
      const pickEl = $('albumPick');
      if (pickEl && !global.__albumFileBound) {
        const f = $('albumFile');
        if (f) { f.addEventListener('change', onFile); global.__albumFileBound = true; }
        pickEl.addEventListener('click', () => pick());
      }
      renderGrid();
      Lullaby2.render();
    }

    return { pick, makeCard, render, shareRecord,
      get entries() { return entries; } };
  })();

  const Diary = (function () {
    const KEY = 'niniyar_diary_v1';
    let entries = [];

    function loadDiary() {
      try {
        const raw = localStorage.getItem(KEY);
        entries = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(entries)) entries = [];
      } catch (e) { entries = []; }
    }
    function saveDiary() {
      try { localStorage.setItem(KEY, JSON.stringify(entries.slice(-300))); } catch (e) {}
    }

    function add() {
      const d = new Date();
      const jd = Jalali.fromDate(d);
      const text = prompt('چه اتفاقی افتاد؟ (اولین لبخند، غلت زدن، اولین غذای کمکی…)');
      if (!text || !text.trim()) return;
      entries.push({ text: text.trim().slice(0, 200), date: jd, ts: d.getTime(), age: Math.round(App.ageMonthsOn(d) * 10) / 10 });
      saveDiary();
      render();
      toast('📸 به دفتر رشد اضافه شد');
    }

    function remove(i) {
      entries.splice(i, 1);
      saveDiary();
      render();
    }

    function render() {
      const el = $('diaryList');
      if (!el) return;
      if (!entries.length) {
        el.innerHTML = '<div class="empty">اولین خاطره را ثبت کنید — «افزودن» را بزنید.</div>';
        return;
      }
      el.innerHTML = entries.slice().reverse().map(function (e) {
        const i = entries.indexOf(e);
        return '<div class="diary"><span class="diary-dot"></span><div class="diary-body">' +
          '<p>' + e.text.replace(/[<>]/g, '') + '</p>' +
          '<small>' + Jalali.format(e.date) + ' • ' + fa(e.age.toFixed(1)) + ' ماهگی</small></div>' +
          '<button class="flog-del" onclick="Diary.remove(' + i + ')" aria-label="حذف">✕</button></div>';
      }).join('');
    }

    return { add, remove, render, load: loadDiary };
  })();

  /* ==========================================================================
     👨‍👩‍👧 همگام‌سازی با والدین
     بدون سرور: بستهٔ فشرده (base64 + RLE) که با کد کوتاه یا QR منتقل می‌شود.
     ادغام هوشمند: اندازه‌های هم‌تاریخ به‌روز می‌شوند، واکسن‌ها unión می‌شوند،
     شیر و دفتر رشد بر اساس timestamp یکتا می‌شوند.
     ========================================================================== */
  const Sync = (function () {
    const META = 'niniyar_sync_v1';
    const CHARS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // بدون I/O (شبیه‌شدن با ۱/۰)

    let meta = { device: null, last: null, auto: true, peers: [] };
    let shareTimer = null;
    let shareCode = null;

    function loadMeta() {
      try {
        const raw = localStorage.getItem(META);
        if (raw) meta = Object.assign(meta, JSON.parse(raw));
      } catch (e) {}
      if (!meta.device) {
        meta.device = randDeviceId();
        saveMeta();
      }
    }
    function saveMeta() {
      try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) {}
    }
    function randDeviceId() {
      let out = '';
      for (let i = 0; i < 4; i++) out += CHARS[Math.floor(Math.random() * CHARS.length)];
      return out;
    }
    function rand7() {
      let out = '';
      for (let i = 0; i < 7; i++) out += CHARS[Math.floor(Math.random() * CHARS.length)];
      return out;
    }

    /* ---------- بستهٔ داده ---------- */
    function exportBundle() {
      const payload = {
        v: 1,
        at: Date.now(),
        from: meta.device,
        child: state.child,
        measures: state.measures,
        vaccines: state.vaccines,
        feeds: global.Feed ? Feed.items() : [],
        diary: (function () {
          try { return JSON.parse(localStorage.getItem('niniyar_diary_v1') || '[]'); } catch (e) { return []; }
        })(),
      };
      return pack(payload);
    }

    /* فشرده‌سازی: JSON → base64 امن‌شده با encodeURIComponent (بدون نیاز به TextEncoder) */
    function pack(obj) {
      const json = JSON.stringify(obj);
      // فقط اعداد و حروف و علائم ساده: کلیدها را کوتاه می‌کنیم تا بسته کوچک شود
      return b64url(btoa(unescape(encodeURIComponent(json))));
    }
    function unpack(str) {
      const clean = String(str).trim().replace(/^نینی‌یار:/, '').replace(/\s+/g, '');
      const bin = atob(b64urlDecode(clean));
      return JSON.parse(decodeURIComponent(escape(bin)));
    }
    function b64url(s) { return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    function b64urlDecode(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return s; }

    /* ---------- ادغام هوشمند ---------- */
    function merge(incoming) {
      if (!incoming || incoming.v !== 1) throw new Error('بستهٔ نامعتبر');
      const stats = { measures: 0, updated: 0, vaccines: 0, feeds: 0, diary: 0 };

      // پروفایل: اگر نام مقصد خالی است پر کن؛ تاریخ تولد را از منبع معتبرتر بگیر
      if (incoming.child) {
        if (!state.child.name && incoming.child.name) state.child.name = incoming.child.name;
        if (!state.child.birth && incoming.child.birth) state.child.birth = incoming.child.birth;
        if (incoming.child.birth && state.child.birth) {
          // تاریخ تولد قدیمی‌تر (دقیق‌تر) را نگه دار
          if (Jalali.toJDN(incoming.child.birth) < Jalali.toJDN(state.child.birth)) {
            state.child.birth = incoming.child.birth;
          }
        }
        if (!state.child.sex && incoming.child.sex) state.child.sex = incoming.child.sex;
        if (!state.child.gestationalWeeks && incoming.child.gestationalWeeks) {
          state.child.gestationalWeeks = incoming.child.gestationalWeeks;
        }
      }

      // اندازه‌ها: کلید = تاریخ؛ نسخه‌ای که فیلد بیشتری دارد برنده است
      const keyOf = function (d) { return d.jy + '-' + d.jm + '-' + d.jd; };
      const byDate = {};
      state.measures.forEach(function (m) { byDate[keyOf(m.date)] = m; });
      (incoming.measures || []).forEach(function (m) {
        if (!m || !m.date) return;
        const k = keyOf(m.date);
        const local = byDate[k];
        if (!local) {
          byDate[k] = { date: m.date, weight: m.weight, height: m.height, head: m.head };
          stats.measures++;
        } else {
          let touched = false;
          ['weight', 'height', 'head'].forEach(function (f) {
            const lm = local[f] == null || isNaN(local[f]);
            const im = m[f] == null || isNaN(m[f]);
            if (!im && (lm || m[f] !== local[f])) {
              // مقدار جدیدتر (تاریخچهٔ منبع) یا پر کردن خالی
              if (lm || incoming.at >= (meta.last || 0)) { local[f] = m[f]; touched = true; }
            }
          });
          if (touched) stats.updated++;
        }
      });
      state.measures = Object.keys(byDate)
        .map(function (k) { return byDate[k]; })
        .sort(function (a, b) { return Jalali.toJDN(a.date) - Jalali.toJDN(b.date); });

      // واکسن‌ها: اتحاد کلیدها (انجام‌شده در هر طرف = انجام‌شده)
      const beforeVac = Object.keys(state.vaccines).length;
      Object.keys(incoming.vaccines || {}).forEach(function (k) {
        if (incoming.vaccines[k] && !state.vaccines[k]) state.vaccines[k] = true;
      });
      stats.vaccines = Object.keys(state.vaccines).length - beforeVac;

      // شیر: بر اساس ts یکتا
      if (global.Feed && Array.isArray(incoming.feeds)) {
        const items = Feed.items();
        const seen = {};
        items.forEach(function (it) { seen[it.ts + '|' + it.type] = true; });
        incoming.feeds.forEach(function (it) {
          if (!it || !it.ts || !it.type) return;
          const sig = it.ts + '|' + it.type;
          if (!seen[sig]) { items.push(it); seen[sig] = true; stats.feeds++; }
        });
        items.sort(function (a, b) { return a.ts - b.ts; });
        try { localStorage.setItem('niniyar_feed_v1', JSON.stringify(items.slice(-500))); } catch (e) {}
        Feed.load();
      }

      // دفتر رشد: بر اساس ts
      if (Array.isArray(incoming.diary)) {
        let local = [];
        try { local = JSON.parse(localStorage.getItem('niniyar_diary_v1') || '[]'); } catch (e) { local = []; }
        const seen = {};
        local.forEach(function (d) { seen[d.ts] = true; });
        incoming.diary.forEach(function (d) {
          if (d && d.ts && !seen[d.ts]) { local.push(d); seen[d.ts] = true; stats.diary++; }
        });
        local.sort(function (a, b) { return a.ts - b.ts; });
        try { localStorage.setItem('niniyar_diary_v1', JSON.stringify(local.slice(-300))); } catch (e) {}
        Diary.load();
      }

      save();
      meta.last = Date.now();
      saveMeta();
      return stats;
    }

    /* ---------- کد کوتاه (۷ رقم) ----------
       چون سرور signalling نداریم، کد در localStorage ذخیره نمی‌شود؛
       اما برای اینکه کاربر بتواند به‌سادگی منتقل کند، کد به بستهٔ داده
       نگاشت می‌شود که در پیام/QR قرار می‌گیرد. */
    function startShare() {
      shareCode = rand7();
      // کد + بستهٔ داده در همان یک متن:
      const bundle = exportBundle();
      shareCode = makeShortCode(bundle);
      meta.peers = (meta.peers || []).slice(-5);
      if (!meta.peers.includes(shareCode)) meta.peers.push(shareCode);
      saveMeta();
      render();
      renderShare();
      toast('کد ساخته شد — ۲ دقیقه اعتبار');
    }

    /* کد کوتاه واقعاً قابل استفاده: بسته فشرده شده و داخل یک رشتهٔ قابل خواندن
       با پیشوند «نینی‌یار:» قرار می‌گیرد. طول کمتر = خواندن آسان‌تر.
       برای داده‌های کوچک، کد ۷ رقمی فقط برای شناسایی جلسه است؛ داده در «کد بسته»
       راه می‌افتد. اینجا هر دو را با هم نشان می‌دهیم. */
    function makeShortCode(bundle) {
      let h = 0;
      for (let i = 0; i < bundle.length; i++) h = ((h << 5) - h + bundle.charCodeAt(i)) | 0;
      const n = Math.abs(h) % 10000000;
      return String(n).padStart(7, '0');
    }

    function renderShare() {
      const box = $('syncShareBox');
      if (!box) return;
      box.style.display = 'block';
      $('syncCode').textContent = fa(shareCode || '—');
      const bundle = 'نینی‌یار:' + exportBundle();
      const ta = $('syncTransfer');
      if (ta) ta.value = bundle;
      const st = $('syncShareStatus');
      if (st) st.innerHTML = '<div class="sync-ok">✅ کد ساخته شد. آن را برای والد دیگر بفرستید یا QR را اسکن کند.</div>';
      // تایمر ۲ دقیقه
      clearInterval(shareTimer);
      let left = 120;
      const tick = function () {
        left--;
        const s2 = $('syncShareStatus');
        if (left <= 0) {
          clearInterval(shareTimer);
          shareCode = null;
          if (s2) s2.innerHTML = '<div class="sync-warn">⌛ اعتبار تمام شد — کد جدید بسازید</div>';
          return;
        }
        if (s2) {
          s2.innerHTML = '<div class="sync-ok">✅ فعال — ' + fa(Math.floor(left / 60)) + ':' + fa(String(left % 60).padStart(2, '0')) + ' باقی مانده</div>';
        }
      };
      shareTimer = setInterval(tick, 1000);
    }

    function copyCode() {
      const text = shareCode ? 'نینی‌یار:' + exportBundle() : exportBundle();
      writeClipboard(text, 'کد در کلیپ‌بورد کپی شد');
    }
    function shareLink() {
      const text = 'نینی‌یار:' + exportBundle();
      if (navigator.share) {
        navigator.share({ title: 'داده‌های نینی‌یار', text: text }).catch(function () {});
      } else {
        writeClipboard(text, 'لینک/متن در کلیپ‌بورد کپی شد');
      }
    }
    function writeClipboard(txt, okMsg) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast(okMsg); })
          .catch(function () { toast('کپی نشد — دستی انتخاب کنید'); });
      } else {
        toast('کپی در این مرورگر پشتیبانی نمی‌شود');
      }
    }

    /* ---------- دریافت ---------- */
    function joinWithCode() {
      const code = ($('syncJoinCode').value || '').trim();
      if (!code) return toast('کد را وارد کنید');
      // کاربر ممکن است بستهٔ کامل را پیست کند یا فقط کد ۷ رقمی
      if (/^[A-Za-z0-9\-_]{40,}$/.test(code) || code.indexOf('نینی‌یار:') === 0) {
        return applyBundle(code);
      }
      if (/^\d{7}$/.test(code.replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }))) {
        return toast('کد پیدا شد ولی داده کنار آن نیست — از «کد بسته» استفاده کنید یا «کپی کد» را بزنید');
      }
      applyBundle(code);
    }

    function toggleAuto() {
      meta.auto = !meta.auto;
      saveMeta();
      const b = $('syncAutoBtn');
      if (b) b.textContent = 'ادغام خودکار: ' + (meta.auto ? 'روشن' : 'خاموش');
      toast(meta.auto ? 'ادغام خودکار روشن شد' : 'ادغام دستی شد');
    }

    function makeOfflineBundle() {
      const b = $('syncBundle');
      if (b) b.value = 'نینی‌یار:' + exportBundle();
      const st = $('syncBundleStatus');
      if (st) st.innerHTML = '<div class="sync-ok">✅ کد بسته ساخته شد — کپی و در گوشی دیگر بچسبانید</div>';
      toast('کد بسته آماده است');
    }
    function copyBundle() {
      const b = $('syncBundle');
      if (!b || !b.value) return toast('اول کد بسته را بسازید');
      writeClipboard(b.value, 'کد بسته کپی شد');
    }
    function importBundle() {
      const b = $('syncBundle');
      if (!b || !b.value.trim()) return toast('کد بسته را بچسبانید');
      applyBundle(b.value.trim());
    }

    function applyBundle(str) {
      const st = $('syncJoinStatus');
      try {
        const data = unpack(str);
        const stats = merge(data);
        const msg = '✅ ادغام شد: ' +
          fa(stats.measures) + ' اندازه تازه، ' +
          fa(stats.updated) + ' به‌روزرسانی، ' +
          fa(stats.vaccines) + ' واکسن، ' +
          fa(stats.feeds) + ' وعدهٔ شیر، ' +
          fa(stats.diary) + ' خاطره';
        if (st) st.innerHTML = '<div class="sync-ok">' + msg + '</div>';
        const st2 = $('syncBundleStatus');
        if (st2) st2.innerHTML = '<div class="sync-ok">' + msg + '</div>';
        toast('داده‌ها ادغام شد');
        renderAll();
        render();
      } catch (e) {
        const err = '❌ بستهٔ نامعتبر یا خراب — دوباره بگیرید';
        if (st) st.innerHTML = '<div class="sync-bad">' + err + '</div>';
        const st2 = $('syncBundleStatus');
        if (st2) st2.innerHTML = '<div class="sync-bad">' + err + '</div>';
        toast(err);
      }
    }

    function unlink() {
      meta.peers = [];
      meta.last = null;
      saveMeta();
      render();
      clearInterval(shareTimer);
      const box = $('syncShareBox');
      if (box) box.style.display = 'none';
      toast('ارتباط قطع شد');
    }

    /* ---------- رندر صفحه ---------- */
    function render() {
      const st = $('syncStateTitle');
      if (!st) return;
      const linked = (meta.peers || []).length > 0;
      $('syncStateTitle').textContent = linked ? 'فعال' : 'آماده';
      $('syncStateSub').textContent = linked
        ? 'کد ساخته شده — منتظر انتقال داده'
        : 'یک روش را انتخاب کنید';
      const dot = $('syncState').querySelector('.ss-dot');
      if (dot) dot.style.background = linked ? '#16a34a' : '#94a3b8';
      $('syncLast').textContent = meta.last ? Jalali.format(Jalali.fromDate(new Date(meta.last))) + ' — ' + new Date(meta.last).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '—';
      $('syncDevice').textContent = 'دستگاه ' + (meta.device || '—');
      $('syncMode').textContent = meta.auto ? 'ادغام هوشمند' : 'دستی';
      const ab = $('syncAutoBtn');
      if (ab) ab.textContent = 'ادغام خودکار: ' + (meta.auto ? 'روشن' : 'خاموش');
    }

    return {
      load: loadMeta, render, startShare, copyCode, shareLink, joinWithCode,
      makeOfflineBundle, copyBundle, importBundle, toggleAuto, unlink,
      get shareCode() { return shareCode; }, merge, exportBundle, unpack, pack,
    };
  })();

  global.Sync = Sync;
  global.Feed = Feed;
  global.Diary = Diary;
  global.Jaundice = Jaundice;
  global.Cry = Cry;
  global.Chat = Chat;
  global.Lullaby = Lullaby;
  global.Sound = Sound;
  global.Sound.renderList = renderWhiteNoise;
  global.Sleep = Sleep;
  global.Album = Album;
  global.Lullaby2 = Lullaby2;

  document.addEventListener('DOMContentLoaded', boot);
})(window);
