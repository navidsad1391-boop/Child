/* Jalaali (Persian) <-> Gregorian calendar conversion.
   Algorithm: Kazimierz M. Borkowski, "The Persian calendar for 3000 years" (1996),
   as implemented by jalaali-js v2 (MIT, Copyright (c) 2020 Behrang Norouzinia).
   Exact within Jalaali years -61..3177. */
(function (global) {
  'use strict';
  const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  const MIN_JY = BREAKS[0];
  const MAX_JY = BREAKS[BREAKS.length - 1] - 1;

  const div = (a, b) => ~~(a / b);
  const mod = (a, b) => a - ~~(a / b) * b;

  function jalCalCore(jy) {
    if (!Number.isFinite(jy) || jy < MIN_JY || jy > MAX_JY) throw new RangeError('Invalid Jalaali year ' + jy);
    const gy = jy + 621;
    let leapJ = -14, jp = BREAKS[0], jm = 0, jump = 0;
    for (let i = 1; i < BREAKS.length; i++) {
      jm = BREAKS[i]; jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    const n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    return { gy, march, jump, n };
  }

  function leapFromCycle(jump, n) {
    let adjusted = n;
    if (jump - n < 6) adjusted = n - jump + div(jump + 4, 33) * 33;
    let leap = mod(mod(adjusted + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return leap;
  }

  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1;
    const gm = mod(div(i, 153), 12) + 1;
    const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  }

  function j2d(jy, jm, jd) {
    const r = jalCalCore(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = Math.min(gy - 621, MAX_JY);
    const r = jalCalCore(jy);
    const jdn1f = g2d(r.gy, 3, r.march);
    let k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
      k -= 186;
    } else {
      jy -= 1; k += 179;
      if (leapFromCycle(r.jump, r.n) === 1) k += 1;
    }
    return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
  }

  function isLeapJalaaliYear(jy) {
    if (!Number.isFinite(jy) || jy < MIN_JY || jy > MAX_JY) throw new RangeError('Invalid Jalaali year ' + jy);
    let jp = BREAKS[0], jm = 0, jump = 0;
    for (let i = 1; i < BREAKS.length; i++) {
      jm = BREAKS[i]; jump = jm - jp;
      if (jy < jm) break;
      jp = jm;
    }
    return leapFromCycle(jump, jy - jp) === 0;
  }

  function monthLength(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return isLeapJalaaliYear(jy) ? 30 : 29;
  }

  function todayJalaali() {
    const now = new Date();
    return d2j(g2d(now.getFullYear(), now.getMonth() + 1, now.getDate()));
  }

  /* Days between two Jalaali dates (b - a). */
  function daysBetween(a, b) {
    return j2d(b.jy, b.jm, b.jd) - j2d(a.jy, a.jm, a.jd);
  }

  /* Add n days to a Jalaali date. */
  function addDays(j, n) {
    return d2j(j2d(j.jy, j.jm, j.jd) + n);
  }

  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

  function weekday(j) {
    const g = d2g(j2d(j.jy, j.jm, j.jd));
    const dow = new Date(g.gy, g.gm - 1, g.gd).getDay(); // 0=Sun..6=Sat
    return WEEKDAYS[(dow + 1) % 7];
  }

  const toFa = (v) => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

  function format(j, withWeekday) {
    const base = toFa(j.jd) + ' ' + MONTHS[j.jm - 1] + ' ' + toFa(j.jy);
    return withWeekday ? weekday(j) + '، ' + base : base;
  }

  global.Jalali = {
    toJalaali: (gy, gm, gd) => d2j(g2d(gy, gm, gd)),
    toGregorian: (jy, jm, jd) => d2g(j2d(jy, jm, jd)),
    toJDN: (j) => j2d(j.jy, j.jm, j.jd),
    fromJDN: (n) => d2j(n),
    today: todayJalaali,
    daysBetween, addDays, monthLength, isLeapJalaaliYear,
    format, weekday, MONTHS, WEEKDAYS, toFa,
    fromDate: (d) => d2j(g2d(d.getFullYear(), d.getMonth() + 1, d.getDate())),
    toDate: (j) => { const g = d2g(j2d(j.jy, j.jm, j.jd)); return new Date(g.gy, g.gm - 1, g.gd); },
  };
})(window);
