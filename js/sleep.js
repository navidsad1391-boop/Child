/* ==========================================================================
   خواب — تایمر خواب، ثبت چرت، تمرین تنفس
   ========================================================================== */
(function (global) {
  'use strict';

  let state = {
    sleepingSince: null,   // timestamp ms
    today: null,           // 'YYYY-M-D' gregorian key
    sessions: [],          // [{start, end}]
    history: {},           // 'YYYY-M-D' -> total ms
  };
  let tick = null;
  let breathTimer = null;
  let breathOn = false;

  function keyOf(d) {
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function load() {
    try {
      const raw = localStorage.getItem('niniyar_sleep_v2');
      if (raw) state = Object.assign(state, JSON.parse(raw));
    } catch (e) {}
    const today = keyOf(new Date());
    if (state.today !== today) {
      // روز قبل را در تاریخچه ذخیره کن
      const prevTotal = state.sessions.reduce((a, s) => a + (s.end - s.start), 0);
      if (prevTotal > 0) state.history[state.today] = prevTotal;
      state.today = today;
      state.sessions = state.sessions.filter(s => keyOf(new Date(s.end)) === today);
      // فقط ۱۴ روز آخر
      const keys = Object.keys(state.history).sort();
      while (keys.length > 14) delete state.history[keys.shift()];
      save();
    }
  }
  function save() {
    try { localStorage.setItem('niniyar_sleep_v2', JSON.stringify(state)); } catch (e) {}
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function fa(n) { return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]); }

  function fmtDur(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return fa(pad(h) + ':' + pad(m) + ':' + pad(sec));
  }

  function isSleeping() { return !!state.sleepingSince; }

  function start() {
    state.sleepingSince = Date.now();
    save();
    render();
  }

  function end() {
    if (!state.sleepingSince) return;
    const session = { start: state.sleepingSince, end: Date.now() };
    state.sessions.push(session);
    state.sleepingSince = null;
    save();
    render();
    global.App && global.App.toast('چرت ثبت شد: ' + fmtDur(session.end - session.start));
  }

  function toggle() { isSleeping() ? end() : start(); }

  function addManual() {
    const mins = prompt('مدت چرت (دقیقه):', '۳۰');
    if (mins === null) return;
    const m = parseInt(String(mins).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10);
    if (!m || m <= 0 || m > 24 * 60) return global.App && global.App.toast('مقدار نامعتبر');
    const end = Date.now();
    state.sessions.push({ start: end - m * 60000, end });
    save(); render();
    global.App && global.App.toast('ثبت شد');
  }

  function todayStats() {
    let ms = 0;
    state.sessions.forEach(s => { ms += (s.end - s.start); });
    if (state.sleepingSince) ms += Date.now() - state.sleepingSince;
    return {
      hours: (ms / 3600000),
      count: state.sessions.length,
      last: state.sessions.length ? state.sessions[state.sessions.length - 1] : null,
    };
  }

  function render() {
    const timer = document.getElementById('sleepTimer');
    if (!timer) return;
    if (state.sleepingSince) {
      timer.textContent = fmtDur(Date.now() - state.sleepingSince);
      document.getElementById('sleepState').textContent = 'در خواب — ' + fmtDur(Date.now() - state.sleepingSince);
      const btn = document.getElementById('sleepBtn');
      btn.textContent = 'پایان خواب';
      btn.className = 'btn teal';
    } else {
      timer.textContent = '۰۰:۰۰:۰۰';
      document.getElementById('sleepState').textContent = 'در حال بیداری';
      const btn = document.getElementById('sleepBtn');
      btn.textContent = 'شروع خواب';
      btn.className = 'btn soft';
    }
    const st = todayStats();
    document.getElementById('sleepToday').textContent = fa(st.hours.toFixed(1)) + ' ساعت';
    document.getElementById('sleepCount').textContent = fa(st.count);
    document.getElementById('sleepLast').textContent = st.last
      ? fmtDur(st.last.end - st.last.start).slice(0, 5)
      : '—';
  }

  function startClock() {
    if (tick) return;
    tick = setInterval(() => {
      if (isSleeping()) render();
    }, 1000);
  }

  /* ---------- تمرین تنفس ---------- */
  function toggleBreath() {
    breathOn = !breathOn;
    const ring = document.getElementById('breathRing');
    const btn = document.getElementById('breathBtn');
    const txt = document.getElementById('breathText');
    const sub = document.getElementById('breathSub');
    if (!breathOn) {
      clearTimeout(breathTimer);
      ring.className = 'breath-ring';
      txt.textContent = 'آماده';
      sub.textContent = 'دکمه را بزنید';
      btn.textContent = 'شروع تمرین';
      return;
    }
    btn.textContent = 'توقف';
    const cycle = () => {
      if (!breathOn) return;
      ring.className = 'breath-ring inhale';
      txt.textContent = 'دم';
      sub.textContent = '۴ ثانیه';
      breathTimer = setTimeout(() => {
        if (!breathOn) return;
        ring.className = 'breath-ring exhale';
        txt.textContent = 'بازدم';
        sub.textContent = '۶ ثانیه';
        breathTimer = setTimeout(cycle, 6000);
      }, 4000);
    };
    cycle();
  }

  /* آمار ۷ روز اخیر برای نمودار */
  function last7Days() {
    const out = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const k = keyOf(d);
      let ms = 0;
      if (k === state.today) {
        ms = state.sessions.reduce((a, x) => a + (x.end - x.start), 0);
        if (state.sleepingSince) ms += Date.now() - state.sleepingSince;
      } else {
        ms = state.history[k] || 0;
      }
      const j = global.Jalali.fromDate(d);
      out.push({ key: k, j, ms, hours: ms / 3600000, label: fa(j.jd) });
    }
    return out;
  }

  global.Sleep = {
    load, render, startClock, toggle, addManual, todayStats, isSleeping, toggleBreath,
    fmtDur, fa, last7Days,
  };
})(window);
